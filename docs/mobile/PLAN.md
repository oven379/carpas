# Пошаговый план разработки CarPass mobile

Статус: этап 0 выполнен документально. Разработка runtime не начата. Результаты нельзя считать готовой SQLite/sync реализацией. Основа — [аудит](README.md) и [архитектура](ARCHITECTURE.md).

## Порядок и точки готовности

| Этап | Работа и область файлов | Исполнители | Результат и условие перехода |
| --- | --- | --- | --- |
| 0. Аудит | `docs/mobile/`, root/Expo AGENTS, `.agents/skills/` | Ведущий + UX/UI/integrations | Карта функций, ограничения API, архитектура, release inventory и план; runtime не изменён |
| 1. Baseline и технические проверки | Fixtures/screenshots в mobile test artifacts; будущие Expo test/config files | UX+UI, integrations, QA | Матрица обоих кабинетов, native/web границы, screenshots, accounts/staging; проверены установленная версия, IDs, OAuth, SDK и обе dev builds |
| 2. Основа native | `expo/src/app`, `design`, `platform`, `auth`; mobile manifests/lock | Frontend; integrations для auth | TypeScript, Router, брендовые primitives, owner/partner login/onboarding, legacy SecureStore migration, возврат к исходному экрану |
| 3. Offline-хранилище | `expo/src/data/db`, `repositories`, `media`, `domain`, `tests` | Integrations; frontend для статусов | Миграции, account isolation, repository API, постоянные drafts/файлы, cold offline launch, crash/ENOSPC tests |
| 4. Owner read parity | Owner features/routes | Frontend по единому UX/UI решению | Гараж, авто, история, документы, ТО, wishlist, профиль; offline-чтение, недоступные файлы и пустые состояния |
| 5. Безопасные записи и sync | `data/sync`, endpoint adapters; предлагаемый backend/web concurrency diff только после согласования | Integrations; frontend для conflict/error UI | Durable outbox, dependency mapping, ACK, retry/error matrix. Полный write-sync требует B-контракта и защиты legacy web writes; без них остаются явно помеченные drafts/online actions |
| 6. Полный owner workflow | Owner forms, uploads, shares/claims, account settings | Frontend+integrations | Добавление/редактирование авто, личный визит, документы/фото, ТО/wishlist; прежние аккаунты, права/пробег, конфликты и удаление аккаунта |
| 7. Partner/CRM | Partner routes/features, PDF/print, техкарты | UX/UI → frontend, integrations | Верификация/onboarding, компания, CRM/заметки/скидки, авто/визиты/черновики, работы/запчасти/гарантия, заказ-наряд/PDF, техкарты; parity и offline критерии те же |
| 8. Общие сценарии | Requests, notifications, support, deep links, push | Frontend+integrations | Cold/warm links, обе роли, поддержка/вложения, системные permissions; revoke/unregister проверены |
| 9. Сквозная стабилизация | Mobile tests/CI и исправления в соответствующих модулях | QA + владелец дефектного файла | Полная матрица двух ОС, upgrade, офлайн/конкурентность/диск/медиа, visual overlays, a11y; блокирующих дефектов нет |
| 10. Передача и выпуск | Только согласованные release config/docs/store changes | Ведущий+integrations, QA | Проверенная передача/credentials, TestFlight/Play internal, обновление поверх старой версии, reviewable release candidate; submit/publish после отдельного разрешения |

Owner первым — очередность, а не исключение партнёров из финального объёма. Команда не переходит к full write-sync, пока проверка API не даёт безопасный replay. Этапы 1 и 3 должны закончиться до массового переноса форм. Работу по sync можно вести параллельно с read screens после согласования ports/DTO; один файл принадлежит одному исполнителю одновременно.

Текущий SDK 55 не объявляется целевой долгосрочной версией. На этапе 1 выбрать актуальную поддерживаемую связку Expo/RN/React, проверить store toolchain и необходимые модули. Решение и lock зафиксировать до этапа 2; не растягивать несовместимые обновления зависимостей на весь перенос.

## Конкретные задачи первых двух этапов разработки

1. Получить staging origin и тестовые owner/verified partner/pending partner без реальных клиентских данных. Снять web-native эталоны login, гаража, авто, history/docs/ТО/wishlist, CRM, визита и настроек.
2. Инвентаризировать published app ID/версии/entitlements, EAS owner/projectId, Android signing fingerprints; получить старую установленную сборку для upgrade. До проверки не менять runtimeVersion, scheme или credential ownership.
3. Провести spike Yandex browser callback. Зафиксировать необходимую настройку redirect/provider/domain; не вырезать OAuth из scope без решения пользователя.
4. Проверить SDK/development build iOS+Android. Сопоставить tracked Android customizations с app config/plugins. Не делать `prebuild --clean` до воспроизводимости signing и manifest.
5. Создать TypeScript entry/Router, tokens и базовые компоненты. Сначала перенести login + один read экран гаража и сравнить с baseline двух платформ.
6. Написать миграцию legacy SecureStore и проверить обычное version upgrade независимо от Apple transfer. Сохранять обе роли/токены из старой записи; выбирать активный кабинет явно.
7. Спроектировать contract fixtures и capabilities по реальным endpoints. Проверить stable owner id через существующий `/user` вместе с owner role guard; idempotency/revision proposal подготовить отдельным согласуемым diff/ADR.
8. После подтверждения вертикального среза подключить SQLite repositories и UI offline states; затем переносить остальные экраны по таблице.

