import * as Notifications from 'expo-notifications'
import { useFocusEffect, useRouter } from 'expo-router'
import { SymbolView } from '../src/components/symbol'
import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { apiErrorMessage, notificationsApi } from '../src/api'
import { Button, Card, IconButton, tapFeedback } from '../src/components/ui'
import { useGoBack, useToLogin } from '../src/navigation'
import { notificationHref } from '../src/notification-routes'
import { useSession } from '../src/session'
import { displayRuPhone, fmtDateTime, maintenanceStatus } from '../src/shared'
import { colors, radius } from '../src/theme'

const ts = (v) => {
  const n = v ? new Date(v).getTime() : NaN
  return Number.isFinite(n) ? n : 0
}

function isToday(v) {
  const d = v ? new Date(v) : null
  if (!d || !Number.isFinite(d.getTime())) return false
  const now = new Date()
  return d.toDateString() === now.toDateString()
}

/** Важность — как `notificationImportance` на сайте. */
function isImportant(n) {
  if (n.kind === 'car_ready' || n.kind === 'owner_booking_request') return true
  if (n.kind === 'service_reminder') {
    const legacy = n.body?.match(/осталось\s+(\d+(?:[.,]\d+)?)\s*%/iu)?.[1]
    const raw = n.data?.remainingPercent ?? legacy
    const percent = raw == null || raw === '' ? null : Number(String(raw).replace(',', '.'))
    return Number.isFinite(percent) && maintenanceStatus(percent) === 'red'
  }
  return false
}

/** Телефон клиента в заявке или задаче CRM — для кнопки «Позвонить», как на сайте. */
function callPhone(n) {
  if (n.kind !== 'crm_next_contact' && n.kind !== 'owner_booking_request') return ''
  return displayRuPhone(String(n.data?.ownerPhone || '')).telHref
}

const TABS = [
  { key: 'new', label: 'Новые' },
  { key: 'read', label: 'Прочитанные' },
  { key: 'archive', label: 'Архив' },
]

const EMPTY = {
  new: ['Новых нет', 'Здесь появятся новые уведомления и заявки.'],
  read: ['Сегодня пока пусто', 'Здесь будут уведомления, которые вы открыли сегодня.'],
  archive: ['Архив пуст', 'Здесь будет история уведомлений — от последних к более ранним.'],
}

