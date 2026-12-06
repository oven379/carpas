---
name: carpass-native-parity
description: Переносить и проверять экраны CarPass в React Native с сохранением текущего дизайна WebView. Применять для визуальной миграции CarPass, а не для редизайна сайта.
---

# Сохранение дизайна CarPass

Корень репозитория — на три уровня выше каталога skill. Прочитать `docs/mobile/README.md` и раздел 8 `docs/mobile/ARCHITECTURE.md`; новые выводы сверять с текущей веткой исходников.

Источник истины: действующий CSS/компонент и снятый baseline. `design-system/tokens/*.json`, старый AUDIT.md и `expo/theme.json` местами устарели. В частности, primary CSS `#79583F`, pressed `#61422F`, headings 400 и обычные cards без тени. Inter/Manrope в assets не доказывают их использование: текущий theme системный.

Для выбранного экрана определить web source, роль, native flag, зависимости прав/данных, варианты empty/loading/error/disabled и viewport. Снять baseline существующего WebView на каждой ОС с одинаковыми обезличенными fixtures, locale/font scale и scroll. Не подменять его screenshot desktop.

Перенести русские тексты, floating header, размеры/иерархию, cover crop и действия через RN components. Не заменять на стандартный tab bar/новый UI-kit без решения по дизайну. DOM/CSS/Framer Motion переводятся, а не импортируются как native. Safe-area применять один раз; native web input фактически 16px.

Сверить baseline/candidate/overlay на узких iOS/Android, с клавиатурой, длинным текстом и Dynamic Type. Проверить VoiceOver/TalkBack, focus после Modal, Android Back и reduced motion. Offline/sync статус добавлять компактно с сохранением видимого содержимого.

Передать frontend точные экраны/файлы, токены и допустимые платформенные отличия; QA — набор входов/состояний и визуальные артефакты. Если baseline не снят, явно пометить проверку как source-only, не объявлять pixel parity достигнутой.
