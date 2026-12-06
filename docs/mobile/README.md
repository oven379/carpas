# Carpas: аудит перед переходом на React Native

Дата: 6 декабря 2026. Репозиторий: `oven379/carpas`. База аудита: `db48d44f94f2fa9f8b33fbf2ee8eeb70b9779603` (`origin/main` после fetch). Ветка: `mobile/react-native`.

Статус: первый этап — исследование и проектирование. Нативное приложение, SQLite и sync пока **не реализованы**. Изменения этого этапа ограничены документацией, AGENTS.md и проектными skills.

Текущий статус разработки после аудита: [нативный тестовый срез и инструкция просмотра](PREVIEW.md). Выводы ниже описывают исходный снимок проекта, а не утверждают отсутствие последующей реализации.

## Результат и решения

Миграция возможна с сохранением серверных аккаунтов и текущих REST-контрактов. Expo уже есть; переписывать нужно продуктовый интерфейс, хранение и работу с данными, а не создавать ещё одну WebView-оболочку. Предлагается развивать существующий `expo/` независимо от `src/` и `backend/`.

Полноценная offline-запись с автоматическими повторами, защитой от дублей и конкурентных изменений требует дополнений API. Без изменений сервера доступны локальное чтение, постоянные черновики и ограниченный набор доказанно безопасных операций. Это промежуточный этап, а не выполнение полного требования к синхронизации.

Навигация по материалам:

- [Архитектура и протокол offline/sync](ARCHITECTURE.md).
- [Пошаговый план и критерии приёмки](PLAN.md).
- [App Store, идентификаторы и передача Apple Developer](RELEASE_TRANSFER.md).
- [Подбор Agent Skills](SKILLS.md).
- [Полный статический реестр API-маршрутов](API_ROUTES.md).
- [Инструкции мобильной разработки](../../expo/AGENTS.md).

## Объём и достоверность аудита

Инвентаризированы 1183 отслеживаемых файла: 225 в `src/`, 439 в `backend/`, 59 в `expo/`; остальные — assets, документация, скрипты, инфраструктура и сопутствующие материалы. Изучены маршрутизация и общая архитектура web, оба кабинета, дизайн, API-клиенты, контроллеры авторизации и ключевых сущностей, серверная схема/ресурсы, мобильная оболочка, push, signing, CI и release-документы. Бинарные/генерированные материалы учитывались по назначению; побайтовый анализ каждого изображения и исторических экспортов не проводился.

Основной checkout `/Users/nikolaj/Projects/carpas` содержит пользовательские незакоммиченные правки сайта/сервера и был на более старой main (`facd5e8`). Они исключены из базы аудита и не изменены. Работа изолирована в `/Users/nikolaj/.codex/worktrees/carpass-mobile-audit/carpas`.

Не проверены: production-БД и переменные окружения, фактически опубликованный IPA/AAB, App Store Connect, Play Console, Apple/Expo ownership, provisioning/entitlements, живые аккаунты, визуальные скриншоты на устройствах. Значения из репозитория не доказывают состояние магазинов. Production-запросы и миграции не выполнялись.

## Карта проекта

| Область | Найдено | Значение для миграции |
| --- | --- | --- |
| Web | React 19.2, Vite 8, React Router 7, JS/JSX; `src/App.jsx`, `src/ui/` | DOM/CSS переписываются на RN; тексты и чистые функции можно переносить |
| Мобильная оболочка | Expo SDK 55, RN 0.83.6; `expo/App.js` | Единственный продуктовый экран — удалённый WebView; есть biometrics, SecureStore, push |
| API | Laravel 9.52.21 в lock, Sanctum 3; `backend/routes/api.php` | Bearer подходит для native; не переходить на новую систему аккаунтов |
| БД/инфраструктура | PostgreSQL 16, Redis 7, PHP-FPM, nginx; Docker Compose | Локальная SQLite — клиентская реплика/очередь, не замена PostgreSQL |
| Дизайн | `src/design/theme.css`, `src/App.css`, `src/design/home-and-car.css` | Это основной источник; JSON-токены и прежний AUDIT.md частично устарели |
| Медиа | `MediaStorage.php`, `backend/config/media.php` | URL/data URI в JSON; вложение поддержки — multipart. Нужен контракт для каждого типа |
| Релиз | `expo/app.config.js`, `expo/eas.json`, Android Gradle | ID обеих платформ `ru.carpassport.app`; EAS project ID берётся из env |
| CI | `.github/workflows/ci.yml` | Проверяет web/backend; native typecheck, sync-тестов и сборок нет |
| Документы | `MOBILE_RELEASE.md`, `FRONTEND_BACKEND_API.md`, `AUDIT.md`, `TZ.md` | Использовать как контекст и сверять с кодом; встречаются старые адреса/токены дизайна |
| SEO/маркетинг | Лендинги, блог, prerender, sitemap, store-assets | Сохраняются на сайте; не включать их сборку в мобильный runtime |

