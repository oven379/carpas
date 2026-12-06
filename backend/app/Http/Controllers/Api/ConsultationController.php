<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SupportTicket;
use App\Services\ConsultationNotifications;
use Illuminate\Http\Request;

class ConsultationController extends Controller
{
    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100', 'not_regex:/[\r\n]/'],
            'phone' => ['required', 'string', 'max:30', 'regex:/^\+?[0-9 ()-]+$/D'],
            'consent' => ['required', 'accepted'],
            'consent_version' => ['required', 'in:2026-12-06'],
        ]);
        $digits = preg_replace('/\D/', '', $data['phone']);
        abort_unless(strlen($digits) >= 10 && strlen($digits) <= 15, 422, 'Проверьте номер телефона.');

        $ticket = SupportTicket::create([
            'author_role' => 'consultation',
            'page_path' => '/partner/consultation',
            'page_title' => 'Запись на консультацию',
            'body' => "Имя: ".$data['name']."\nТелефон: ".$data['phone'],
            'context' => [
                'consent_version' => $data['consent_version'],
                'consented_at' => now()->toIso8601String(),
            ],
        ]);
        app()->terminating(fn () => app(ConsultationNotifications::class)->deliver($ticket->id));

        return response()->json(['id' => $ticket->id], 201);
    }
}
