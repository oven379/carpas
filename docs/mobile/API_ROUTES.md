# Статический реестр API CarPass

База: `db48d44f94f2fa9f8b33fbf2ee8eeb70b9779603`, файл `backend/routes/api.php`. Извлечено 111 деклараций HTTP-маршрутов, включая admin/public и legacy `/user`. Пути ниже уже включают Laravel-префикс `/api`.

Это инвентарь исходного кода, не результат `artisan route:list` и не проверка production. Scope отражает route middleware; проверки владения/параметров и throttling дополнительно изучать в контроллерах/Kernel. Реальные payload/response contracts требуют fixtures. Точные исходные строки привязаны к указанному commit.

| Метод | Путь | Scope/middleware | Handler | Строка |
| --- | --- | --- | --- | --- |
| GET | `/api/user` | `auth:sanctum (inline)` | `Closure` | 31 |
| GET | `/api/health` | `Публичный/без role guard` | `Closure` | 35 |
| GET | `/api/download/android` | `Публичный/без role guard` | `Closure` | 36 |
| GET | `/api/push/settings` | `Публичный/без role guard` | `AdminPushController::publicSettings` | 43 |
| POST | `/api/support/tickets` | `Публичный/без role guard; throttle:support` | `SupportTicketController::store` | 45 |
| POST | `/api/admin/support/login` | `Публичный/без role guard; throttle:10,1` | `AdminSupportController::login` | 47 |
| GET | `/api/admin/support/overview` | `Admin: admin.support` | `AdminSupportController::overview` | 50 |
| GET | `/api/admin/support/partners` | `Admin: admin.support` | `AdminSupportController::partnersDirectory` | 51 |
| GET | `/api/admin/support/partners/{id}/summary` | `Admin: admin.support` | `AdminRegistryController::partnerSummary` | 52 |
| GET | `/api/admin/support/registry/owners` | `Admin: admin.support` | `AdminRegistryController::owners` | 53 |
| GET | `/api/admin/support/registry/owners/{id}` | `Admin: admin.support` | `AdminRegistryController::ownerShow` | 54 |
| GET | `/api/admin/support/registry/cars` | `Admin: admin.support` | `AdminRegistryController::cars` | 55 |
| GET | `/api/admin/support/registry/cars/{id}` | `Admin: admin.support` | `AdminRegistryController::carShow` | 56 |
| GET | `/api/admin/support/partner-registrations/pending` | `Admin: admin.support` | `AdminSupportController::partnerRegistrationsPending` | 57 |
| POST | `/api/admin/support/partner-registrations/{id}/approve` | `Admin: admin.support` | `AdminSupportController::approvePartnerRegistration` | 58 |
| GET | `/api/admin/support/tickets` | `Admin: admin.support` | `AdminSupportController::index` | 59 |
| POST | `/api/admin/support/tickets/{id}/reply` | `Admin: admin.support` | `AdminSupportController::reply` | 60 |
| GET | `/api/admin/support/operations` | `Admin: admin.support` | `AdminOperationsController::index` | 61 |
| GET | `/api/admin/support/push/devices` | `Admin: admin.support` | `AdminOperationsController::pushDevices` | 62 |
| DELETE | `/api/admin/support/push/devices/{id}` | `Admin: admin.support` | `AdminOperationsController::deletePushDevice` | 63 |
| GET | `/api/admin/support/push/stats` | `Admin: admin.support` | `AdminPushController::stats` | 64 |
| PATCH | `/api/admin/support/push/settings` | `Admin: admin.support` | `AdminPushController::updateSettings` | 65 |
| POST | `/api/admin/support/push/test` | `Admin: admin.support` | `AdminPushController::sendTest` | 66 |
| POST | `/api/admin/support/push/broadcast` | `Admin: admin.support` | `AdminPushController::broadcast` | 67 |
| GET | `/api/public/stats` | `Публичный/без role guard` | `PublicShowcaseController::stats` | 70 |
| GET | `/api/public/landing/garage-cards` | `Публичный/без role guard` | `PublicShowcaseController::landingGarageCards` | 71 |
| GET | `/api/public/detailings/{id}` | `Публичный/без role guard` | `PublicShowcaseController::detailing` | 72 |
| GET | `/api/public/garages/{slug}` | `Публичный/без role guard` | `PublicShowcaseController::ownerGarage` | 73 |
| POST | `/api/detailings` | `Публичный/без role guard; throttle:register` | `DetailingAuthController::register` | 75 |
| POST | `/api/detailings/login` | `Публичный/без role guard; throttle:10,1` | `DetailingAuthController::login` | 76 |
| POST | `/api/detailings/forgot-password` | `Публичный/без role guard; throttle:5,1` | `DetailingAuthController::forgotPassword` | 77 |
| GET | `/api/detailings/oauth/yandex/url` | `Публичный/без role guard` | `DetailingYandexOAuthController::url` | 78 |
| POST | `/api/detailings/oauth/yandex/callback` | `Публичный/без role guard` | `DetailingYandexOAuthController::callback` | 79 |
| POST | `/api/owners/register` | `Публичный/без role guard; throttle:register` | `OwnerAuthController::register` | 81 |
| POST | `/api/owners/login` | `Публичный/без role guard; throttle:10,1` | `OwnerAuthController::login` | 82 |
| POST | `/api/owners/forgot-password` | `Публичный/без role guard; throttle:5,1` | `OwnerAuthController::forgotPassword` | 83 |
| GET | `/api/share/{token}` | `Публичный/без role guard` | `CarShareController::byToken` | 85 |
| GET | `/api/support/inbox` | `Любая auth:sanctum identity` | `SupportTicketController::inbox` | 88 |
| GET | `/api/support/unread-count` | `Любая auth:sanctum identity` | `SupportTicketController::unreadCount` | 89 |
| PATCH | `/api/support/tickets/{id}/read` | `Любая auth:sanctum identity` | `SupportTicketController::markRead` | 90 |
| GET | `/api/notifications` | `Любая auth:sanctum identity` | `NotificationController::index` | 91 |
| GET | `/api/notifications/unread-count` | `Любая auth:sanctum identity` | `NotificationController::unreadCount` | 92 |
| PATCH | `/api/notifications/read-all` | `Любая auth:sanctum identity` | `NotificationController::markAllRead` | 93 |
| DELETE | `/api/notifications` | `Любая auth:sanctum identity` | `NotificationController::clear` | 94 |
| PATCH | `/api/notifications/{id}/read` | `Любая auth:sanctum identity` | `NotificationController::markRead` | 95 |
| GET | `/api/owners/me` | `Owner: auth:sanctum + ensure.owner` | `OwnerAuthController::me` | 99 |
| PATCH | `/api/owners/me` | `Owner: auth:sanctum + ensure.owner` | `OwnerAuthController::updateMe` | 100 |
| DELETE | `/api/owners/me` | `Owner: auth:sanctum + ensure.owner` | `OwnerAuthController::destroyMe` | 101 |
| POST | `/api/owners/me/device-push-token` | `Owner: auth:sanctum + ensure.owner` | `DevicePushTokenController::storeOwner` | 102 |
| DELETE | `/api/owners/me/device-push-token` | `Owner: auth:sanctum + ensure.owner` | `DevicePushTokenController::destroyOwner` | 103 |
| GET | `/api/owners/cars/search-by-vin` | `Owner: auth:sanctum + ensure.owner` | `CarSearchController::byVin` | 105 |
| GET | `/api/owners/cars/search-for-claim` | `Owner: auth:sanctum + ensure.owner` | `CarSearchController::forOwnerClaim` | 106 |
| GET | `/api/owners/cars/search-by-plate` | `Owner: auth:sanctum + ensure.owner` | `CarSearchController::byPlate` | 107 |
| GET | `/api/owners/cars/lookup-for-add` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarController::lookupForAdd` | 108 |
| POST | `/api/owners/cars/attach-existing` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarController::attachExisting` | 109 |
| DELETE | `/api/owners/docs/{id}` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarDocController::destroyByDocId` | 111 |
| GET | `/api/owners/cars` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarController::index` | 113 |
| POST | `/api/owners/cars` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarController::store` | 114 |
| GET | `/api/owners/cars/{carId}/wishlist` | `Owner: auth:sanctum + ensure.owner` | `CarWishlistController::index` | 116 |
| POST | `/api/owners/cars/{carId}/wishlist` | `Owner: auth:sanctum + ensure.owner` | `CarWishlistController::store` | 117 |
| PATCH | `/api/owners/cars/{carId}/wishlist/{id}` | `Owner: auth:sanctum + ensure.owner` | `CarWishlistController::update` | 118 |
| GET | `/api/owners/cars/{carId}/maintenance` | `Owner: auth:sanctum + ensure.owner` | `CarMaintenanceController::show` | 120 |
| PATCH | `/api/owners/cars/{carId}/maintenance/{category}` | `Owner: auth:sanctum + ensure.owner` | `CarMaintenanceController::update` | 121 |
| POST | `/api/owners/cars/{carId}/maintenance/{category}/complete` | `Owner: auth:sanctum + ensure.owner` | `CarMaintenanceController::complete` | 122 |
| GET | `/api/owners/cars/{carId}/events` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarEventController::index` | 124 |
| POST | `/api/owners/cars/{carId}/events` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarEventController::store` | 125 |
| PATCH | `/api/owners/cars/{carId}/events/{id}` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarEventController::update` | 126 |
| DELETE | `/api/owners/cars/{carId}/events/{id}` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarEventController::destroy` | 127 |
| GET | `/api/owners/cars/{carId}/docs` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarDocController::index` | 129 |
| POST | `/api/owners/cars/{carId}/docs` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarDocController::store` | 130 |
| DELETE | `/api/owners/cars/{carId}/docs/{id}` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarDocController::destroy` | 131 |
| GET | `/api/owners/cars/{id}` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarController::show` | 133 |
| PATCH | `/api/owners/cars/{id}` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarController::update` | 134 |
| POST | `/api/owners/cars/{id}/unlink` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarController::unlink` | 135 |
| DELETE | `/api/owners/cars/{id}` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarController::destroy` | 136 |
| POST | `/api/owners/cars/{carId}/shares` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarShareController::store` | 138 |
| GET | `/api/owners/cars/{carId}/shares` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarShareController::index` | 139 |
| GET | `/api/owners/cars/{carId}/share-eligibility` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarShareController::eligibility` | 140 |
| DELETE | `/api/owners/shares/{token}` | `Owner: auth:sanctum + ensure.owner` | `OwnerCarShareController::revoke` | 141 |
| POST | `/api/owners/service-booking-requests` | `Owner: auth:sanctum + ensure.owner` | `ServiceBookingRequestController::storeOwner` | 143 |
| POST | `/api/owners/claims` | `Owner: auth:sanctum + ensure.owner` | `CarClaimController::store` | 145 |
| GET | `/api/owners/claims` | `Owner: auth:sanctum + ensure.owner` | `CarClaimController::mine` | 146 |
| PATCH | `/api/owners/claims/{id}` | `Owner: auth:sanctum + ensure.owner` | `CarClaimController::reviewByOwner` | 147 |
| GET | `/api/me` | `Partner: auth:sanctum + ensure.detailing` | `DetailingAuthController::me` | 151 |
| PATCH | `/api/detailings/me` | `Partner: auth:sanctum + ensure.detailing` | `DetailingAuthController::updateMe` | 152 |
| POST | `/api/detailings/me/device-push-token` | `Partner: auth:sanctum + ensure.detailing` | `DevicePushTokenController::storeDetailing` | 153 |
| DELETE | `/api/detailings/me/device-push-token` | `Partner: auth:sanctum + ensure.detailing` | `DevicePushTokenController::destroyDetailing` | 154 |
| GET | `/api/detailings/crm/clients` | `Partner: auth:sanctum + ensure.detailing` | `DetailingCrmController::clients` | 155 |
| PATCH | `/api/detailings/crm/clients/{carId}/note` | `Partner: auth:sanctum + ensure.detailing` | `DetailingCrmController::updateClientNote` | 156 |
| POST | `/api/detailings/crm/clients/{carId}/push` | `Partner: auth:sanctum + ensure.detailing` | `DetailingCrmController::sendOwnerPush` | 157 |
| PATCH | `/api/detailings/service-booking-requests/{id}` | `Partner: auth:sanctum + ensure.detailing` | `ServiceBookingRequestController::updateDetailing` | 158 |
| GET | `/api/cars/search-duplicate` | `Partner: auth:sanctum + ensure.detailing` | `CarSearchController::duplicateCandidatesForDetailing` | 160 |
| POST | `/api/cars/add-existing` | `Partner: auth:sanctum + ensure.detailing` | `CarController::addExisting` | 161 |
| POST | `/api/cars/link-from-personal-garage` | `Partner: auth:sanctum + ensure.detailing` | `CarController::linkFromPersonalGarage` | 162 |
| GET | `/api/cars` | `Partner: auth:sanctum + ensure.detailing` | `CarController::index` | 164 |
| POST | `/api/cars/for-visit` | `Partner: auth:sanctum + ensure.detailing` | `CarController::storeForVisit` | 165 |
| POST | `/api/cars` | `Partner: auth:sanctum + ensure.detailing` | `CarController::store` | 166 |
| GET | `/api/cars/{id}` | `Partner: auth:sanctum + ensure.detailing` | `CarController::show` | 167 |
| PATCH | `/api/cars/{id}` | `Partner: auth:sanctum + ensure.detailing` | `CarController::update` | 168 |
| DELETE | `/api/cars/{id}` | `Partner: auth:sanctum + ensure.detailing` | `CarController::destroy` | 169 |
| GET | `/api/cars/{carId}/maintenance` | `Partner: auth:sanctum + ensure.detailing` | `CarMaintenanceController::show` | 171 |
| GET | `/api/cars/{carId}/events` | `Partner: auth:sanctum + ensure.detailing` | `CarEventController::index` | 173 |
| POST | `/api/cars/{carId}/events` | `Partner: auth:sanctum + ensure.detailing` | `CarEventController::store` | 174 |
| PATCH | `/api/events/{id}` | `Partner: auth:sanctum + ensure.detailing` | `CarEventController::update` | 175 |
| DELETE | `/api/events/{id}` | `Partner: auth:sanctum + ensure.detailing` | `CarEventController::destroy` | 176 |
| GET | `/api/cars/{carId}/docs` | `Partner: auth:sanctum + ensure.detailing` | `CarDocController::index` | 178 |
| POST | `/api/cars/{carId}/docs` | `Partner: auth:sanctum + ensure.detailing` | `CarDocController::store` | 179 |
| DELETE | `/api/docs/{id}` | `Partner: auth:sanctum + ensure.detailing` | `CarDocController::destroy` | 180 |
| GET | `/api/claims/inbox` | `Partner: auth:sanctum + ensure.detailing` | `CarClaimController::inbox` | 182 |
| POST | `/api/claims/outbox` | `Partner: auth:sanctum + ensure.detailing` | `CarClaimController::storeDetailing` | 183 |
| PATCH | `/api/claims/{id}` | `Partner: auth:sanctum + ensure.detailing` | `CarClaimController::review` | 184 |
