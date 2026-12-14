<?php

namespace App\Http\Controllers\Api;

use App\Application\Crm\ServiceClients;
use App\Http\Controllers\Controller;
use App\Http\Support\ApiResources;
use App\Http\Support\CarGarageMerge;
use App\Models\Car;
use App\Models\CarClaim;
use App\Models\Detailing;
use App\Models\Owner;
use Illuminate\Http\Request;
use App\Services\TelegramNotifier;

class CarClaimController extends Controller
{
    public function mine(Request $request)
    {
        /** @var Owner $owner */
        $owner = $request->user();
        $claims = CarClaim::query()
            ->where('owner_id', $owner->id)
            ->with('owner')
            ->orderByDesc('created_at')
            ->get();

        return response()->json($claims->map(fn ($c) => ApiResources::claim($c))->values());
    }

    public function inbox(Request $request)
    {
        /** @var Detailing $d */
        $d = $request->user();
        $claims = CarClaim::query()
            ->where('detailing_id', $d->id)
            ->with('owner')
            ->orderByDesc('created_at')
            ->get();

        return response()->json($claims->map(fn ($c) => ApiResources::claim($c))->values());
    }

    public function review(Request $request, $id)
    {
        /** @var Detailing $d */
        $d = $request->user();
        $data = $request->validate([
            'status' => ['required', 'string', 'in:approved,rejected'],
        ]);

        $claim = CarClaim::query()
            ->where('detailing_id', $d->id)
            ->where('direction', 'owner_to_detailing')
            ->where('id', $id)
            ->firstOrFail();

        if (!in_array($claim->status, ['pending'], true)) {
            abort(422, 'already_reviewed');
        }
        // Пока заявка ждала, у машины появился владелец — забрать её у него сервис не может.
        $claimedCar = Car::query()->findOrFail($claim->car_id);
        if ($data['status'] === 'approved' && $claimedCar->owner_id !== null && (int) $claimedCar->owner_id !== (int) $claim->owner_id) {
            abort(422, 'car_has_owner');
        }

        $claim->status = $data['status'];
        $claim->reviewed_at = now();
        $claim->save();

        if ($data['status'] === 'approved') {
            $car = Car::query()->findOrFail($claim->car_id);
            $car->owner_id = $claim->owner_id;
            $car->save();
            $car->detailingsWithCabinetLink()->syncWithoutDetaching([$d->id]);
            $owner = Owner::query()->find($claim->owner_id);
            if ($owner) {
                CarGarageMerge::mergeOwnerPersonalDuplicatesIntoCar($car, $owner);
                ServiceClients::connectOwner((int) $d->id, $car, $owner);
            }

            $carLabel = trim("{$car->make} {$car->model}") ?: 'Авто';
            app(TelegramNotifier::class)->send(
                "🔁 Авто передано (привязка к сервису одобрена)\n{$carLabel}".
                ($car->plate ? ' · '.$car->plate : '').
                "\nВладелец: ".($owner?->name ?? ('#'.$claim->owner_id)).
                "\nСервис: {$d->name}"
            );
        }

        $claim->load('owner');

        return response()->json(ApiResources::claim($claim));
    }
}
