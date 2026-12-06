# Архитектура нативного CarPass

Статус: предлагаемое решение, 6 декабря 2026. Runtime на этом этапе не меняется. Факты о текущем проекте — в [аудите](README.md); порядок реализации — в [плане](PLAN.md).

## 1. Основные решения

1. Развивать `expo/` как отдельный TypeScript React Native клиент iOS/Android. Сохранить `ru.carpassport.app`. Web и Laravel остаются самостоятельными приложениями.
2. Все продуктовые экраны рендерить RN-компонентами. Общий бренд и композицию воспроизводить через собственные tokens/components поверх RN, без смены дизайна на стандартный UI-kit.
3. SQLite — источник локальных доменных данных и постоянной очереди. Сервер остаётся источником прав доступа и общей истины для нескольких устройств.
4. Сохранить Sanctum Bearer и текущие `/api` endpoints. Не копировать `src/api/client.js` целиком: он зависит от Vite, window и web auth storage.
5. Сначала реализовать совместимое чтение/черновики; полный write-sync включать по возможностям endpoint после согласования серверной защиты.
6. Не совмещать перенос всех экранов с неконтролируемым обновлением SDK. Текущая база SDK 55/RN 0.83.6; на техническом spike выбрать поддерживаемый стабильный SDK по требованиям магазинов и совместимости библиотек. Обновление SDK — отдельный проверяемый diff.

## 2. Слои и зависимости

```mermaid
flowchart TD
  UI[Нативные экраны и компоненты] --> UC[Сценарии и репозитории]
  UC --> DB[(SQLite: данные, черновики, outbox)]
  DB --> UI
  UC --> FS[Постоянные локальные файлы]
  EV[Старт, восстановление сети, возврат в приложение] --> SY[Sync coordinator]
  SY --> DB
  SY --> API[REST adapter /api]
  API --> BE[Существующий Laravel и PostgreSQL]
  SS[SecureStore и Auth service] --> SY
  BG[Фоновая задача по решению ОС] --> SY
```

Зависимость направлена от UI к сценариям и портам; domain не импортирует React, SQLite или fetch. HTTP DTO преобразуется в domain отдельно. UI не делает произвольные fetch/setState с доменными данными. Sync и UI используют один repository и одну стратегию транзакций.

Целевая структура (план, эти каталоги ещё не созданы):

```text
expo/
  src/app/                   # только маршруты Expo Router и layouts
    (auth)/                  # owner/partner login, register, recovery
    (owner)/                 # garage, car, history, docs, maintenance, wishlist
    (partner)/               # onboarding, CRM, company, visit/work-order
    shared/                  # notifications, requests, support
    share/[token].tsx
    d/[id].tsx
  src/features/              # screens, view models, use cases по предметным областям
  src/domain/                # типы, правила, ports; чистые функции
  src/data/
    api/                     # HTTP, DTO, endpoint adapters, capabilities
    db/                      # connection, migrations, queries
    repositories/            # локальные записи и reconciliation
    sync/                    # coordinator, outbox, lease, retry, conflicts
    media/                   # persistent files, staging, upload/download
  src/auth/                  # SecureStore, legacy migration, principal fencing
  src/design/                # tokens, primitives, компоненты CarPass
  src/platform/              # connectivity, lifecycle, push, links, PDF
  tests/                     # integration/unit, DB fixtures
  .maestro/                  # E2E через обычные входы
```

Переход с `App.js` на Router выполняется позднее отдельной задачей с изменением `main`; не оставлять два независимых entrypoint. Старые `expo/src/api.js` и `push.js` мигрировать постепенно, затем удалить после покрытия.

## 3. Библиотеки

