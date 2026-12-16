# Мобильное приложение Карпас

Нативное приложение для iOS и Android в папке `expo/` (Expo SDK 55, React Native 0.83, Expo Router).
Экраны владельца и сервиса сделаны нативно и повторяют мобильную версию сайта. Страницы, которые ещё не перенесены,
открываются в `WebView` с той же сессией.

| Документ | О чём |
|---|---|
| [RELEASE.md](RELEASE.md) | Сборка и выгрузка: iOS → App Store, Android → APK на сайте, тексты для магазина |
| [DEVELOPMENT.md](DEVELOPMENT.md) | Как устроено приложение, подходы и решения, как запускать и проверять |

Быстрые факты:

- Bundle id и package: `ru.carpassport.app`. Проект EAS: `@delodelai/carpas`.
- Версия для магазинов — `APP_VERSION` в `expo/app.config.js`. Номер сборки ведёт EAS сам (`appVersionSource: remote`).
- Сборки магазина и APK работают с продом: `https://back.carpasss.ru/api` (задано в `expo/eas.json`).
- APK для кнопки «Скачать для Android» на сайте: `backend/storage/app/carpas-release.apk` (не в git),
  отдаётся маршрутом `/api/download/android`.
- Тексты и поля App Store Connect: `store-assets/app-store-release/metadata/`.
