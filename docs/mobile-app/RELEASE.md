# Сборка и выгрузка приложения

Все команды — из папки `expo/`. Сборки идут в облаке EAS, Xcode и Android Studio не нужны.

## 0. Перед любой сборкой

1. Если меняли API — **сначала выложить бэкенд и сайт** (`DEPLOY.md`): приложение работает с продом,
   а проверяющий Apple заходит в боевые аккаунты.
2. Для новой версии в магазине поднять `APP_VERSION` в `expo/app.config.js` (например `1.1.0` → `1.2.0`).
   Номер сборки (`1.0.9`, `1.0.10`…) увеличивать не нужно — EAS делает это сам.
3. Проверки:

   ```bash
   npx expo lint
   npx expo export -p ios --output-dir /tmp/carpas-export && npx expo export -p android --output-dir /tmp/carpas-export
   ```

### Почему команды сборки такие длинные

```bash
EAS_NO_VCS=1 EAS_PROJECT_ROOT=.. npx eas-cli@latest build …
```

- `EAS_PROJECT_ROOT=..` — в архив попадает корень репозитория: приложению нужен общий код сайта `src/lib`.
- `EAS_NO_VCS=1` — архив собирается по `.easignore` в корне, а не по git. Без этого в архив попадает `.git`
  (сотни мегабайт), и загрузка обрывается.
- `.easignore` оставляет только `expo/` и `src/`, секреты и старые нативные проекты исключены. Нормальный размер архива — 4–7 МБ.

Если загрузка падает с `socket hang up` или `EPIPE` при маленьком архиве — это сеть: повторить, переключить VPN.

## 1. iOS → App Store

### Сборка

```bash
EAS_NO_VCS=1 EAS_PROJECT_ROOT=.. npx eas-cli@latest build -p ios --profile production
```

- На вопрос «Do you want to log in to your Apple account?» — **no**. Сертификат распространения и профиль
  уже лежат в EAS (`npx eas-cli credentials -p ios` покажет «All credentials are ready»).
- На вопрос о Push Notifications — **no**, пока нет ключа APNs (`.p8`).
- Сборка идёт 15–30 минут.

### Загрузка в App Store Connect

`eas submit` с Apple ID без доступа к сертификатам команды не работает («no team associated»), поэтому:

1. На странице сборки на expo.dev — **Download**, скачается `.ipa`.
2. Приложение **Transporter** (Mac App Store) → войти Apple ID участника команды → перетащить `.ipa` → **Deliver**.
3. Через 10–30 минут сборка появится в App Store Connect → TestFlight.

Transporter показывает иконку и название из карточки магазина, а не из файла — это нормально.
Проверить, что внутри сборки, можно так: скачать `.ipa`, распаковать и посмотреть `Payload/*.app/Info.plist`.

Альтернатива без Transporter: ключ App Store Connect API (`.p8` + Key ID + Issuer ID, создаёт админ команды
в Users and Access → Integrations). Тогда работает
`npx eas-cli@latest submit -p ios --id <id сборки>`. Ключ хранить вне репозитория.

### TestFlight

TestFlight → «Внутреннее тестирование» → создать группу → добавить тестеров (участников команды) → добавить сборку.
Тестер открывает письмо-приглашение **на iPhone** → View in TestFlight → Установить.

### Отправка версии на проверку

1. App Store Connect → приложение → «+» рядом с «Приложение для iOS» → номер версии (= `APP_VERSION`).
2. «Информация о приложении»: название, подзаголовок (меняются только вместе с новой версией).
3. Страница версии: скриншоты 6,9" (1320×2868), рекламный текст, описание, ключевые слова, «Что нового»,
   сборка, данные для проверки (боевые тестовые аккаунты владельца и сервиса), способ выпуска.
   Готовые тексты — `store-assets/app-store-release/metadata/`.
4. «Добавить для проверки» → «Отправить на проверку». Проверка обычно 1–2 дня.

Скриншоты удобно снимать в симуляторе iPhone 17 Pro Max (размер ровно 1320×2868): Cmd+S в Simulator,
файлы ложатся на рабочий стол. Данные — локальные (см. DEVELOPMENT.md → «Демо-данные»).

Предупреждение Apple про SDK (ITMS-90725) — не ошибка: до апреля 2027 нужно перейти на образ EAS с Xcode 27
(`"ios": { "image": "latest" }` в профиле `eas.json`) вместе с обновлением Expo SDK.

## 2. Android → APK на сайте

Приложения нет в Google Play, пользователи скачивают APK с лендинга.

### Сборка

```bash
EAS_NO_VCS=1 EAS_PROJECT_ROOT=.. npx eas-cli@latest build -p android --profile preview
```

Профиль `preview` собирает `.apk` (у `production` был бы `.aab` для Google Play). APK скачивается кнопкой
**Download** на странице сборки или ссылкой из вывода команды.

### Выкладка на сайт

Кнопка «Скачать для Android» (`src/lib/appLinks.js`) ведёт на `<API>/download/android`,
маршрут в `backend/routes/api.php` отдаёт файл `backend/storage/app/carpas-release.apk`.

1. Локально: скопировать APK в `backend/storage/app/carpas-release.apk` и проверить
   `curl -I http://127.0.0.1:8088/api/download/android` → `200`, `application/vnd.android.package-archive`.
2. На сервере: положить тот же файл в `storage/app/carpas-release.apk` бэкенда, например

   ```bash
   scp carpas-release.apk <сервер>:<путь к backend>/storage/app/carpas-release.apk
   ```

   и проверить `curl -I https://back.carpasss.ru/api/download/android`.

Файл в git не попадает (`*.apk` в `.gitignore`), выкладывать его нужно руками при каждом обновлении.

### Подпись

APK подписан ключом, который хранит EAS (`npx eas-cli credentials -p android`). Старые APK (до версии 1.1.0)
подписаны другим ключом — поверх них новый не встанет, пользователю нужно удалить старое приложение и
поставить новое. Дальше обновления ставятся поверх, пока ключ EAS тот же. **Не удаляйте Android-ключ в EAS.**

Для Google Play когда-нибудь: `--profile production` даёт `.aab`; release-keystore старого Capacitor-проекта лежит
в корневой `android/` (не в git, не трогать).

## 3. Что хранится вне репозитория

| Что | Где |
|---|---|
| Сертификат распространения iOS (`.p12`) и профиль (`.mobileprovision`) | загружены в EAS; копии — у владельца аккаунта, не в репозитории |
| Пароли от `.p12`, ключи `.p8` | менеджер паролей |
| Android-ключ APK | EAS |
| Релизный APK | `backend/storage/app/carpas-release.apk` на сервере |

`credentials.json`, `*.p12`, `*.mobileprovision`, `*.p8` есть в `.gitignore` и `.easignore` — не коммитить.

## 4. Чек-лист релиза

- [ ] Бэкенд и сайт выложены, миграции выполнены.
- [ ] `APP_VERSION` поднят, `npx expo lint` и `expo export` проходят.
- [ ] iOS: сборка → Transporter → TestFlight проверен на проде → версия заполнена → отправлена на проверку.
- [ ] Android: сборка `preview` → APK проверен на телефоне → `carpas-release.apk` заменён на сервере.
