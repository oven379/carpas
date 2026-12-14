import * as Notifications from 'expo-notifications'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useMemo, useRef, useState } from 'react'
import { SafeAreaView } from 'react-native-safe-area-context'
import { WebView } from 'react-native-webview'
import { carIdFromRoute, isGarageRoute, webUrlFor } from '../src/config'
import { createHrefFor } from '../src/crm'
import { resetToLogin } from '../src/navigation'
import { useSession } from '../src/session'
import { colors } from '../src/theme'
import { REQUEST_SESSION_JS, SESSION_BRIDGE_JS, bootstrapJs } from '../src/web-bridge'

/** Нативный экран для маршрута сайта или null, если такого экрана пока нет. */
const LOGIN_ROUTE = /^\/auth(\/owner)?\/?$/
const PARTNER_LOGIN_ROUTE = /^\/auth\/partner\/?$/
const CRM_ROUTE = /^\/detailing(\/clients)?\/?$/

/** Нативный экран сервиса для маршрута сайта или null. */
function crmHrefFor(path) {
  const clean = String(path || '').split(/[?#]/)[0]
  if (CRM_ROUTE.test(clean)) return '/crm'
  // Новый визит и карточка авто у сервиса нативные; история, правка авто и старые визиты пока на сайте.
  const history = /^\/car\/([^/]+)\/history\/?$/.exec(clean)
  if (history && /[?&]new=1(&|$)/.test(String(path))) {
    return { pathname: '/visit/new', params: { carId: decodeURIComponent(history[1]) } }
  }
  if (clean === '/requests') return '/crm'
  if (clean === '/detailing/landing' || clean === '/detailing/settings') return '/service-settings'
  const created = createHrefFor(path)
  if (created) return created
  const edit = /^\/car\/([^/]+)\/edit\/?$/.exec(clean)
  if (edit) return { pathname: '/car-form', params: { id: decodeURIComponent(edit[1]) } }
  const car = /^\/car\/([^/]+)\/?$/.exec(clean)
  return car ? { pathname: '/car/[id]', params: { id: decodeURIComponent(car[1]) } } : null
}

/** Экран входа (владельца или партнёра) для маршрута сайта или null. */
function loginHrefFor(path) {
  const clean = String(path || '').split(/[?#]/)[0]
  if (LOGIN_ROUTE.test(clean)) return '/login'
  if (PARTNER_LOGIN_ROUTE.test(clean)) return '/partner-login'
  return null
}

function nativeHrefFor(path) {
  if (isGarageRoute(path)) return '/garage'
  const clean = String(path || '').split(/[?#]/)[0]
  if (clean === '/create') return '/car-form'
  if (clean === '/notifications') return '/notifications'
  if (clean === '/garage/settings') return '/settings'
  const docs = /^\/car\/([^/]+)\/docs\/?$/.exec(clean)
  if (docs) return { pathname: '/doc/new', params: { carId: decodeURIComponent(docs[1]) } }
  const edit = /^\/car\/([^/]+)\/edit\/?$/.exec(clean)
  if (edit) return { pathname: '/car-form', params: { id: decodeURIComponent(edit[1]) } }
  const carId = carIdFromRoute(path)
  return carId ? { pathname: '/car/[id]', params: { id: carId } } : null
}

/**
 * Экран сайта. Пока владелец залогинен, гараж и карточку авто сайта не показываем:
 * переходим в их нативные версии.
 */
export default function WebScreen() {
  const params = useLocalSearchParams()
  const path = typeof params.path === 'string' && params.path ? params.path : '/'
  const router = useRouter()
  const { sessionRef, saveSession, clearSession } = useSession()
  const webViewRef = useRef(null)
  const reloadTimeoutRef = useRef(null)
  const routeRef = useRef(path)
  const leftRef = useRef(false)

  // Сессия читается один раз при открытии: иначе каждое её обновление перезагружало бы страницу.
  const [initialSession] = useState(() => sessionRef.current)
  // Источник правды — сессия в SecureStore: без неё сайт не должен поднимать старый вход из своего хранилища.
  const clearAuth = params.logout === '1' || !(initialSession?.ownerToken || initialSession?.detailingToken)
  const injectedBefore = useMemo(
    () => bootstrapJs(clearAuth ? null : initialSession, { clearAuth }),
    [clearAuth, initialSession],
  )
  const source = useMemo(
    () => ({ uri: webUrlFor(path), headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' } }),
    [path],
  )

  // Экран сайта, у которого уже есть нативная версия, уходит в неё: назад по стеку,
  // если экран уже открыт, иначе заменой (dismissTo).
  // Нативный экран для маршрута — по роли: у владельца свои экраны, у сервиса свои, без входа — экраны входа.
  const targetFor = useCallback(
    (nextPath) => {
      const s = sessionRef.current
      if (s?.ownerToken) return nativeHrefFor(nextPath)
      if (s?.detailingToken) return crmHrefFor(nextPath)
      return loginHrefFor(nextPath)
    },
    [sessionRef],
  )

  const goNative = useCallback(
    (nextPath) => {
      const target = targetFor(nextPath)
      if (!target || leftRef.current) return Boolean(target)
      leftRef.current = true
      router.dismissTo(target)
      return true
    },
    [router, targetFor],
  )

  const onRoute = useCallback(
    (nextPath) => {
      routeRef.current = nextPath
      if (targetFor(nextPath)) {
        goNative(nextPath)
        return
      }
      // Сразу после входа на сайте токен мог ещё не дойти — просим сайт прислать сессию.
      if (nativeHrefFor(nextPath) || crmHrefFor(nextPath)) webViewRef.current?.injectJavaScript(REQUEST_SESSION_JS)
    },
    [goNative, targetFor],
  )

  const onMessage = useCallback(
    (event) => {
      let data = null
      try {
        data = JSON.parse(event.nativeEvent.data)
      } catch {
        return
      }
      if (!data || typeof data !== 'object') return

      if (data.type === 'carpas-route') {
        onRoute(String(data.path || '/'))
        return
      }

      if (data.type === 'carpas-session-clear') {
        clearSession()
        // Выход из аккаунта: убираем нативный гараж из стека, остаётся только сайт.
        leftRef.current = true
        resetToLogin(router)
        return
      }

      if (data.type === 'carpas-notification-badge') {
        Notifications.setBadgeCountAsync(Math.max(0, Number(data.count || 0))).catch(() => {})
        return
      }

      if (data.type === 'carpas-session') {
        saveSession(data)
        goNative(routeRef.current)
      }
    },
    [clearSession, goNative, onRoute, router, saveSession, sessionRef],
  )

  const onWebViewError = useCallback(() => {
    if (reloadTimeoutRef.current) clearTimeout(reloadTimeoutRef.current)
    reloadTimeoutRef.current = setTimeout(() => {
      webViewRef.current?.reload()
    }, 3000)
  }, [])

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <WebView
        ref={webViewRef}
        source={source}
        cacheEnabled
        cacheMode="LOAD_DEFAULT"
        javaScriptEnabled
        domStorageEnabled
        sharedCookiesEnabled
        setBuiltInZoomControls={false}
        textZoom={100}
        scalesPageToFit={false}
        allowsBackForwardNavigationGestures={false}
        injectedJavaScriptBeforeContentLoaded={injectedBefore}
        injectedJavaScript={SESSION_BRIDGE_JS}
        onMessage={onMessage}
        onError={onWebViewError}
        onHttpError={(e) => {
          if (e.nativeEvent.statusCode >= 500) onWebViewError()
        }}
        style={{ flex: 1, backgroundColor: colors.bg }}
      />
    </SafeAreaView>
  )
}
