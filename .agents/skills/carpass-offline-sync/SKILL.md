---
name: carpass-offline-sync
description: Проектировать и проверять SQLite, очередь изменений и синхронизацию CarPass с текущим Laravel API, включая роли, миграцию сессии, медиа и конфликты.
---

# Offline и sync CarPass

Прочитать `docs/mobile/ARCHITECTURE.md` из корня репозитория, прежде всего разделы 4–7, и контракт нужного контроллера/тестов. От корня skill до repo root — три уровня вверх.

Текущий API — Sanctum Bearer, owner `/owners/me`, partner `/me`. Общего refresh/logout, idempotency, conditional revision и changes feed нет. Owner `/owners/me` не содержит id, но существующий `/user` возвращает id: подтвердить owner role через `/owners/me` с тем же token и извлечь только id из raw user. Email не заменяет identity. Не связывать старую очередь с новой авторизацией только по email/токену; использовать account-scoped local principal и требовать доказательства identity при повторной привязке.

Для каждой операции документировать path/method/роль, payload, response, side effects и capability: read, online write, safe replay. Существующий maintenance `cycleId` + 409 и last completed cycle использовать как есть; это не гарантия для generic POST. Wishlist completion удаляет запись. Notifications limit 500 не является полной репликой.

Local mutation и outbox фиксировать одной DB transaction. Сетевой запрос выполнять вне неё. Оп UUID/payload/base revision сохранять; ACK и mapping local→server ids применять атомарно. Учитывать новые local edits во время in-flight и auth generation при возврате ответа. Worker lease должен переживать crash без двух одновременных отправителей.

При потере ответа legacy POST после возможного commit — uncertain, без слепого replay. Для полной отправки предложить аддитивный server contract отдельно; не менять backend без согласования. GET-before-PATCH не устраняет race. 401 приостанавливает очередь, network error не стирает токен/данные; 409/422 требуют решения/исправления.

Читать `carpas-native-session-v1` до старого appBootVersion reset. Хранить Bearer в SecureStore, файлы — постоянно и по principal, в SQLite — paths/metadata. Перед успехом проверить durable file/DB commit; учитывать ENOSPC и ошибку фактической обработки media при HTTP 200.

Проверять kill после server commit до ACK, restart/lease, duplicate retry, web concurrency, старый cycleId, 401/403/422/429, смену аккаунта с in-flight, отзыв доступа/удаление, частичные snapshots, disk full и media missing. Реальная SQLite/device integration обязательна для DB гарантий. Не выдавать drafts-only режим за полную offline-синхронизацию.
