<?php

namespace App\Http\Controllers\Api;

use App\Application\Crm\ServiceClients;
use App\Http\Controllers\Controller;
use App\Http\Support\DetailingCarAccess;
use App\Models\Car;
use App\Models\Detailing;
use App\Models\Owner;
use App\Models\QrInvite;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/** QR-коды владельца (для сервиса) и сервиса (для клиента). Привязку авто к владельцу делает OwnerCarController::acceptQr. */
class QrInviteController extends Controller
{
    /** Владелец: код, по которому сервис добавит авто к себе. Сканирование — согласие владельца. */
    public function ownerCreate(Request $request, $carId)
    {
        /** @var Owner $owner */
        $owner = $request->user();
        $car = Car::query()->where('owner_id', $owner->id)->findOrFail($carId);

        $invite = QrInvite::query()->create([
            'token' => Str::random(40),
            'kind' => QrInvite::KIND_OWNER_CAR,
            'car_id' => $car->id,
            'owner_id' => $owner->id,
            'expires_at' => now()->addMinutes(QrInvite::OWNER_CAR_TTL_MINUTES),
        ]);

        return response()->json($this->out($invite));
    }

    /** Сервис: код для клиента, у авто которого ещё нет владельца. Один и тот же, пока действует. */
    public function detailingCreate(Request $request, $carId)
    {
        /** @var Detailing $d */
        $d = $request->user();
        $car = DetailingCarAccess::findCarForDetailingOrFail($d, (int) $carId);
        if (! DetailingCarAccess::detailingHasCar($d, $car)) {
            abort(404);
        }
        if ($car->owner_id !== null) {
            return response()->json(['message' => 'Авто уже в гараже владельца.'], 422);
        }

        $invite = QrInvite::query()
            ->where('kind', QrInvite::KIND_SERVICE_CLIENT)
            ->where('car_id', $car->id)
            ->where('detailing_id', $d->id)
            ->whereNull('used_at')
            ->where('expires_at', '>', now()->addDay())
            ->latest('id')
            ->first()
            ?? QrInvite::query()->create([
                'token' => Str::random(40),
                'kind' => QrInvite::KIND_SERVICE_CLIENT,
                'car_id' => $car->id,
                'detailing_id' => $d->id,
                'detailing_client_id' => ServiceClients::currentLink($d->id, $car->id)?->detailing_client_id,
                'expires_at' => now()->addDays(QrInvite::SERVICE_CLIENT_TTL_DAYS),
            ]);

        return response()->json($this->out($invite));
    }

    /** Публично: что за код. Без контактов и VIN — только марка, модель и название сервиса. */
    public function show($token)
    {
        $invite = QrInvite::query()->with(['car', 'detailing'])->where('token', (string) $token)->firstOrFail();
        $car = $invite->car;

        return response()->json([
            'kind' => $invite->kind,
            'status' => $invite->status(),
            'car' => ['make' => (string) $car->make, 'model' => (string) $car->model, 'year' => $car->year],
            'detailingName' => (string) ($invite->detailing?->name ?? ''),
        ]);
    }

    /** Сервис отсканировал код владельца: авто в кабинете, владелец — клиент сервиса. */
    public function detailingAccept(Request $request, $token)
    {
        /** @var Detailing $d */
        $d = $request->user();
        $invite = QrInvite::query()->where('token', (string) $token)->where('kind', QrInvite::KIND_OWNER_CAR)->firstOrFail();
        if ($invite->status() !== 'active') {
            return response()->json(['message' => 'Код устарел. Попросите владельца показать новый.'], 410);
        }
        $car = Car::query()->findOrFail($invite->car_id);
        $owner = $car->owner_id !== null && (int) $car->owner_id === (int) $invite->owner_id
            ? Owner::query()->find($car->owner_id)
            : null;
        if ($owner === null) {
            return response()->json(['message' => 'Авто больше не в гараже этого владельца.'], 410);
        }

        $car->detailingsWithCabinetLink()->syncWithoutDetaching([$d->id]);
        ServiceClients::connectOwner((int) $d->id, $car, $owner);

        return response()->json(['carId' => (string) $car->id]);
    }

    private function out(QrInvite $invite): array
    {
        return [
            'token' => $invite->token,
            'kind' => $invite->kind,
            'expiresAt' => $invite->expires_at->toISOString(),
        ];
    }
}