## Функциональный объём

| Пользователь | Функции, которые нужно сохранить | Основные источники |
| --- | --- | --- |
| Владелец | Вход/регистрация/пароль, гараж, добавление/привязка авто, карточка/обложка, история, личные визиты, документы, ТО, wishlist, профиль/удаление аккаунта | `OwnerAuthPage`, `OwnerGaragePage`, `CarPage`, `CarEditPage`, `HistoryPage`, `DocsPage`, `GarageSettingsPage`, `CarMaintenance`, `CarWishlist` |
| Партнёр | Регистрация с проверкой, onboarding, компания/реквизиты, CRM/клиенты/фильтры/скидки/заметки, авто, визиты/черновики/услуги/работы/запчасти/гарантия, заказ-наряд/PDF, техкарты | `PartnerAuthDialog`, `DetailingOnboardingGate`, `DetailingClientsPage`, `DetailingSettingsPage`, `WorkItemsEditor`, `PartsItemsEditor`, `VisitOrderPdf.js`, `src/detailing/` |
| Обе роли | Заявки/привязки, уведомления, поддержка/вложения, выход, push и возврат к защищённому экрану | `RequestsPage`, `NotificationsPage`, `src/ui/support/`, `useLogout.js`, `expo/src/push.js` |
| Гость/ссылки | История `/share/:token`, сервис `/d/:id`, юридические страницы | `PublicCarPage`, `PublicDetailingPage`, `PolicyPage`, `TermsPage` |

Предложение по границам: продуктовые кабинеты и публичные share/service views — native; блог, маркетинговые лендинги и админка — сайт через системный браузер. Это проектное решение, которое нужно утвердить перед фиксацией объёма; в первом этапе ничего не удаляется. `/auth/partner` не является самостоятельным Route в App.jsx: партнёрский вход встроен в web-диалоги, но в native получит самостоятельный экран.

## Авторизация и сохранение пользователей

- Owner: `POST /api/owners/login`, `POST /owners/register`, `GET /owners/me`.
- Partner: `POST /api/detailings/login`, `POST /detailings`, `GET /me`. `GET /detailings/me` отсутствует; PATCH профиля использует `/detailings/me`.
- Sanctum personal access tokens; default expiration в конфиге — 180 дней, production env не проверен. Общего refresh/logout endpoint нет. Восстановление пароля и смена пароля отзывают токены; повторный вход — нормальный сценарий.
- Данные аккаунтов и hash паролей остаются на сервере. Новая регистрация существующим пользователям не нужна. Не сохранять пароль на устройстве и не вводить Firebase/Supabase Auth.
- Legacy SecureStore key: `carpas-native-session-v1`; содержит owner/detailing tokens и `appBootVersion`. `expo/App.js:42–44` удаляет его при смене версии. Новый bootstrap должен импортировать legacy запись до такой очистки; при недоступности Keychain показать обычный вход в существующий аккаунт.
- Профиль owner `/owners/me` не содержит `id`, но существующий `GET /api/user` возвращает его из authenticated model (`Owner.php` не скрывает id). С тем же Bearer подтвердить роль через `/owners/me`, затем извлечь только id из `/user`; полный сырой объект не сохранять. Detailing profile уже содержит id. Изменение API для stable identity не требуется. Owner email сейчас нельзя изменить через PATCH профиля (`SecurityHardeningTest`), но email не использовать вместо server id.
- Yandex OAuth сейчас возвращается на web callback. Native browser flow/redirect требует отдельного spike; в репозитории нет подтверждения готового native callback. Нельзя обещать перенос всех OAuth-сценариев без настройки провайдера.

## Готовность к offline и API-риски

