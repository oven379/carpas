<?php

namespace App\Services;

use App\Models\SupportTicket;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class ConsultationNotifications
{
    public function deliver(int $id): void
    {
        Cache::lock('consultation-notifications:'.$id, 300)->get(function () use ($id) {
            $ticket = SupportTicket::where('author_role', 'consultation')->findOrFail($id);
            $state = $ticket->context;
            $subject = 'Запись на консультацию — карпас #'.$id;
            $text = $subject."\n\n".$ticket->body;
            if (empty($state['telegram_sent_at']) && app(TelegramNotifier::class)->sendNow($text)) {
                $state['telegram_sent_at'] = now()->toIso8601String();
                $ticket->update(['context' => $state]);
            }
            if (empty($state['email_sent_at'])) {
                try {
                    Mail::raw($text, fn ($message) => $message->to('itteam379@yandex.ru')->subject($subject));
                } catch (\Throwable $e) {
                    Log::warning('consultation_mail_failed', ['ticket_id' => $id]);
                    return;
                }
                $state['email_sent_at'] = now()->toIso8601String();
                $ticket->update(['context' => $state]);
            }
        });
    }
}
