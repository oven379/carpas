# Agent Skills для миграции CarPass

Подбор: 6 декабря 2026. Project skills подготовлены в этой ветке; внешние пакеты не установлены, глобальная конфигурация пользователя не изменена. Официальный каталог: [Expo Skills](https://docs.expo.dev/skills/), исходники [expo/skills](https://github.com/expo/skills). Перед подключением сверить версию skill с выбранным Expo SDK.

## Рекомендуемый внешний набор

| Skill | Применение в CarPass | Кто использует |
| --- | --- | --- |
| `expo-overview` | Выбор совместимого SDK/workflow | Ведущий, frontend, integrations |
| `expo-web-to-native` | Перенос Vite/DOM в RN | Frontend |
| `expo-design-system`, `expo-native-ui` | Токены и native-компоненты с сохранением CarPass | UI, frontend |
| `expo-router` | Маршруты, guards, links | Frontend, integrations |
| `expo-data-fetching` | HTTP, ошибки, reconnect | Integrations |
| `expo-dev-client` | Проверяемые dev builds двух ОС | Frontend, QA |
| `expo-upgrade` | Отдельный SDK spike | Integrations, frontend |
| `eas-app-stores` | Signing, версии, TestFlight/Play | Ведущий, integrations |
| `expo-animation` | По мере переноса motion | Frontend |

Внешний skill не заменяет контракт CarPass. Шаблон новой авторизации не разрешает заменить Sanctum; data-fetching cache не заменяет SQLite/outbox; типовой Apple UI не разрешает редизайн. `expo-dom` не подходит как основная стратегия для полностью нативного результата. `expo-project-structure` рассчитан на новые приложения: существующий `expo/` нельзя перестроить только ради шаблона.

На следующем этапе подключить выбранные skills штатным менеджером skills/plugins после просмотра источника; зафиксировать источник/revision и список установленных навыков. Не запускать бесконтрольно install-all или неизвестные скрипты. Этот подбор не означает, что skills уже доступны в текущей сессии.

## Подготовленные проектные skills

| Skill | Когда загружать | Инструкция |
| --- | --- | --- |
| `carpass-native-parity` | Перенос/проверка конкретного экрана или компонента CarPass | [SKILL.md](../../.agents/skills/carpass-native-parity/SKILL.md) |
| `carpass-offline-sync` | SQLite, repositories, очередь, auth/identity boundary, conflicts/media | [SKILL.md](../../.agents/skills/carpass-offline-sync/SKILL.md) |
| `carpass-store-transfer` | Upgrade, IDs, подпись, Apple/Expo ownership, release readiness | [SKILL.md](../../.agents/skills/carpass-store-transfer/SKILL.md) |

Навыки содержат только специфику проекта и ссылки на архитектуру. Они находятся в repo-local `.agents/skills/` и могут быть прочитаны по указанным путям, даже если host не обнаружит их автоматически в уже открытой сессии. Создание этих файлов не устанавливает внешние интеграции и не разрешает публикацию.

Для подготовки использован встроенный `skill-creator`; три SKILL.md проверены его штатным `quick_validate.py`. Общие инструкции команды сохранены в корневом AGENTS.md; мобильные ограничения — в `expo/AGENTS.md`.

## Разделение ролей

UX описывает пользовательский путь, состояния/тексты и acceptance; UI определяет visual baseline/tokens/adaptation. Frontend реализует согласованное решение. Integrations владеет auth/API/SQLite/sync и формулирует серверные proposals. QA воспроизводит сценарии через обычные входы на iOS и Android. На первом этапе UX/UI/integrations провели read-only анализ; QA проверяет документы, а не несуществующую реализацию.
