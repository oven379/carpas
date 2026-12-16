// Версия для магазинов; номера сборок (iOS buildNumber, Android versionCode) ведёт EAS — appVersionSource: remote.
const APP_VERSION = '1.1.0'
const theme = require('./theme.json')

module.exports = {
  expo: {
    owner: 'delodelai',
    name: 'Карпас',
    slug: 'carpas',
    scheme: 'carpas',
    version: APP_VERSION,
    orientation: 'portrait',
    icon: './assets/icon.png',
    splash: {
      image: './assets/splash.png',
      resizeMode: 'contain',
      backgroundColor: theme.background,
    },
    userInterfaceStyle: 'light',
    backgroundColor: theme.background,
    assetBundlePatterns: ['**/*'],
    runtimeVersion: APP_VERSION,
    ios: {
      bundleIdentifier: 'ru.carpassport.app',
      supportsTablet: false,
      infoPlist: {
        // Только стандартное шифрование (HTTPS) — App Store Connect не спрашивает про экспорт при каждой загрузке.
        ITSAppUsesNonExemptEncryption: false,
        NSCameraUsageDescription: 'КарПас использует камеру, чтобы вы могли добавить фото автомобиля, документов или профиля.',
        NSPhotoLibraryUsageDescription: 'КарПас использует доступ к фото, чтобы вы могли выбрать изображения для автомобиля, документов или профиля.',
        NSPhotoLibraryAddUsageDescription: 'КарПас может сохранять выбранные изображения в медиатеку, если вы разрешите это в системе.',
        NSFaceIDUsageDescription: 'КарПас использует Face ID, чтобы быстро и безопасно открыть сохранённый вход.',
      },
    },
    android: {
      package: 'ru.carpassport.app',
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#FAF6F1',
      },
      permissions: ['POST_NOTIFICATIONS'],
      blockedPermissions: [
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.SYSTEM_ALERT_WINDOW',
      ],
    },
    plugins: [
      [
        'expo-notifications',
        {
          color: theme.accent,
          defaultChannel: 'default',
        },
      ],
      [
        'expo-image-picker',
        {
          photosPermission: 'КарПас открывает галерею, чтобы прикрепить фото к записи в истории автомобиля.',
          cameraPermission: false,
          microphonePermission: false,
        },
      ],
      [
        'expo-local-authentication',
        {
          faceIDPermission: 'КарПас использует Face ID, чтобы быстро и безопасно открыть сохранённый вход.',
        },
      ],
      'expo-asset',
      'expo-router',
    ],
    extra: {
      eas: {
        projectId: '7a3663c7-d00c-439d-9e01-05ac6e086080',
      },
    },
  },
}
