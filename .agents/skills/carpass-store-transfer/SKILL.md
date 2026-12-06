---
name: carpass-store-transfer
description: Готовить обновление CarPass поверх WebView-версии и передачу Apple Developer с сохранением идентификаторов, проверкой signing, сессий, push и локальных данных.
---

# Обновление и передача CarPass

Прочитать `docs/mobile/RELEASE_TRANSFER.md` из корня репозитория (три уровня выше skill). Проверить актуальные официальные правила Apple/Expo/Google перед планом фактической передачи; документация репозитория не доказывает состояние кабинетов.

В repo Bundle ID/applicationId — `ru.carpassport.app`, scheme `carpas`, version `1.0.3`, Android code 2. Сверить с опубликованными IPA/AAB и store records. Не создавать другой ID и не инициализировать новый EAS project до проверки существующего owner/projectId.

Инвентаризировать Account Holders/Team IDs, numeric app ID, entitlements/App ID prefix/keychain groups, signing/APNs/FCM, Play signing/upload certificates, EAS owner/projectId и максимальные build numbers. Секреты хранить вне git; читать только необходимые metadata.

Отдельно проверить обычное version upgrade и upgrade после Apple Team transfer. Legacy `carpas-native-session-v1` читать до appBootVersion очистки. Утрата Keychain может потребовать входа в прежний CarPass аккаунт; сохранение аккаунта не означает гарантии сохранения сессии. Проверить SQLCipher key и судьбу неотправленных черновиков, если включено шифрование.

Подготовить reviewable release candidate, transfer inventory и тестовый отчёт до фактических изменений кабинетов. Обычная разработка и этот skill не разрешают App Transfer, смену credentials/ownership, production migrations, submit/publish или рассылки. При полученном разрешении действовать в его пределах без повторных вопросов на каждую промежуточную обратимую проверку.

Результат: подтверждённые ID/signing, источники фактов, пройденные и непроверенные upgrade/push/links/auth/offline проверки, порядок внешних действий и безопасный план исправляющей сборки. Не обещать store downgrade или автоматическое восстановление Keychain как rollback.
