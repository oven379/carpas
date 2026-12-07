const APP_VERSION = '1.0.3'
const ANDROID_VERSION_CODE = 2
const theme = require('./theme.json')

module.exports = {
  expo: {
    name: 'Carpas',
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
      buildNumber: APP_VERSION,
      supportsTablet: false,
      infoPlist: {
        NSCameraUsageDescription: 'Carpas использует камеру, чтобы вы могли добавить фото автомобиля, документов или профиля.',
        NSPhotoLibraryUsageDescription: 'Carpas использует доступ к фото, чтобы вы могли выбрать изображения для автомобиля, документов или профиля.',
        NSPhotoLibraryAddUsageDescription: 'Carpas может сохранять выбранные изображения в медиатеку, если вы разрешите это в системе.',
        NSFaceIDUsageDescription: 'Carpas использует Face ID, чтобы быстро и безопасно открыть сохранённый вход.',
      },
    },
    android: {
      package: 'ru.carpassport.app',
      versionCode: ANDROID_VERSION_CODE,
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: theme.background,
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
        'expo-local-authentication',
        {
          faceIDPermission: 'Carpas использует Face ID, чтобы быстро и безопасно открыть сохранённый вход.',
        },
      ],
      'expo-asset',
      'expo-sqlite',
      'expo-sharing',
      'expo-secure-store',
      ['expo-image-picker', { photosPermission: 'Carpas использует выбранные фотографии для обложки автомобиля.', cameraPermission: false, microphonePermission: false }],
    ],
    extra: {
      eas: {
        projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID || '',
      },
    },
  },
}
