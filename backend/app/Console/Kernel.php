<?php

namespace App\Console;

use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Console\Kernel as ConsoleKernel;

class Kernel extends ConsoleKernel
{
    /**
     * Define the application's command schedule.
     *
     * @param  \Illuminate\Console\Scheduling\Schedule  $schedule
     * @return void
     */
    protected function schedule(Schedule $schedule)
    {
        $schedule->command('notifications:send-car-maintenance')->hourly()->withoutOverlapping();
        $schedule->command('notifications:send-due-next-contacts')->hourly()->withoutOverlapping();
        $schedule->call(function () {
            \App\Models\SupportTicket::where('author_role', 'consultation')
                ->where(function ($query) {
                    $query->whereNull('context->telegram_sent_at')->orWhereNull('context->email_sent_at');
                })->eachById(fn ($ticket) => app(\App\Services\ConsultationNotifications::class)->deliver($ticket->id));
        })->name('consultation-notifications')->everyTenMinutes()->withoutOverlapping();
        $schedule->command('telegram:daily-digest')->dailyAt('21:00')->timezone('Europe/Moscow')->withoutOverlapping();
    }

    /**
     * Register the commands for the application.
     *
     * @return void
     */
    protected function commands()
    {
        $this->load(__DIR__.'/Commands');

        require base_path('routes/console.php');
    }
}
