<?php

use App\Http\Controllers\Api\CarClaimController;
use App\Http\Controllers\Api\CarController;
use App\Http\Controllers\Api\CarMaintenanceController;
use App\Http\Controllers\Api\CarWishlistController;
use App\Http\Controllers\Api\CarDocController;
use App\Http\Controllers\Api\CarEventController;
use App\Http\Controllers\Api\CarSearchController;
use App\Http\Controllers\Api\CarShareController;
use App\Http\Controllers\Api\DetailingAuthController;
use App\Http\Controllers\Api\DetailingCrmController;
use App\Http\Controllers\Api\DetailingYandexOAuthController;
use App\Http\Controllers\Api\OwnerAuthController;
use App\Http\Controllers\Api\OwnerCarController;
use App\Http\Controllers\Api\OwnerCarDocController;
use App\Http\Controllers\Api\OwnerCarEventController;
use App\Http\Controllers\Api\OwnerCarShareController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\AdminOperationsController;
use App\Http\Controllers\Api\AdminPushController;
use App\Http\Controllers\Api\AdminRegistryController;
use App\Http\Controllers\Api\AdminSupportController;
use App\Http\Controllers\Api\DevicePushTokenController;
use App\Http\Controllers\Api\PublicShowcaseController;
use App\Http\Controllers\Api\ServiceBookingRequestController;
use App\Http\Controllers\Api\SupportTicketController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->get('/user', function (Request $request) {
    return $request->user();
});

Route::get('/health', fn () => response()->json(['ok' => true]));
Route::get('/download/android', function () {
    $path = storage_path('app/carpas-release.apk');
    abort_if(!file_exists($path), 404);
    return response()->download($path, 'carpas-release.apk', [
        'Content-Type' => 'application/vnd.android.package-archive',
    ]);
});
Route::get('/push/settings', [AdminPushController::class, 'publicSettings']);

Route::post('/support/tickets', [SupportTicketController::class, 'store'])->middleware('throttle:support');

Route::post('/partner/consultations', [\App\Http\Controllers\Api\ConsultationController::class, 'store'])->middleware('throttle:5,10');

Route::post('/admin/support/login', [AdminSupportController::class, 'login'])->middleware('throttle:10,1');

Route::middleware('admin.support')->group(function () {
    Route::get('/admin/support/overview', [AdminSupportController::class, 'overview']);
    Route::get('/admin/support/partners', [AdminSupportController::class, 'partnersDirectory']);
    Route::get('/admin/support/partners/{id}/summary', [AdminRegistryController::class, 'partnerSummary']);
    Route::get('/admin/support/registry/owners', [AdminRegistryController::class, 'owners']);
    Route::get('/admin/support/registry/owners/{id}', [AdminRegistryController::class, 'ownerShow']);
    Route::get('/admin/support/registry/cars', [AdminRegistryController::class, 'cars']);
    Route::get('/admin/support/registry/cars/{id}', [AdminRegistryController::class, 'carShow']);
    Route::get('/admin/support/partner-registrations/pending', [AdminSupportController::class, 'partnerRegistrationsPending']);
    Route::post('/admin/support/partner-registrations/{id}/approve', [AdminSupportController::class, 'approvePartnerRegistration']);
    Route::get('/admin/support/tickets', [AdminSupportController::class, 'index']);
    Route::post('/admin/support/tickets/{id}/reply', [AdminSupportController::class, 'reply']);
    Route::get('/admin/support/operations', [AdminOperationsController::class, 'index']);
    Route::get('/admin/support/push/devices', [AdminOperationsController::class, 'pushDevices']);
    Route::delete('/admin/support/push/devices/{id}', [AdminOperationsController::class, 'deletePushDevice']);
    Route::get('/admin/support/push/stats', [AdminPushController::class, 'stats']);
    Route::patch('/admin/support/push/settings', [AdminPushController::class, 'updateSettings']);
    Route::post('/admin/support/push/test', [AdminPushController::class, 'sendTest']);
    Route::post('/admin/support/push/broadcast', [AdminPushController::class, 'broadcast']);
});

Route::get('/public/stats', [PublicShowcaseController::class, 'stats']);
Route::get('/public/qr/{token}', [\App\Http\Controllers\Api\QrInviteController::class, 'show'])->middleware('throttle:60,1');
Route::get('/public/landing/garage-cards', [PublicShowcaseController::class, 'landingGarageCards']);
Route::get('/public/detailings/{id}', [PublicShowcaseController::class, 'detailing']);
Route::get('/public/garages/{slug}', [PublicShowcaseController::class, 'ownerGarage']);

