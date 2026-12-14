const path = require('path')
const { getDefaultConfig } = require('expo/metro-config')

const config = getDefaultConfig(__dirname)

// Чистая логика сайта (`src/lib`: форматирование, пробег, ТО) используется и в приложении без копий.
config.watchFolders = [...(config.watchFolders || []), path.resolve(__dirname, '../src/lib')]

module.exports = config
