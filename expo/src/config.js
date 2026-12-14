import Constants from 'expo-constants'

const LOCAL_HOST = process.env.EXPO_OS === 'android' ? '10.0.2.2' : '127.0.0.1'

/** Адрес сайта, который открывается в WebView (берём только origin). */
const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL || 'https://carpasss.ru/auth/owner'
const API_BASE = String(process.env.EXPO_PUBLIC_API_BASE_URL || '').replace(/\/+$/, '')

export const APP_BOOT_VERSION = [
  Constants.nativeAppVersion || Constants.expoConfig?.version || '1.0.3',
  Constants.nativeBuildVersion ||
    Constants.expoConfig?.ios?.buildNumber ||
    Constants.expoConfig?.android?.versionCode ||
    'dev',
].join('-')

export function apiBaseUrl() {
  return API_BASE || `http://${LOCAL_HOST}:8088/api`
}

export function apiOrigin() {
  return apiBaseUrl().replace(/\/api\/?$/, '')
}

function webOrigin() {
  const m = /^(https?:\/\/[^/?#]+)/i.exec(WEB_URL)
  return m ? m[1] : 'https://carpasss.ru'
}

/**
 * URL страницы сайта для WebView. В нативном режиме сайт работает на HashRouter,
 * поэтому маршрут передаётся после `#`. Путь `/` открывает сайт как раньше, без hash.
 */
export function webUrlFor(path = '/') {
  const route = String(path || '/').startsWith('/') ? String(path || '/') : `/${path}`
  const query = `native=1&appBoot=${encodeURIComponent(APP_BOOT_VERSION)}`
  const base = `${webOrigin()}/auth/owner?${query}`
  return route === '/' ? base : `${base}#${route}`
}

/** Публичная ссылка сайта (для «Поделиться» и QR). */
export function siteUrl(path) {
  return `${webOrigin()}${path.startsWith('/') ? path : `/${path}`}`
}

/** id авто, если маршрут сайта — карточка `/car/:id` (без подстраниц). */
export function carIdFromRoute(path) {
  const m = /^\/car\/([^/?#]+)\/?(?:[?#]|$)/.exec(String(path || ''))
  return m ? decodeURIComponent(m[1]) : null
}

/** Маршрут сайта, на котором открыт гараж владельца. */
export function isGarageRoute(path) {
  return String(path || '').split('?')[0].replace(/\/+$/, '') === '/garage'
}

/** Ключ подсказок DaData (тот же публичный ключ, что VITE_DADATA_TOKEN у сайта). Без ключа город вводится вручную. */
export function dadataToken() {
  return String(process.env.EXPO_PUBLIC_DADATA_TOKEN || '').trim()
}
