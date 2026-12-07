# Carpas — нативный тестовый клиент

React Native + Expo для iPhone и Android. Основной интерфейс отрисовывается нативно, данные читаются из account-scoped SQLite, актуальные серверные данные загружаются при возвращении связи. Локальные черновики пока не отправляются на сервер.

[Как посмотреть preview и что проверить](../docs/mobile/PREVIEW.md) · [Архитектура](../docs/mobile/ARCHITECTURE.md) · [План](../docs/mobile/PLAN.md)

```sh
cd expo
npm ci
npm run verify
npm run start
```

Development mode требует установленную dev-сборку и Metro. Сейчас фокус проверки — iPhone. Для автономной проверки без Metro:

```sh
npm run build:ios:simulator
npm run build:android:preview
```

iOS simulator: `build/ios-simulator/Build/Products/Release-iphonesimulator/Carpas.app`. Android: `artifacts/Carpas-preview.apk` (`ru.carpassport.app.preview`, debug-подпись, отдельная тестовая установка).

Production Bundle ID/package остаётся `ru.carpassport.app`. Тестовая Android-сборка не заменяет опубликованное приложение. Для iOS планируется App Store после проверки и передачи; для Android — подписанный APK для скачивания с сайта.

API по умолчанию: `https://back.carpasss.ru/api`. Для отдельного тестового API до сборки задать `EXPO_PUBLIC_API_BASE_URL`. Это публичный адрес, не место для секретов. Демо открывается отдельно кнопкой «Посмотреть демо», аккаунт и сеть для него не нужны.

Работа ведётся только в `mobile/react-native`. Сайт, backend и production-конфигурации не меняются без согласования. Неперенесённые функции и ограничения preview перечислены в связанном руководстве.
