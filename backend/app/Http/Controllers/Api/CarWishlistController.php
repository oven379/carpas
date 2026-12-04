<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Car;
use App\Models\CarWishlistItem;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class CarWishlistController extends Controller
{
    private const ZONES = ['engine', 'front', 'rear', 'left', 'right', 'roof', 'cabin', 'wheels', 'whole', 'other'];

    public function index(Request $request, int $carId)
    {
        $car = $this->car($request, $carId);

        return response()->json(['items' => $this->items($car)->whereNull('completed_at')->latest('id')->get()->map($this->resource(...))]);
    }

    public function store(Request $request, int $carId)
    {
        return DB::transaction(function () use ($request, $carId) {
            $car = $this->car($request, $carId, true);
            $data = $request->validate([
                'title' => ['required', 'string', 'max:120'],
                'zone' => ['required', Rule::in(self::ZONES)],
                'note' => ['nullable', 'string', 'max:500'],
            ]);
            $item = new CarWishlistItem($data);
            $item->car_id = $car->id;
            $item->owner_id = $car->owner_id;
            $item->save();

            return response()->json($this->resource($item), 201);
        });
    }

    public function update(Request $request, int $carId, int $id)
    {
        return DB::transaction(function () use ($request, $carId, $id) {
            $car = $this->car($request, $carId, true);
            $request->validate(['completed' => ['required', 'accepted']]);
            $this->items($car)->whereKey($id)->delete();

            return response()->json(['ok' => true]);
        });
    }

    private function car(Request $request, int $carId, bool $lock = false): Car
    {
        $query = Car::query()->where('owner_id', $request->user()->id);

        return ($lock ? $query->lockForUpdate() : $query)->findOrFail($carId);
    }

    private function items(Car $car)
    {
        return CarWishlistItem::query()->where('car_id', $car->id)->where('owner_id', $car->owner_id);
    }

    private function resource(CarWishlistItem $item): array
    {
        return [
            'id' => (string) $item->id,
            'title' => $item->title,
            'zone' => $item->zone,
            'note' => $item->note,
            'completed' => $item->completed_at !== null,
        ];
    }
}