| Потребность | Предлагаемый выбор | Ограничение |
| --- | --- | --- |
| Runtime/navigation | Expo, React Native, TypeScript strict, Expo Router | Версии React/RN/Router согласовывать через SDK, не обновлять независимо |
| SQLite | `expo-sqlite`, SQL migrations, parameter binding | [SQLite SDK 55](https://docs.expo.dev/versions/v55.0.0/sdk/sqlite/) поддерживает постоянную БД; WAL/foreign keys и реальные транзакционные тесты |
| Сеть | fetch + AbortController, `@react-native-community/netinfo` | Connectivity — сигнал попытки, не доказательство доступности API |
| Локальное UI-состояние | React state/context | Zustand только если появится измеримая потребность; доменные данные не переносить из SQLite |
| Query orchestration | TanStack Query, по необходимости | Не использовать persistQueryClient как вторую БД или замену outbox |
| Auth | имеющиеся `expo-secure-store`, `expo-local-authentication` | Миграция storage не привязана к build version |
| Медиа | `expo-file-system`, `expo-image`, `expo-image-picker`, `expo-document-picker`, `expo-image-manipulator` | Локальные файлы и лимиты; native permission/crop проверить на двух ОС |
| PDF/share | `expo-print`, `expo-sharing` | HTML только для печати/PDF, не основной UI; сохранить escaping, кириллицу и offline assets |
| UI | StyleSheet, `react-native-safe-area-context`, `react-native-svg`, `lucide-react-native` | Выбирать SDK-совместимые версии; сохранить вид CarPass |
| Motion | Reanimated/Gesture Handler при необходимости | Переносить существующее поведение, учитывать reduced motion |
| Background | `expo-background-task` + `expo-task-manager` | Дополнительная возможность; основной sync работает без фонового разрешения |
| Тесты | jest-expo, React Native Testing Library, Maestro | Mock SQLite недостаточен для транзакций/миграций; нужен device integration |

Новые пакеты пока не установлены. На spike: `npx expo install --check`, `npx expo-doctor`, проверка native build и package/license review; версии зафиксировать в мобильном lock. Нативные модули устанавливать через `npx expo install`. Не применять CNG `prebuild --clean`, пока не перенесены существующие Android signing/manifest customizations в config/plugins.

## 4. SQLite и локальные файлы

Одна физическая БД на principal: `environment + role + localPrincipalUuid`; стабильный serverAccountId хранится как атрибут привязки после подтверждения API. Отдельная публичная временная область не разделяет приватные таблицы. Для partner доступен id из `/me`; для owner — из существующего `GET /user` после проверки роли через `/owners/me` тем же Bearer. Полный raw `/user` не сохранять. Этот путь подтверждён кодом; staging contract test входит в spike.

Пока identity не проверена онлайн, не объединять очереди по email. При сохранении той же сессии использовать ранее назначенный localPrincipalUuid. При новой авторизации без доказуемой identity создать отдельную область; старые черновики оставить заблокированными до проверки принадлежности. Owner email текущим PATCH не меняется; возможные будущие изменения идентификаторов профиля не должны переименовывать БД. Токен не является ключом БД.

Предлагаемые таблицы:

| Таблица | Важные поля и назначение |
| --- | --- |
| `schema_migrations` | `version`, `applied_at`; forward-only миграции с контрольной суммой |
| `account_metadata` | local principal UUID, role, environment, verified server id, fetched identity metadata; без bearer |
| `cars` | local UUID PK, nullable server id UNIQUE, fields, remote snapshot, nullable remote revision, timestamps |
| `events` | local UUID, car FK, server id, source/role, isDraft, domain fields, remote snapshot/revision |
| `documents` | local UUID, car/event FK, server id, kind/title, remote URL, media FK |
| `maintenance` | car/category UNIQUE, cycleId, baseline/settings snapshot; права изменения по роли |
| `wishlist_items` | local/server ids, car FK, zone/title/note, pending completion |
| `crm_clients`, `client_notes` | доступные partner данные и локальные правки; не раскрывать owner заметки CRM |
| `claims`, `booking_requests`, `notifications` | server ids, domain payload, scope, fetched_at; права/ограниченные списки учитывать отдельно |
| `profiles` | snapshot owner/detailing; редактирование через отдельные use cases |
| `drafts` | local UUID, entity/type, schema version, payload, last_saved_at; постоянное восстановление формы |
| `outbox` | op UUID, principal UUID, entity, local id, operation kind, immutable payload snapshot, base revision, dependencies, state, attempt, next_attempt_at, lease_until, error code |
| `sync_checkpoints` | scope, cursor/snapshot marker, last_success_at; cursor null в legacy API |
| `conflicts` | operation id, base/local/remote snapshots, reason, resolution status |
| `media` | UUID, relative path, mime, size, hash, server URL, upload state, pin/ref count |

Это логическая схема: DTO полей и SQL миграции проектируются после contract fixtures. IDs сервера не смешивать с временными отрицательными числами. FK ведут на local UUID; server id появляется после ACK, атомарно вместе с outbox state. Денежные значения нормализовать без ошибок float; даты хранить UTC, отображать с учётом даты события и локали `ru-RU`.

Локальная запись и outbox фиксируются **одной** SQLite-транзакцией. Сетевой запрос не держит SQLite transaction открытой. Worker берёт lease атомарно, отправляет вне транзакции, применяет ответ отдельной транзакцией. Системное завершение процесса освобождает lease по timeout; повтор должен иметь тот же op id.

Медиа сначала копируется в постоянный staging на том же volume и проверяется, затем связывается в SQL; cross-filesystem/SQL атомарности нет. При сбое возможны orphan files — убирать отдельной GC, не теряя pending refs. Не удалять неотправленные файлы при LRU. Предусмотреть quota, ENOSPC и ручное освобождение только скачанного кэша. Cache eviction не удаляет доменные данные/черновики.

Для личных документов предлагается SQLCipher через config plugin и отдельный SecureStore key на principal; это требует development build и проверки совместимости. SQLite по умолчанию не зашифрована. Чувствительные файлы защищать отдельно, не считать шифрование БД шифрованием JPG/PDF. Исключить токены/ключи/очередь с PII из логов и неподходящих backups; проверить Android `allowBackup=true` и iOS file protection. Утрата ключа после Apple transfer не должна приводить к тихому удалению БД; серверные данные загрузить после входа, судьбу недоступных локальных черновиков явно показать.

## 5. Два режима совместимости

### A. Текущий API, без изменения сервера

- Загруженные данные читаются из SQLite, формы и фото сохраняются локально. Первый вход и первичная загрузка требуют сети.
- Автоматический pull — текущими GET, с ограничением параллелизма. Только документированно полный успешный snapshot позволяет обнаруживать отсутствие записи; при ошибке/частичной выборке ничего не удалять. Историю dirty-объекта не затирать.
- Generic POST и конфликтные PATCH не получают бесконечный автоматический replay. Для них — draft/online confirmation; после обрыва ответа состояние `uncertain`, показать «Результат отправки пока неизвестен», сверить сервер и предложить разрешение.
- GET перед PATCH помогает показать изменения, но не закрывает race. Не выдавать его за защиту от concurrent writes.
- Даже PATCH, который выглядит идемпотентным, может иметь side effects. Allowlist формировать по тестам конкретного endpoint. `mark read` использует конкретный id; `mark all` зависит от меняющегося набора и не ставится в такую же очередь.
- ТО использует исходный `cycleId`: конфликт 409 требует refresh/решения; не генерировать новый cycleId для слепого повтора. Не применять эту гарантию к произвольному созданию визита.

### B. Полная offline-синхронизация — предлагаемый аддитивный контракт

Следующие расширения **не реализованы** и **не разрешены к реализации на сервере текущим этапом**. Нормализация owner id необязательна; остальные гарантии нужны для общего безопасного write-sync:

| Расширение | Минимальная гарантия |
| --- | --- |
| Нормализованный id в owner `/me` (необязательно) | Убирает дополнительный вызов `/user`; стабильная identity уже доступна без правки сервера |
| `Idempotency-Key` на mutations | Ledger в серверной транзакции: principal+key+payload hash → сохранённый результат; одинаковый ключ/другой payload отвергается |
| `revision` и conditional writes | Атомарное сравнение base revision для PATCH/DELETE; 409/412 возвращает текущую версию; проверка и запись в одной транзакции |
| Определённый retry horizon | Ledger сохраняется дольше максимального возраста автоматически отправляемой операции; просроченную очередь не replay без reconciliation |
| Delta feed или согласованные snapshots | Cursor/keyset pagination, tombstones, отзыв доступа, серверный high-water mark, scope по principal |
| Единые ошибки и capability negotiation | Клиент не угадывает поддержку по номеру сборки; безопасный legacy fallback |
| Явный logout/revoke | Отозвать текущий token; refresh optional и не нужен для первого native login |

Пример будущего запроса: старый `POST /api/owners/cars/{id}/events` с прежним JSON и опциональным `Idempotency-Key: <op UUID>`. Ответ возвращает server id и revision. Старый web продолжает работать; политику concurrency для legacy unconditional writes надо продумать отдельно, при этом они также увеличивают revision. Отдельный `/sync/changes?cursor=...` — лишь вариант, окончательный путь требует согласования.

Release gate для режима B: определить защиту от concurrent unconditional writes старого web-клиента. Инкремент revision при web-записи защищает следующую проверку native, но не мешает уже устаревшей web-форме затереть новую native-запись. Для общей гарантии требуется согласованный контракт для всех писателей (включая минимальную web-адаптацию либо доказанный серверный механизм сохранения/разрешения конфликтов). Пока решение не реализовано и не проверено двумя клиентами, не заявлять отсутствие тихих потерь между web/mobile; это может потребовать отдельного согласования изменения сайта.

Client-side UUID сам по себе не даёт дедупликации. Сравнение полей/пробега/времени не даёт exactly-once. Не менять существующие payload/error semantics для web без contract/regression tests.

## 6. Алгоритм sync

1. После commit local mutation обновить UI. При offline — «Сохранено на устройстве»/«Ожидает синхронизации».
2. На startup/reconnect/resume/manual refresh захватить единственный worker lease. Перед отправкой проверить active principal, auth generation и доступность API; не полагаться только на NetInfo.
3. Синхронизировать зависимости: parent create → child events/docs → связанные операции. Один объект отправлять последовательно; независимые — ограниченно параллельно. Исходный payload операции неизменяем; новое редактирование создаёт следующую операцию.
4. Pull получить отдельно от dirty overlay. Проверить base revision/права. При наличии серверного idempotency контракта отправить с тем же op UUID при каждом retry.
5. ACK применить в одной DB transaction: remote snapshot/revision, server id mapping, статус outbox. Если пользователь уже редактировал запись после отправки, не затереть новые dirty fields ответом старой операции.
6. Повторить pull и применить deltas/snapshot, затем обновить checkpoint после полного успешного применения. Новый курсор нельзя фиксировать раньше данных.
7. Перед применением любого результата повторно проверить auth generation; ответ старого аккаунта не попадает в новую БД/UI.

| Результат | Поведение |
| --- | --- |
| Нет сети/timeout/5xx | Backoff с jitter только для безопасного replay; иначе uncertain. Без циклического reload/спиннера |
| 429 | Respect Retry-After, сохранить очередь |
| 401 | `blocked_auth`, остановить этот principal; предложить вход; не стирать drafts |
| 403/404 после отзыва доступа | Остановить связанные операции, убрать доступ к remote данным по политике; сохранить доступный пользователю собственный черновик отдельно |
| 409/412 | `conflict`, показать base/local/remote, не делать silent last-write-wins |
| 422 | `failed_validation`, ошибка у полей, редактирование создаёт исправленную операцию |
| ACK | `synced` только после транзакционного применения ответа и проверки результата медиа |
| Неизвестный результат legacy mutation | `uncertain`, остановить зависимые операции и провести reconciliation |

Outbox: `pending → in_flight → synced`; ответвления `retry_wait`, `blocked_auth`, `conflict`, `failed_validation`, `uncertain`, `cancelled`. Crash recovery не превращает автоматически `in_flight` в безопасный POST. Для B повтор с прежним key; для A — uncertain.

Слияние: непересекающиеся поля можно объединить только после проверки base и прав; пробег, принадлежность, визиты/ТО и список фото не merge по принципу max/last timestamp. Выполненный wishlist в текущем API удаляется — это отдельная операция, не обычное сохранение `completed=true` в локальном списке. Создание/подтверждение claims, share links, отправка записи в сервис, смена пароля/удаление аккаунта остаются онлайн-действиями, пока для них отдельно не утверждён offline-контракт.

## 7. Auth и миграция установленного приложения

1. До запуска старого `readNativeSession` напрямую прочитать `carpas-native-session-v1`. Не удалять из-за несовпадения appBootVersion.
2. Проверить schema/types, создать local principal metadata и перенести Bearer в versioned SecureStore keys. Legacy marker записать после успешной записи новой схемы; при сбое повторить безопасно. Legacy запись удалять лишь после подтверждённого импорта.
3. При online проверить `GET /owners/me` либо `GET /me`. При offline — локальный ограниченный доступ к ранее сохранённой области и статус ожидающей проверки; не объявлять token отозванным из-за timeout.
4. Сохранить server identity, role и auth generation. При 401 показать вход с прежним email без пароля; очередь остаётся привязана к старому principal до подтверждения identity.
5. При logout остановить workers, обработать pending drafts по явному выбору пользователя, снять push registration при возможности, очистить Bearer и закрыть защищённую область. Offline logout не должен обманно обещать серверный revoke. Смену token и смену principal различать.

Keychain после смены Apple Team и web localStorage не считаются гарантированно доступными. Если доступен только WebView-localStorage, возможна отдельная переходная migration build, но не вводить постоянный WebView ради native продукта. Условия и проверка — [release/transfer](RELEASE_TRANSFER.md). Обычное обновление и перенос между аккаунтами тестировать отдельно.

## 8. Состояния продукта и визуальная точность

Новый локальный черновик не отображать как отправленный в сервис/опубликованный. На экране видны last sync и pending count, ошибку связи показывать компактно поверх сохранённых данных. Пустая SQLite: «Эти данные ещё не загружены. Подключитесь к интернету». Отсутствующий файл: «Файл не сохранён на устройстве». ENOSPC: сохранение неуспешно, форма остаётся открытой.

Набор RN-токенов извлекать из действующего каскада: фон `#F8F6F1`, surface `#FFFEFA`, elevated `#F0ECE3`, input `#F1EDE6`; text `#231F1B/#514941/#665D51`; accent text `#81551F`, primary `#79583F`, pressed `#61422F`, on-primary `#FFFDF9`; border `#ECE6DB/#DDD5C8/#A89A86`; radii 8/12/20/28, primary 14. Общий card shadow отсутствует.

Системная типографика, base 15/1.6, theme headings 28/20/15, weight 400; локальные классы переопределяют эти размеры. Native web inputs фактически 16. Не подключать Inter/Manrope только из-за наличия файлов. Computed styles и эталоны экранов важнее этой краткой таблицы.

Baseline: текущий WebView с native flag, одинаковые fixtures, locale/font scale/scroll, iOS и Android отдельно. Сравнения baseline/candidate/overlay: 375/390/430 pt iOS, 360/412 dp Android, узкий layout 320. Проверить floating header, гараж empty/populated, card/cover crop, history, формы, docs, ТО/wishlist, CRM, dialogs, keyboard/errors. Геометрия, текст и порядок должны совпадать; rasterization различия оценивать отдельно.

Safe-area применять один раз через insets, Android Back и жесты работают нативно. Touch 44, Android hit area 48 без увеличения визуальных элементов; VoiceOver/TalkBack, Dynamic Type, reduced motion и длинные русские подписи входят в приёмку.

## 9. Lifecycle, push, ссылки и background

Push регистрировать после подтверждения account/role, получать свежий Expo token и upsert текущими device endpoints. Notification payload считать недоверенной ссылкой: allowlist маршрутов, проверка прав, никакой прямой подстановки JS/произвольного URL. Холодный запуск хранит pending destination до auth; локально отсутствующие данные загружает при сети. После logout уведомление не раскрывает чужую область. Backend unregister и privacy push payload — отдельная проверка.

Сохранить `carpas` scheme. HTTPS universal/app links потребуют AASA/assetlinks и web/domain настройки; это не выполнять без согласования изменения сайта. Yandex вход тестировать через системный браузер и текущий code/state контракт; не возвращать Bearer в произвольной deep link строке. Native redirect должен быть зарегистрирован провайдером; текущий web callback нельзя считать готовым native bridge.

[Expo BackgroundTask](https://docs.expo.dev/versions/v55.0.0/sdk/background-task/) планирует отложенную работу по решению ОС. Поэтому при открытом приложении sync стартует автоматически после восстановления связи, при следующем запуске тоже, а в фоне — когда ОС разрешит. Мгновенную отправку из принудительно закрытого приложения не обещать. QA фонового режима — на физических устройствах.

## 10. Проверяемость и выпуск

Для каждого endpoint хранить обезличенные contract fixtures response/request/errors, роль и capability (`read`, `online_write`, `safe_replay`). Обязательны реальная SQLite migration/rollback-on-failure, fault injection sync, два клиента с конкурентными записями, account switching и install-upgrade tests. Не использовать production для sync-тестов.

Собирать development client для обеих ОС, не полагаться на Expo Go. CI mobile после реализации: npm ci из `expo/`, typecheck, lint, unit, native integration/E2E, bundle/native build на согласованных runners. Отчёт crash/sync — без токенов, контактов, VIN/документов; telemetry provider и uploads согласовать по фактическим данным.

EAS OTA сейчас отключена в Android manifest. Не включать её автоматически. Если понадобится, runtimeVersion/native compatibility, backward-compatible SQLite migration и запрет отката на JS, не понимающий новую БД, проектируются до первого OTA. Store rollback — исправляющая сборка с повышенным build number; downgrade установленной версии не является планом восстановления.