/** Уведомления владельца или сервиса (`/notifications` сайта). */
export default function NotificationsScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { sessionRef } = useSession()
  const role = sessionRef.current?.ownerToken ? 'owner' : 'detailing'
  const token = (role === 'owner' ? sessionRef.current?.ownerToken : sessionRef.current?.detailingToken) || ''
  const goBack = useGoBack(role === 'owner' ? '/garage' : '/crm')
  const toLogin = useToLogin()
  // Куда ведёт уведомление — та же логика, что у нажатия на пуш.
  const targetOf = (n) => notificationHref(n.kind, n.data, role)
  const [state, setState] = useState({ status: 'loading', items: [], unread: 0, error: '' })
  const [tab, setTab] = useState('new')
  const [refreshing, setRefreshing] = useState(false)

  const syncBadge = (count) => Notifications.setBadgeCountAsync(Math.max(0, count)).catch(() => {})

  const load = useCallback(async () => {
    try {
      const res = await notificationsApi.list(token)
      const items = Array.isArray(res?.items) ? res.items : []
      const unread = Number(res?.unread_count || 0)
      setState({ status: 'ready', items, unread, error: '' })
      syncBadge(unread)
    } catch (e) {
      if (e?.status === 401) return toLogin()
      setState((p) => (p.status === 'ready' ? p : { ...p, status: 'error', error: apiErrorMessage(e, 'Не удалось загрузить уведомления.') }))
    }
  }, [token, toLogin])

  useFocusEffect(
    useCallback(() => {
      load()
      // Открыли список — системные уведомления в шторке уже не нужны (на Android сами они не пропадают).
      Notifications.dismissAllNotificationsAsync().catch(() => {})
    }, [load]),
  )

  const lists = useMemo(() => {
    const sorted = [...state.items].sort((a, b) => ts(b.createdAt) - ts(a.createdAt))
    return {
      new: sorted.filter((n) => !n.readAt),
      read: sorted.filter((n) => n.readAt && isToday(n.readAt)),
      archive: sorted,
    }
  }, [state.items])

  const markReadLocal = (id) =>
    setState((p) => {
      const was = p.items.some((x) => String(x.id) === String(id) && !x.readAt)
      const unread = was ? Math.max(0, p.unread - 1) : p.unread
      syncBadge(unread)
      return {
        ...p,
        unread,
        items: p.items.map((x) => (String(x.id) === String(id) ? { ...x, readAt: x.readAt || new Date().toISOString() } : x)),
      }
    })

  const open = (n) => {
    tapFeedback()
    if (!n.readAt) {
      markReadLocal(n.id)
      notificationsApi.markRead(token, n.id).catch(() => {})
    }
    const target = targetOf(n)
    if (target) router.push(target)
  }

  const markAll = async () => {
    try {
      await notificationsApi.markAllRead(token)
      syncBadge(0)
      const now = new Date().toISOString()
      setState((p) => ({ ...p, unread: 0, items: p.items.map((x) => ({ ...x, readAt: x.readAt || now })) }))
    } catch (e) {
      setState((p) => ({ ...p, error: apiErrorMessage(e, 'Не удалось отметить уведомления прочитанными.') }))
    }
  }

  const visible = lists[tab]

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 12, paddingBottom: insets.bottom + 32, gap: 16 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.accent}
            onRefresh={async () => {
              setRefreshing(true)
              await load()
              setRefreshing(false)
            }}
          />
        }
      >
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconButton icon="chevron.left" background={colors.surface} accessibilityLabel="Назад" onPress={goBack} />
            <Text accessibilityRole="header" style={{ flex: 1, fontSize: 30, color: colors.text }}>
              Уведомления
            </Text>
            {state.unread ? (
              <IconButton icon="checkmark.circle" accessibilityLabel="Отметить все уведомления прочитанными" onPress={markAll} />
            ) : null}
          </View>
        </View>

        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {TABS.map((t) => {
            const selected = t.key === tab
            return (
              <Pressable
                key={t.key}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => {
                  tapFeedback()
                  setTab(t.key)
                }}
                style={({ pressed }) => ({
                  minHeight: 40,
                  paddingHorizontal: 14,
                  borderRadius: radius.button,
                  borderCurve: 'continuous',
                  justifyContent: 'center',
                  backgroundColor: selected ? colors.borderSubtle : pressed ? colors.elevated : 'transparent',
                })}
              >
                <Text style={{ fontSize: 15, fontWeight: selected ? '700' : '500', color: selected ? colors.text : colors.textSecondary }}>
                  {t.label} <Text style={{ color: colors.textMuted, fontVariant: ['tabular-nums'] }}>{lists[t.key].length}</Text>
                </Text>
              </Pressable>
            )
          })}
        </View>

        {state.status === 'loading' ? (
          <View style={{ paddingVertical: 48, alignItems: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : null}
        {state.error ? (
          <Card style={{ padding: 20, gap: 12, alignItems: 'flex-start' }}>
            <Text selectable style={{ fontSize: 16, color: colors.danger }}>{state.error}</Text>
            <Button title="Повторить" variant="ghost" onPress={load} />
          </Card>
        ) : null}

        {state.status === 'ready' && !visible.length ? (
          <Card style={{ padding: 20, gap: 6 }}>
            <Text style={{ fontSize: 18, fontWeight: '600', color: colors.text }}>{EMPTY[tab][0]}</Text>
            <Text style={{ fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>{EMPTY[tab][1]}</Text>
          </Card>
        ) : null}

        {visible.map((n) => {
          const important = isImportant(n)
          const hasTarget = Boolean(targetOf(n))
          const carName = String(n.data?.carName || '').trim()
          return (
            <Pressable
              key={n.id}
              accessibilityRole="button"
              accessibilityLabel={`${n.title || 'Уведомление'}. ${n.body || ''}`}
              onPress={() => open(n)}
              style={({ pressed }) => ({
                padding: 16,
                gap: 8,
                borderRadius: radius.lg,
                borderCurve: 'continuous',
                backgroundColor: pressed ? colors.elevated : colors.surface,
                borderLeftWidth: important ? 3 : 0,
                borderLeftColor: colors.statusRed,
              })}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {!n.readAt ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent }} /> : null}
                <Text style={{ fontSize: 12, fontWeight: '700', color: important ? colors.danger : colors.textMuted, textTransform: 'uppercase' }}>
                  {important ? 'Важное' : 'Среднее'}
                </Text>
                <Text style={{ flex: 1, textAlign: 'right', fontSize: 13, color: colors.textMuted }}>{fmtDateTime(n.createdAt)}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ flex: 1, fontSize: 17, fontWeight: n.readAt ? '500' : '700', color: colors.text }}>
                  {n.title || 'Уведомление'}
                </Text>
                {hasTarget ? <SymbolView name="chevron.right" size={13} tintColor={colors.textMuted} /> : null}
              </View>
              {n.body ? <Text style={{ fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>{n.body}</Text> : null}
              {carName ? <Text style={{ fontSize: 13, color: colors.textMuted }}>Авто: {carName}</Text> : null}
              {callPhone(n) ? (
                <Text accessibilityRole="link" onPress={() => Linking.openURL(callPhone(n))} style={{ fontSize: 15, fontWeight: '600', color: colors.accent }}>
                  Позвонить
                </Text>
              ) : null}
            </Pressable>
          )
        })}
      </ScrollView>
    </View>
  )
}
