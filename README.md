# КарПас

Цифровая сервисная книжка автомобиля: гараж владельца, CRM для детейлинга/СТО и публичная история авто.
Сайт — https://carpasss.ru, API — https://back.carpasss.ru/api.

- Веб-фронтенд: React 19 + Vite (`src/`)
- Бэкенд: Laravel 9 + PostgreSQL + Redis (`backend/`)
- Мобильное приложение: Expo, WebView над сайтом (`expo/`)

Карта репозитория и правила для агентов — `AGENTS.md`.

## Локальный запуск

### 1. Бэкенд (нужен для входа, списков и сохранения)

```bash
docker compose up -d --build
npm run docker:migrate
```

Nginx + Laravel слушают **`http://127.0.0.1:8088`** (см. `docker-compose.yml`). Если бэкенд не запущен,
интерфейс покажет «Failed to fetch» или сообщение из `src/api/http.js`.

### 2. Фронтенд с горячей перезагрузкой

```bash
npm install
npm run dev
```

Откройте **`http://127.0.0.1:5173`**. Dev-сервер проксирует **`/api`** → `127.0.0.1:8088` (`vite.config.js`).
Если открывать по IP компьютера в локальной сети (например, с телефона), клиент тоже ходит на относительный `/api`.

### 3. Продакшен-сборка локально

```bash
npm run build     # Vite + пререндер через Chrome + sitemap + SEO-проверка
npm run preview   # http://127.0.0.1:4173, без HMR
```

Для пререндера нужен Chrome/Chromium (`CHROME_PATH`, если он не найден автоматически).

## Проверки

```bash
npm run verify        # lint + тесты фронта + сборка — то же, что CI
npm run test:backend  # тесты Laravel в Docker
```

На Windows `npm ci` иногда падает с `EPERM` на нативном модуле Vite/Rolldown — закройте dev-сервер и IDE или выполните `npm install`.

## Документация

- Выкладка и nginx — `DEPLOY.md`
- Мобильное приложение и сторы — `MOBILE_RELEASE.md`, `expo/README.md`
- SEO — `SEO_INTERNAL.md`
- Бэкенд и медиа — `backend/README.md`, `backend/MEDIA_STORAGE.md`
- Дизайн-система — `design-system/FIGMA.md`; журналы редизайна — `AUDIT.md`, `CHANGES.md`
