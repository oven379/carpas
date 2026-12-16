# КарПас — инструкции для агентов

КарПас (carpasss.ru) — цифровая сервисная книжка автомобиля. Владелец ведёт гараж и личную историю,
детейлинг/СТО ведёт CRM и добавляет подтверждённые визиты, у авто есть публичная ссылка `/share/:token`.
Репозиторий публичный: секреты, ключи и личные заметки не коммитить.

## Карта репозитория

| Путь | Что там |
|---|---|
| `src/` | Веб-фронтенд: React 19 + Vite + react-router 7. Маркетинг, блог, гараж владельца, CRM и админка — одно приложение |
| `src/ui/pages/` | Страницы; маршруты в `src/App.jsx` (кабинеты грузятся через `lazyRetry`) |
| `src/ui/components.jsx`, `src/ui/*.jsx` | Общие компоненты: `ComboBox`, `AppDialog`, `toast`, редакторы визитов |
| `src/about-landing/`, `src/blog/` | Лендинги (`.tsx`/`.jsx`) и блог (`posts.jsx`) |
| `src/design/theme.css` | Токены светлой темы; `src/index.css`, `src/App.css` — общие стили |
| `src/api/` | HTTP-клиент; base URL — `getApiBaseUrl()` в `client.js` |
| `src/lib/` | Чистая логика с тестами `*.test.js` рядом |
| `backend/` | Laravel 9 + Sanctum, PostgreSQL 16, Redis. Маршруты `backend/routes/api.php`, тесты `backend/tests/Feature` |
| `expo/` | Мобильное приложение (Expo, нативные экраны по образцу мобильного сайта, остальное — WebView). Устройство и релиз — `docs/mobile-app/` |
| `scripts/` | Пререндер (`prerender.mjs`, маршруты в `routes.mjs`), sitemap, SEO-проверка, OG-картинки, ассеты сторов |
| `store-assets/`, `screenshots/` | Материалы для App Store / Google Play и скриншоты редизайна |

Роли API: владелец — `/owners/...` (`ensure.owner`), детейлинг — `/cars`, `/events`, `/docs`, `/claims`,
`/detailings/...` (`ensure.detailing`), админка — `/admin/support/...` (`admin.support`), публичные — `/public/...`, `/share/{token}`.

## Команды

- `docker compose up -d --build` — API на `http://127.0.0.1:8088` (Postgres на 5433, Redis на 6378).
- `npm run dev` — фронт на `:5173`, `/api` проксируется на 8088.
- `npm test` — тесты фронта (`node --test`, только `src/**/*.test.js`).
- `npm run lint` — ESLint.
- `npm run build` — Vite + обязательный пререндер через Chrome + sitemap + SEO-проверка. Нужен Chrome (`CHROME_PATH`).
- `npm run e2e` — сценарии в браузере (Playwright, локальный Docker API и Chrome); `npm run e2e:ui` — по шагам. Как писать — `e2e/README.md`.
- `npm run verify` — lint + test + build, то же, что CI (`.github/workflows/ci.yml`).
- `npm run test:backend` — тесты Laravel в Docker; в CI идут на SQLite в памяти.

## Важно знать

- Не выкладывать результат одного `vite build`: без пререндера нет SEO-страниц. Выкладка — `DEPLOY.md`.
- Новую индексируемую страницу добавлять в `scripts/routes.mjs`, иначе её не будет в пререндере и sitemap.
- Справочник марок/моделей: пакет `@al-bani/car-brands` (данные mobile.de) + `src/lib/carCatalogRu.js`
  (российские марки и модели, свои списки для BMW и Mercedes-Benz), объединение в `src/lib/carModels.js`.
- `ComboBox` по умолчанию показывает не больше 80 пунктов (`maxItems`); для длинных справочников задавать явно.
- В `android/`, `ios/` (не в git) лежат старые Capacitor-проекты и **release-keystore для Google Play** — не удалять и не трогать.
- Сессии: токены владельца и детейлинга хранятся раздельно (`src/ui/auth.js`); в нативном приложении сессия дублируется в SecureStore.

## Документы

- Актуальные: `README.md` (запуск), `DEPLOY.md`, `docs/mobile-app/` (приложение: устройство, сборка, App Store, APK), `MOBILE_RELEASE.md`, `SEO_INTERNAL.md`, `backend/MEDIA_STORAGE.md`, `design-system/FIGMA.md`.
- Пути владельца, сервиса и авто, состояния карточки и известные дыры в логике — `docs/FLOWS.md`.
  Домашнего сервиса нет, все сервисы равны: доступ — кабинет (`detailing_cabinet_cars`) или визиты, см. `DetailingCarAccess`. Обновлять при изменении привязки, заявок, ссылок или пробега.
- Клиенты CRM отдельно от авто (сделаны этапы 1–3, четвёртый не делаем) — `docs/CRM_CLIENTS.md`. Связь клиента с авто менять только через
  `backend/app/Application/Crm/ServiceClients.php`; поля `cars.client_*` устаревшие.
- Идея продукта и формулировки — `docs/CARPAS_IDEA.md`; структура и тексты страниц для бизнеса — `docs/BUSINESS_PAGES.md`.
  Прочитать перед правкой любых текстов о КарПас; сами файлы не редактировать.
- Журналы редизайна: `AUDIT.md`, `CHANGES.md`.
- Контракт API — по коду: `backend/routes/api.php` и `src/api/client.js` (старые ТЗ и брифы удалены, есть в истории git).
- Демо-данные для сидера — только `backend/database/seeders/demo-assets/`.
- APK для `/api/download/android` кладётся на сервер в `backend/storage/app/carpas-release.apk` (не в git).

## Команда агентов

Когда пользователь поручает команде интерфейсную задачу, ведущий агент распределяет её по ролям (конфигурации в `.codex/agents/`).

1. `carpas_ux_designer` описывает путь пользователя, текст, состояния и критерии приёмки. `carpas_ui_designer` уточняет внешний вид и адаптацию. Они могут работать параллельно и передают ведущему агенту единое решение.
2. `carpas_frontend` получает решение с указанием экранов и файлов, реализует его и сообщает о проверках. Подключай `carpas_integrations`, когда затронуты API, авторизация, сессии или обмен данными с мобильным приложением.
3. `carpas_qa` получает итоговые критерии и проверяет реализацию через пользовательские точки входа. Для найденного дефекта указывает шаги воспроизведения, ожидаемое и фактическое поведение.

Для передачи работы достаточно описать цель, решение, ограничения и признаки готовности. Ведущий агент объединяет результаты и разрешает расхождения. У каждого изменяемого файла один исполнитель одновременно.
