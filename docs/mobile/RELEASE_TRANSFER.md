# Обновление приложения и подготовка Apple Developer transfer

Подготовка, не выполненная передача. Дата проверки публичных инструкций: 6 декабря 2026. Доступа к App Store Connect/Play Console/EAS account в рамках аудита не было.

## Подтверждено только репозиторием

| Параметр | Текущее значение | Источник |
| --- | --- | --- |
| iOS Bundle ID | `ru.carpassport.app` | `expo/app.config.js:23` |
| Android applicationId/namespace | `ru.carpassport.app` | app config и `expo/android/app/build.gradle` |
| URL scheme | `carpas` | app config/Android manifest |
| Версия | `1.0.3` | app config/package |
| iOS buildNumber | `1.0.3` | app config; последнее опубликованное неизвестно |
| Android versionCode | `2` | config и Gradle; последнее опубликованное неизвестно |
| EAS project ID | env `EXPO_PUBLIC_EAS_PROJECT_ID`, fallback пустой | app config; owner/project не подтверждены |
| API production | `https://back.carpasss.ru/api` | `expo/eas.json`, `src/api/client.js` |
| Web entry | `https://carpasss.ru/auth/owner` | EAS/App.js; в новом native продукте не нужен для обычных экранов |
| iOS native project | Не отслеживается в repo | Проверять реальный build artifact/entitlements |
| Android native project | Отслеживается | Signing release требует env keystore или согласованного EAS pipeline |
| OTA | В tracked Android manifest updates disabled | Не включать в процессе переноса автоматически |

Сохранение строки Bundle ID необходимо, но недостаточно: нужно обновить существующую запись магазина с корректной подписью, версиями и перенесёнными правами. Не создавать приложение с новым ID ради нового React Native UI.

## Инвентарь перед release

Получить значения из кабинетов/архивов в защищённом доступе, не коммитить секреты:

- App Store numeric Apple ID, Bundle ID, SKU, опубликованные version/build, текущий Account Holder/Team ID и получатель.
- Entitlements из подписанного старого IPA: application-identifier/App ID prefix, keychain access groups, aps-environment, associated domains и прочие capabilities. Наличие/отсутствие capabilities не угадывать по одному app.config.
- Expo owner/projectId, доступы, build profiles/environments, источник signing credentials, push/APNs интеграция. Передача Apple не означает автоматическую передачу проекта Expo. Порядок ownership проверить по [Expo account types](https://docs.expo.dev/accounts/account-types/).
- Android Play package, Play App Signing status, app signing/upload certificate fingerprints и доступ к upload key; сохранить возможность подписать обновление. Требования см. [Android app signing](https://developer.android.com/studio/publish/app-signing).
- FCM/APNs credentials metadata, device registrations, push privacy, внешний OAuth/Yandex client и registered redirects.
- Установленная старая версия и тестовые аккаунты двух ролей; исходный IPA/AAB или доступ к тестовой раздаче для воспроизводимого upgrade.

## Порядок подготовки и передачи

1. Сверить ID/config с опубликованным приложением, не менять идентичность. Подготовить native release candidate и upgrade-тест до отправки пользователям.
2. Проверить возможность transfer в App Store Connect: у приложения должна быть выпущенная версия, подходящий статус, согласованные условия обоих аккаунтов и выполнены остальные критерии capabilities/IAP. До такой проверки transfer нельзя считать доступным. Источник: [Apple app transfer criteria](https://developer.apple.com/help/app-store-connect/transfer-an-app/app-transfer-criteria/).
3. Подготовить передачу исходников/assets, metadata, access inventory и план credentials. Согласовать порядок transfer относительно native релиза; по умолчанию разделить эти события, чтобы легче определить источник регрессии.
4. После отдельного разрешения владельцев выполнить App Transfer между Account Holders, проверить состояние в App Store Connect. App ID передаётся вместе с приложением; Keychain-доступ после обновления может потеряться, поэтому повторный вход должен работать. Для push проверить APNs credentials принимающей команды и настройки отправителя. Источник: [Apple transfer overview](https://developer.apple.com/help/app-store-connect/transfer-an-app/overview-of-app-transfer/).
5. Создать provisioning profiles принимающей команды для перенесённого App ID/distribution certificate; настроить release signing и проверить entitlements нового архива. Источник: [Apple accept app transfer](https://developer.apple.com/help/app-store-connect/transfer-an-app/accept-an-app-transfer/).
6. Отдельно урегулировать EAS ownership/access и projectId, повторно проверить push token registration обеих ролей. Не выполнять `eas init` с созданием нового проекта до инвентаризации существующего.
7. Выполнить TestFlight и Play internal upgrade поверх предыдущей версии: вход, локальные данные, permissions, push, links, PDF, SQLite migrations, background. Публикация — отдельное подтверждаемое действие после отчёта.

В коде не найден Sign in with Apple; если он обнаружится в опубликованном приложении/кабинете, добавить специальную миграцию идентификаторов пользователей по инструкциям Apple. Это не основание добавлять новую систему входа в миграцию CarPass.

## Аккаунты, сессия и локальные данные

Аккаунты, пароли и облачные данные сохраняются в текущем Laravel. Изменение Apple Team не требует создавать новых CarPass пользователей. Бесшовное сохранение входа — отдельный критерий: доступ к старому Keychain после transfer не гарантирован.

При обычном обновлении читать `carpas-native-session-v1` до старой проверки appBootVersion. При недоступной записи — повторный вход, без регистрации заново. Не переносить Bearer в UserDefaults/незашифрованный файл для обхода Team boundary. Legacy web cache и новая SQLite не имеют общей автоматической миграции: серверные данные загрузить заново, локальные неотправленные данные исследовать на установленной старой сборке.

Если требуется сохранить локальные черновики, недоступные будущему native reader, заранее подготовить и проверить переходную сборку на старой команде. Наличие такого кейса сначала доказать; не добавлять невидимую загрузку реальных данных в production без решения по контракту и приватности. При SQLCipher отдельно проверить доступ к DB key после смены Team — иначе локальные черновики могут остаться зашифрованными и недоступными.

## Версии, проверки и восстановление

- Получить максимальные использованные build numbers из магазинов/EAS, затем назначить возрастающие значения. `autoIncrement` не доказывает правильность tracked Gradle или выбранного источника appVersion; зафиксировать единый источник отдельно для каждой платформы.
- Не менять minimum OS, supportsTablet, permission тексты и capabilities случайно при prebuild. Android release-проверка должна подтвердить фактическое получение signing credentials, а не использовать debug key.
- Проверить privacy labels/data safety, permission prompts, in-app account deletion, policy/support URLs, demo credentials для review. Новые offline/backups/telemetry описать по реальной реализации.
- Release candidate не считается проверенным по одному Expo Go: нужны подписанные сборки и физические устройства, включая push/биометрию.
- Для восстановления сохранить предыдущие исходники/config/assets и серверную совместимость. Store downgrade/возврат Apple Team не является автоматическим rollback. Исправление выпускается новым build; SQLite migration должна поддерживать заранее выбранную совместимость.

## Итоговый release gate

ID и подпись подтверждены кабинетом/архивом; native upgrade тест двух ролей прошёл; непроверенные OAuth и sync операции не выдаются за готовые; данные и drafts не теряются; push/Keychain проверены после передачи; TestFlight/Play candidate проверен; владельцу передан reviewable отчёт с оставшимися ограничениями. На первом этапе эти пункты — план, а не выполненные действия.
