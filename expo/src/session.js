import * as LocalAuthentication from 'expo-local-authentication'
import * as Notifications from 'expo-notifications'
import * as SecureStore from 'expo-secure-store'
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { APP_BOOT_VERSION } from './config'
import { registerPushForSession, unregisterPushForSession } from './push'

const SESSION_STORE_KEY = 'carpas-native-session-v1'

async function readNativeSession() {
  try {
    const raw = await SecureStore.getItemAsync(SESSION_STORE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed?.appBootVersion !== APP_BOOT_VERSION) {
      await SecureStore.deleteItemAsync(SESSION_STORE_KEY)
      return null
    }
    const canUseBiometrics =
      (await LocalAuthentication.hasHardwareAsync().catch(() => false)) &&
      (await LocalAuthentication.isEnrolledAsync().catch(() => false))
    if (canUseBiometrics) {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Войти в КарПас',
        cancelLabel: 'Ввести пароль',
        fallbackLabel: 'Код устройства',
        disableDeviceFallback: false,
      }).catch(() => ({ success: false }))
      if (!result?.success) return null
    }
    return parsed
  } catch {
    return null
  }
}

async function writeNativeSession(session) {
  try {
    await SecureStore.setItemAsync(
      SESSION_STORE_KEY,
      JSON.stringify({ ...session, appBootVersion: APP_BOOT_VERSION }),
    )
  } catch {
    // ignore
  }
}

async function clearNativeSession() {
  try {
    await SecureStore.deleteItemAsync(SESSION_STORE_KEY)
  } catch {
    // ignore
  }
}

function tokensKey(session) {
  return `${String(session?.ownerToken || '')}:${String(session?.detailingToken || '')}`
}

/** Сессия, как её передаёт сайт: owner, ownerToken, detailingId, detailingToken. */
export function normalizeSession(data) {
  const ownerToken = String(data?.ownerToken || '')
  const detailingToken = String(data?.detailingToken || '')
  if (!ownerToken && !detailingToken) return null
  return {
    owner: data?.owner || null,
    ownerToken,
    detailingId: String(data?.detailingId || ''),
    detailingToken,
    appBootVersion: APP_BOOT_VERSION,
  }
}

const SessionContext = createContext(null)

export function SessionProvider({ children }) {
  const [ready, setReady] = useState(false)
  const [session, setSession] = useState(null)
  const sessionRef = useRef(null)
  const pushRegisteredKey = useRef('')

  useEffect(() => {
    let cancelled = false
    readNativeSession().then((stored) => {
      if (cancelled) return
      sessionRef.current = stored
      setSession(stored)
      setReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!session?.ownerToken && !session?.detailingToken) return
    const key = tokensKey(session)
    if (pushRegisteredKey.current === key) return
    registerPushForSession(session)
      .then((res) => {
        if (res?.ok) pushRegisteredKey.current = key
      })
      .catch(() => {})
  }, [session])

  /** Сохраняет сессию из WebView; пишет в SecureStore только при изменении. */
  const saveSession = useCallback((data) => {
    const next = normalizeSession(data)
    if (!next) return
    const prev = sessionRef.current
    if (prev && JSON.stringify({ ...prev, appBootVersion: '' }) === JSON.stringify({ ...next, appBootVersion: '' })) {
      return
    }
    sessionRef.current = next
    setSession(next)
    writeNativeSession(next)
  }, [])

  const clearSession = useCallback(() => {
    // Токены сессии ещё действуют — успеваем отвязать устройство на сервере.
    unregisterPushForSession(sessionRef.current).catch(() => {})
    pushRegisteredKey.current = ''
    sessionRef.current = null
    setSession(null)
    clearNativeSession()
    Notifications.setBadgeCountAsync(0).catch(() => {})
  }, [])

  const value = useMemo(
    () => ({ ready, session, sessionRef, saveSession, clearSession }),
    [ready, session, saveSession, clearSession],
  )

  return <SessionContext value={value}>{children}</SessionContext>
}

export function useSession() {
  const ctx = use(SessionContext)
  if (!ctx) throw new Error('useSession вне SessionProvider')
  return ctx
}
