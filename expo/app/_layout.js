import * as Notifications from 'expo-notifications'
import { Stack, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useCallback, useEffect, useRef } from 'react'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { notificationsApi } from '../src/api'
import { notificationHref } from '../src/notification-routes'
import { SessionProvider, useSession } from '../src/session'
import { colors } from '../src/theme'
import { ActionMenuHost } from '../src/components/action-menu'

/**
 * Нажатие на пуш: отмечаем уведомление прочитанным и открываем его экран (визит, авто, заявки…).
 * Работает и когда приложение было закрыто: ждём сессию (и Face ID), потом открываем.
 */
function NotificationRouting() {
  const router = useRouter()
  const { ready, session, sessionRef } = useSession()
  const handledRef = useRef(new Set())
  const pendingRef = useRef(null)

  const openResponse = useCallback(
    (response) => {
      const id = response?.notification?.request?.identifier
      if (!id || handledRef.current.has(id)) return
      const s = sessionRef.current
      if (!s?.ownerToken && !s?.detailingToken) {
        pendingRef.current = response
        return
      }
      handledRef.current.add(id)
      pendingRef.current = null
      // Иначе при следующем запуске тот же пуш открылся бы снова.
      Notifications.clearLastNotificationResponse()
      const data = response.notification.request.content.data || {}
      const audience = data.audience === 'detailing' ? 'detailing' : 'owner'
      const authToken = audience === 'detailing' ? s.detailingToken : s.ownerToken
      // Пуш другому аккаунту (вошли под другой ролью) — просто список уведомлений.
      if (!authToken) {
        router.push('/notifications')
        return
      }
      if (data.notificationId) notificationsApi.markRead(authToken, data.notificationId).catch(() => {})
      router.push(notificationHref(String(data.kind || ''), data, audience) || '/notifications')
    },
    [router, sessionRef],
  )

  // Холодный старт из пуша и пуш, нажатый до входа: открываем, когда сессия готова.
  useEffect(() => {
    if (!ready) return
    if (pendingRef.current) openResponse(pendingRef.current)
    const last = Notifications.getLastNotificationResponse()
    if (last) openResponse(last)
  }, [ready, session, openResponse])

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(openResponse)
    // Число на иконке присылает сервер (непрочитанные), вручную не прибавляем.
    return () => sub.remove()
  }, [openResponse])
  return null
}

/**
 * Android: свой SafeAreaProvider на каждый экран — отступы считаются от того места, где экран реально стоит в окне.
 * Иначе там, где экран уже начинается под строкой состояния, к нему прибавлялась её высота ещё раз (лишний отступ сверху).
 * На iOS экраны идут от края окна, обёртка не нужна.
 */
const screenLayout =
  process.env.EXPO_OS === 'android' ? ({ children }) => <SafeAreaProvider style={{ flex: 1 }}>{children}</SafeAreaProvider> : undefined

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <NotificationRouting />
        <ActionMenuHost />
        <StatusBar style="dark" />
        <Stack
          screenLayout={screenLayout}
          screenOptions={{
            // Без headerStyle.backgroundColor: на iOS 26 заливка шапки прячет большой заголовок.
            // Фон даёт contentStyle, шапка при прокрутке получает системное размытие.
            contentStyle: { backgroundColor: colors.bg },
            headerShadowVisible: false,
            headerTintColor: colors.accent,
            headerTitleStyle: { color: colors.text },
            headerLargeTitleStyle: { color: colors.text },
            headerBackButtonDisplayMode: 'minimal',
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false, animation: 'none' }} />
          <Stack.Screen name="web" options={{ headerShown: false }} />
          {/* У гаража своя шапка, как на сайте: логотип, уведомления, профиль. */}
          <Stack.Screen name="garage" options={{ headerShown: false, title: 'Гараж', animation: 'fade' }} />
          <Stack.Screen name="car/[id]" options={{ headerShown: false, title: 'Карточка авто' }} />
          <Stack.Screen name="visit/new" options={{ headerShown: false, title: 'Новая запись' }} />
          <Stack.Screen name="visit/[eventId]" options={{ headerShown: false, title: 'Визит' }} />
          <Stack.Screen name="car-form" options={{ headerShown: false, title: 'Автомобиль' }} />
          <Stack.Screen name="notifications" options={{ headerShown: false, title: 'Уведомления' }} />
          <Stack.Screen name="settings" options={{ headerShown: false, title: 'Личный кабинет' }} />
          <Stack.Screen name="service-settings" options={{ headerShown: false, title: 'Настройки компании' }} />
          <Stack.Screen name="doc/new" options={{ headerShown: false, title: 'Документ' }} />
          <Stack.Screen name="login" options={{ headerShown: false, title: 'Вход', gestureEnabled: false }} />
          <Stack.Screen name="partner-login" options={{ headerShown: false, title: 'Вход для партнёров' }} />
          <Stack.Screen name="crm/index" options={{ headerShown: false, title: 'Клиенты', gestureEnabled: false }} />
          <Stack.Screen name="crm/client" options={{ headerShown: false, title: 'Клиент' }} />
        </Stack>
      </SessionProvider>
    </SafeAreaProvider>
  )
}