Route::post('/detailings', [DetailingAuthController::class, 'register'])->middleware('throttle:register');
Route::post('/detailings/login', [DetailingAuthController::class, 'login'])->middleware('throttle:10,1');
Route::post('/detailings/forgot-password', [DetailingAuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
Route::get('/detailings/oauth/yandex/url', [DetailingYandexOAuthController::class, 'url']);
Route::post('/detailings/oauth/yandex/callback', [DetailingYandexOAuthController::class, 'callback']);

Route::post('/owners/register', [OwnerAuthController::class, 'register'])->middleware('throttle:register');
Route::post('/owners/login', [OwnerAuthController::class, 'login'])->middleware('throttle:10,1');
Route::post('/owners/forgot-password', [OwnerAuthController::class, 'forgotPassword'])->middleware('throttle:5,1');

Route::get('/share/{token}', [CarShareController::class, 'byToken']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/support/inbox', [SupportTicketController::class, 'inbox']);
    Route::get('/support/unread-count', [SupportTicketController::class, 'unreadCount']);
    Route::patch('/support/tickets/{id}/read', [SupportTicketController::class, 'markRead']);
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::get('/notifications/unread-count', [NotificationController::class, 'unreadCount']);
    Route::patch('/notifications/read-all', [NotificationController::class, 'markAllRead']);
    Route::delete('/notifications', [NotificationController::class, 'clear']);
    Route::patch('/notifications/{id}/read', [NotificationController::class, 'markRead']);
});

Route::middleware(['auth:sanctum', 'ensure.owner'])->group(function () {
    Route::get('/owners/me', [OwnerAuthController::class, 'me']);
    Route::patch('/owners/me', [OwnerAuthController::class, 'updateMe']);
    Route::delete('/owners/me', [OwnerAuthController::class, 'destroyMe']);
    Route::post('/owners/me/device-push-token', [DevicePushTokenController::class, 'storeOwner']);
    Route::delete('/owners/me/device-push-token', [DevicePushTokenController::class, 'destroyOwner']);

    Route::get('/owners/cars/search-by-vin', [CarSearchController::class, 'byVin']);
    Route::get('/owners/cars/search-for-claim', [CarSearchController::class, 'forOwnerClaim']);
    Route::get('/owners/cars/search-by-plate', [CarSearchController::class, 'byPlate']);
    Route::get('/owners/cars/lookup-for-add', [OwnerCarController::class, 'lookupForAdd']);
    Route::post('/owners/cars/attach-existing', [OwnerCarController::class, 'attachExisting']);

    Route::delete('/owners/docs/{id}', [OwnerCarDocController::class, 'destroyByDocId']);

    Route::get('/owners/cars', [OwnerCarController::class, 'index']);
    Route::post('/owners/cars', [OwnerCarController::class, 'store']);

    Route::get('/owners/cars/{carId}/wishlist', [CarWishlistController::class, 'index']);
    Route::post('/owners/cars/{carId}/wishlist', [CarWishlistController::class, 'store']);
    Route::patch('/owners/cars/{carId}/wishlist/{id}', [CarWishlistController::class, 'update']);

    Route::get('/owners/cars/{carId}/maintenance', [CarMaintenanceController::class, 'show']);
    Route::patch('/owners/cars/{carId}/maintenance/{category}', [CarMaintenanceController::class, 'update']);
    Route::post('/owners/cars/{carId}/maintenance/{category}/complete', [CarMaintenanceController::class, 'complete']);

    Route::get('/owners/cars/{carId}/events', [OwnerCarEventController::class, 'index']);
    Route::post('/owners/cars/{carId}/events', [OwnerCarEventController::class, 'store']);
    Route::patch('/owners/cars/{carId}/events/{id}', [OwnerCarEventController::class, 'update']);
    Route::delete('/owners/cars/{carId}/events/{id}', [OwnerCarEventController::class, 'destroy']);

    Route::get('/owners/cars/{carId}/docs', [OwnerCarDocController::class, 'index']);
    Route::post('/owners/cars/{carId}/docs', [OwnerCarDocController::class, 'store']);
    Route::delete('/owners/cars/{carId}/docs/{id}', [OwnerCarDocController::class, 'destroy']);

    Route::get('/owners/cars/{id}', [OwnerCarController::class, 'show']);
    Route::patch('/owners/cars/{id}', [OwnerCarController::class, 'update']);
    Route::post('/owners/cars/{id}/unlink', [OwnerCarController::class, 'unlink']);
    Route::delete('/owners/cars/{id}', [OwnerCarController::class, 'destroy']);

    Route::post('/owners/cars/{carId}/shares', [OwnerCarShareController::class, 'store']);
    Route::post('/owners/cars/{carId}/qr', [\App\Http\Controllers\Api\QrInviteController::class, 'ownerCreate'])->middleware('throttle:30,1');
    Route::post('/owners/qr/{token}', [OwnerCarController::class, 'acceptQr'])->middleware('throttle:20,1');
    Route::get('/owners/cars/{carId}/shares', [OwnerCarShareController::class, 'index']);
    Route::delete('/owners/shares/{token}', [OwnerCarShareController::class, 'revoke']);

    Route::post('/owners/service-booking-requests', [ServiceBookingRequestController::class, 'storeOwner']);

    Route::get('/owners/claims', [CarClaimController::class, 'mine']);
    Route::patch('/owners/claims/{id}', [CarClaimController::class, 'reviewByOwner']);
});

Route::middleware(['auth:sanctum', 'ensure.detailing'])->group(function () {
    Route::get('/me', [DetailingAuthController::class, 'me']);
    Route::patch('/detailings/me', [DetailingAuthController::class, 'updateMe']);
    Route::post('/detailings/me/device-push-token', [DevicePushTokenController::class, 'storeDetailing']);
    Route::delete('/detailings/me/device-push-token', [DevicePushTokenController::class, 'destroyDetailing']);
    Route::get('/detailings/crm/clients', [DetailingCrmController::class, 'clients']);
    Route::post('/detailings/crm/cars/{carId}/qr', [\App\Http\Controllers\Api\QrInviteController::class, 'detailingCreate'])->middleware('throttle:30,1');
    Route::post('/detailings/qr/{token}', [\App\Http\Controllers\Api\QrInviteController::class, 'detailingAccept'])->middleware('throttle:20,1');
    Route::patch('/detailings/crm/clients/{clientId}', [DetailingCrmController::class, 'updateClient']);
    Route::delete('/detailings/crm/clients/{clientId}', [DetailingCrmController::class, 'destroyClient']);
    Route::patch('/detailings/crm/clients/{carId}/note', [DetailingCrmController::class, 'updateClientNote']);
    Route::post('/detailings/crm/clients/{carId}/push', [DetailingCrmController::class, 'sendOwnerPush']);
    Route::patch('/detailings/service-booking-requests/{id}', [ServiceBookingRequestController::class, 'updateDetailing']);

    Route::get('/cars/search-duplicate', [CarSearchController::class, 'duplicateCandidatesForDetailing']);
    Route::post('/cars/add-existing', [CarController::class, 'addExisting']);
    Route::post('/cars/link-from-personal-garage', [CarController::class, 'linkFromPersonalGarage']);

    Route::get('/cars', [CarController::class, 'index']);
    Route::post('/cars/for-visit', [CarController::class, 'storeForVisit']);
    Route::post('/cars', [CarController::class, 'store']);
    Route::get('/cars/{id}', [CarController::class, 'show']);
    Route::patch('/cars/{id}', [CarController::class, 'update']);
    Route::delete('/cars/{id}', [CarController::class, 'destroy']);

    Route::get('/cars/{carId}/maintenance', [CarMaintenanceController::class, 'show']);

    Route::get('/cars/{carId}/events', [CarEventController::class, 'index']);
    Route::post('/cars/{carId}/events', [CarEventController::class, 'store']);
    Route::patch('/events/{id}', [CarEventController::class, 'update']);
    Route::delete('/events/{id}', [CarEventController::class, 'destroy']);

    Route::get('/cars/{carId}/docs', [CarDocController::class, 'index']);
    Route::post('/cars/{carId}/docs', [CarDocController::class, 'store']);
    Route::delete('/docs/{id}', [CarDocController::class, 'destroy']);

    Route::get('/claims/inbox', [CarClaimController::class, 'inbox']);
    Route::post('/claims/outbox', [CarClaimController::class, 'storeDetailing']);
    Route::patch('/claims/{id}', [CarClaimController::class, 'review']);
});
