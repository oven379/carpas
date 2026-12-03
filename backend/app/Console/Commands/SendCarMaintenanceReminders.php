<?php

namespace App\Console\Commands;

use App\Services\CarMaintenanceReminders;
use Illuminate\Console\Command;

class SendCarMaintenanceReminders extends Command
{
    protected $signature = 'notifications:send-car-maintenance';

    protected $description = 'Remind owners once per maintenance cycle before the red threshold.';

    public function handle(CarMaintenanceReminders $reminders): int
    {
        $this->info('Created notifications: '.$reminders->run());

        return self::SUCCESS;
    }
}