## Что требует согласования

Подготовлены варианты, но не выполнены внешние/серверные изменения:

- **API:** idempotency ledger, revisions/conditional writes, changes/deletion/access feed, pagination, logout/revoke. Предложение сохраняет старые REST paths; concurrency policy для старого web нужно согласовать отдельно, поскольку защита от silent overwrite может потребовать минимальных web-изменений. До их согласования/проверки общая гарантия web/mobile не заявляется; регрессионные тесты обязательны.
- **Границы продукта:** native кабинеты владельца и партнёра + публичные share/service views; маркетинг/блог/админка открываются в браузере.
- **Store operations:** реальный app transfer, смена EAS owner/credentials, signing, production builds/upload/submit/publish. Полный пакет для проверки готовится перед разрешением на действие.
- **Web/domain/provider:** AASA/assetlinks и Yandex redirect, если spike потребует их. На первом этапе конфигурации не меняются.

Отказ от изменений API не останавливает native UI и локальные черновики, но исключает обещание полной безопасной автоматической отправки всех offline-изменений.

## Матрица приёмки

| Область | Проверка через пользовательскую точку входа | Успех |
| --- | --- | --- |
| Обычный аккаунт | Войти в каждой роли с прежним email/password | Тот же профиль и данные; без повторной регистрации |
| Partner verification | Новый/pending и одобренный партнёр | Pending не получает доступ к CRM; onboarding продолжается корректно |
| Upgrade | Установить старую магазинную сборку, войти, обновить поверх неё | ID сохраняется; доступный legacy token импортирован; при утрате Keychain есть вход в прежний аккаунт |
| Чтение offline | Загрузить гараж/историю/docs/CRM, включить авиарежим, завершить процесс и открыть снова | Данные открываются локально, время обновления видно; скачанные файлы доступны |
| Черновик offline | Создать визит/заметку с фото, закрыть приложение до сети | Текст и постоянные файлы восстанавливаются, не обозначены отправленными |
| Reconnect | Несколько offline-изменений, восстановить связь в открытом приложении | Sync запускается сам; зависимости соблюдены, UI не блокируется |
| Потеря ответа | Server commit → оборвать ответ → kill → restart | В режиме B один server effect с прежним op id; в режиме A uncertain без слепого повтора |
| Конкурентность | Web/второй телефон меняет объект после base snapshot | Нет silent overwrite; conflict UI сохраняет обе версии |
| ТО | Повтор complete с прежним cycleId; затем устаревший cycle | Нет лишнего визита; 409 показывает понятный конфликт |
| Авторизация | Отозвать token/сменить пароль на другом клиенте | Sync остановлен, drafts сохранены, повторный вход привязан к нужной identity |
| Смена аккаунта | Запустить sync A, выйти/войти B, дождаться ответа A | Данные/файлы/очередь A недоступны B; stale response не применяется |
| Права/удаление | Удалить/отвязать авто или отозвать доступ другим участником | Нет воскрешения записи; доступ отозван, собственный draft обработан явно |
| Ошибки | 403/404/409/412/422/429/5xx, HTML body, timeout/captive portal | Состояния различаются, форма не теряется, retry ограничен |
| Медиа | Picker cancel, denied permission, 6 фото/лимит docs, большой файл, remote missing | Чёткая ошибка/локальный статус; HTTP 200 сам по себе не подтверждает замену файла |
| Хранилище | ENOSPC, crash при DB migration/ACK/staging, повреждённый файл | Нет ложного успеха/частичного commit; сохранённое не стирается автоматически |
| Push/links | Cold/warm push, logout, другая роль, отсутствующий объект | Нужный разрешённый экран после auth, без чужих данных |
| Партнёрский визит | CRM → авто → черновик → работы/материалы → завершить → PDF | Суммы, скидки, гарантия, source/permissions и escaping сохранены |
| Дизайн | Platform baseline/candidate/overlay по всей экранной матрице | Сохранены геометрия, цвета, тексты, crop и состояния; различия рассмотрены UX/UI |
| Доступность | VoiceOver/TalkBack, большой текст, keyboard, Android Back, reduced motion | Поля и сохранение доступны, фокус корректен, нет обрезания важных данных |
| Background | Физические iOS/Android, resume/reconnect, force-quit | Foreground/next launch продолжает очередь; ограничения ОС не скрываются обещанием мгновенности |

QA для каждого дефекта указывает build/OS/роль, данные без PII, шаги, ожидаемое/фактическое и artifact. Списка unit-тестов недостаточно для приёмки миграции.

## Оценка и зависимости

Календарную оценку фиксировать после этапа 1: пока неизвестны фактические магазинные builds/credentials, native OAuth callback, объём legacy локальных данных и согласованный серверный sync-контракт. Основные отдельные потоки — native UI двух кабинетов, local data/sync и release/upgrade verification. Таблица задаёт зависимые результаты, а не обещание срока без этих данных.

## Условие завершения всей миграции

Обе роли проходят сохранённые сценарии на iOS и Android, визуальная матрица принята, локальные данные переживают offline/restart, разрешённые записи автоматически синхронизируются без дублей/тихих потерь, аккаунты сохранены, обновление проходит поверх старого приложения с прежним ID, передача и signing подтверждены. Этап A с локальными черновиками сам по себе не завершает эту цель.