| Находка | Доказательство | Следствие |
| --- | --- | --- |
| Нет SQLite/outbox/connectivity worker | `expo/package.json`, `expo/src/`; `src/lib/storage.js` использует LS/SS и fallback в память | Offline-сохранение требует нового слоя |
| Health/reload и refetch при возврате | `BackendHealthCheck`, `SyncClientDataOnTabReturn` в `src/App.jsx` | Это не sync; ошибка сети не должна сбрасывать экран/форму |
| Общих idempotency/revision/delta/tombstones нет | маршруты, контроллеры, resources, migrations | Потерянный ответ POST опасно автоматически повторять; concurrent PATCH может затереть web-правку |
| Есть специализированная защита ТО | `CarMaintenanceController.php:46–82`, `CarMaintenanceApiTest.php` | `cycleId` + 409 и повтор complete уже поддержаны; не изобретать другой цикл |
| Не все списки полные | `NotificationController.php:16` — limit 500 | Отсутствие записи в очередном ответе не доказывает удаление |
| Нет общей версии ресурсов | `ApiResources.php`, owner/detailing serialization | `updatedAt` нельзя предполагать обязательным или использовать как универсальный revision |
| Медиа в JSON и multipart | `MediaStorage.php`, `SupportTicketController.php` | Нужны постоянные локальные файлы и адаптеры; не хранить base64 в SQLite |
| Смена прав/правила пробега/редактирования | guards, `HistoryPage.jsx`, controllers/services | Сервер может отвергнуть offline-изменение; нужен восстановимый конфликт |
| Web PDF зависит от window.print | `src/ui/VisitOrderPdf.js` | Перенести генерацию в expo-print/sharing, экранирование HTML сохранить |
| Push не снимается при обычном logout | `src/ui/useLogout.js`, device-token routes | На native предусмотреть unregister и смену principal; offline logout не гарантирует удаление серверной регистрации |

## Сохранение дизайна

По коду актуальный фон `#F8F6F1`, поверхность `#FFFEFA`, текст `#231F1B`, кнопка `#79583F`, pressed `#61422F`. В `expo/theme.json` и JSON-токенах остался `#774A1B`. Действующий интерфейс использует системные шрифты; Inter/Manrope лежат в assets, но не подключены через `@font-face`. Заголовки общего theme — weight 400, карточки без обычной тени. Старый экспорт описывает другие значения.

Сначала зафиксировать WebView baseline отдельно на iOS и Android с одинаковыми данными и `data-native-app=1`, затем перенести computed styles в типизированные RN-токены. Сохранить floating header, композицию гаража, crop фото и русские тексты. Не заменять дизайн системным tab bar или новым UI-kit по умолчанию. Подробности — architecture и skill `carpass-native-parity`.

## Приоритеты риска

| Приоритет | Риск | Решение/условие |
| --- | --- | --- |
| P0 | Дубли/потеря изменений при offline retry | До full write-sync согласовать idempotency и условные записи на сервере |
| P0 | Изменение production или основной рабочей копии | Отдельная ветка/worktree; только docs на этом этапе |
| P0 | Другой ID или подпись лишит возможности обновления | Сверить магазин и entitlements до первого release build |
| P0 | Пересечение данных разных пользователей | Account-scoped SQLite/файлы/очередь; стабильная identity, auth fencing |
| P1 | Сессия теряется при обновлении/Apple transfer | Legacy migration + тест обновления; повторный вход при утрате Keychain |
| P1 | Дизайн расходится из-за старых токенов | Baseline фактических экранов; не принимать JSON за истину |
| P1 | Партнёрская CRM потеряется при owner-only MVP | Отдельный этап partner с теми же критериями полноты |
| P1 | OAuth/push после передачи не работает | Provider spike, EAS/APNs inventory и staging-проверка |
| P1 | Большие/личные медиа и backups | Account-scoped файлы, лимиты/очистка, защита БД и исключение чувствительных backups |

## Выполненные проверки

- В изолированной копии `npm test`: **25/25 passed**, 0 skipped. Есть предупреждение Node об experimental localStorage; тесты завершились успешно.
- Проверены git base/status, dependency manifests/lock, маршруты/guards и конфигурации платформ. Реестр 111 маршрутов и локальные ссылки 11 Markdown-файлов сверены; три проектных SKILL.md прошли штатный валидатор. Документальный QA не нашёл блокирующих дефектов; уточнён release gate для legacy web concurrent writes.
- Web lint/build, Laravel suite, Expo doctor/lint, iOS/Android сборки и device E2E **не запускались**. В изолированной копии нет node_modules/vendor; локальный PHP не найден. Документальный этап не изменяет runtime и не подтверждает работоспособность будущего native.
- В CI есть Laravel suite с SQLite in-memory и web-тесты; это не доказывает корректность будущей мобильной SQLite и PostgreSQL-конкурентности.

## Что потребуется на следующем этапе

Согласовать объём native-поверхностей и минимальные изменения API из архитектуры. Получить доступ к staging с тестовыми owner/partner и обезличенными данными, установленной магазинной версии, App Store Connect/Play/Expo metadata и ownership. Секреты и реальные клиентские данные в репозиторий не добавлять. Эти сведения не мешают завершению текущего документального этапа, но необходимы для проверки обновления, OAuth и выпуска.
