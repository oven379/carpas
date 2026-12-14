import { Image } from 'expo-image'
import { useFocusEffect, useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { useCallback, useMemo, useRef, useState } from 'react'
import { ActionSheetIOS, ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { apiErrorMessage, detailingApi, fetchUnreadNotifications, mediaUrl } from '../../src/api'
import { clientName, crmAccessibleCar, crmActionTarget, LEGACY_SERVICE_LABELS, crmRowCarsSummary, crmRowAction, matchesCrmFilter, matchesCrmQuery, sortCrmRows } from '../../src/crm'
import { TopBar } from '../../src/components/top-bar'
import { StatTrend } from '../../src/components/crm/stat-trend'
import { Button, tapFeedback } from '../../src/components/ui'
import { useToLogin } from '../../src/navigation'
import { useSession } from '../../src/session'
import {
  avatarPlaceholderColors,
  avatarPlaceholderLetter,
  dedupeOfferedStrings,
  displayRuPhone,
  fmtDate,
  fmtKm,
  fmtPlateFull,
  staleVisitDays,
} from '../../src/shared'
import { colors, radius } from '../../src/theme'

const FILTERS = [
  ['all', 'Все'],
  ['today', 'Сегодня'],
  ['stale', 'Давно не были'],
  ['nocar', 'Без авто'],
]
// Как `PAGE_SIZE` на сайте: по 15 клиентов, дальше «Показать ещё».
const PAGE = 15
const STATS = [
  ['clients', 'Клиенты'],
  ['cars', 'Авто'],
  ['visits', 'Визиты за всё время'],
  ['withVisits', 'Авто с визитами'],
]
// Старые ключи услуг в визитах — как на сайте.

/** Фото владельца или инициалы на цветном фоне — как `DefaultAvatar` сайта. */
function ClientAvatar({ row, size = 38 }) {
  const avatar = row?.car?.ownerGarageAvatar ? mediaUrl(row.car.ownerGarageAvatar) : ''
  const email = row?.client?.email || row?.car?.clientEmail || ''
  const { bg, fg } = avatarPlaceholderColors(email, clientName(row))
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: 'hidden',
        backgroundColor: avatar ? colors.accentDim : bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {avatar ? (
        <Image source={{ uri: avatar }} style={{ width: size, height: size }} contentFit="cover" />
      ) : (
        <Text style={{ fontSize: size * 0.36, fontWeight: '600', color: fg }}>{avatarPlaceholderLetter(email, clientName(row))}</Text>
      )}
    </View>
  )
}

// Строка — как `.detCrmRow` мобильной версии сайта: фон чуть темнее карточки, текст с отступом под аватар.
const ROW_BG = '#fdfbf6'
// Ширина под кнопку «Новый визит» / «Запросить доступ к авто» справа внизу.
const ACTION_WIDTH = 132
const strong = { fontSize: 15, color: colors.text }
const small = { fontSize: 14, fontWeight: '600', lineHeight: 18, color: '#3f3934' }

function ClientRow({ row, onOpen, onAction }) {
  const c = row.car || {}
  const cl = row.client || {}
  const phone = displayRuPhone(cl.phone).display || cl.email || 'Контакт не указан'
  const note = String(cl.note || '').trim()
  const lastService = dedupeOfferedStrings(row.lastVisit?.services || []).at(-1)
  const carLine = row.isFormerCar ? 'Без авто' : [c.year ? `${c.year} г` : '', fmtPlateFull(c.plate, c.plateRegion)].filter(Boolean).join(' · ') || c.vin || '—'
  const visitDate = fmtDate(row.lastVisit?.at)
  const action = crmRowAction(row)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Профиль клиента: ${clientName(row)}, ${crmRowCarsSummary(row)}`}
      onPress={() => {
        tapFeedback()
        onOpen(row)
      }}
      style={({ pressed }) => ({
        padding: 12,
        borderRadius: radius.md,
        borderCurve: 'continuous',
        backgroundColor: pressed ? colors.elevated : ROW_BG,
      })}
    >
      <View style={{ gap: 9 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <ClientAvatar row={row} />
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text numberOfLines={1} style={[strong, { flexShrink: 1 }]}>
                {clientName(row)}
              </Text>
              {note ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Примечание по клиенту" hitSlop={8} onPress={() => Alert.alert('Примечание', note)}>
                  <SymbolView name="info.circle" size={16} tintColor={colors.accent} />
                </Pressable>
              ) : null}
            </View>
            <Text style={small}>{phone}</Text>
          </View>
        </View>
        <View style={{ paddingLeft: 48, gap: 4 }}>
          <Text numberOfLines={1} style={strong}>
            {crmRowCarsSummary(row)}
          </Text>
          <Text style={small}>{carLine}</Text>
        </View>
        {/* Справа внизу кнопка действия: нижним строкам оставляем под неё место. */}
        <View style={{ paddingLeft: 48, paddingRight: ACTION_WIDTH, gap: 4 }}>
          {row.lastVisit ? (
            <>
              {lastService ? <Text style={small}>{LEGACY_SERVICE_LABELS[lastService] || lastService}</Text> : null}
              <Text numberOfLines={2} style={{ fontSize: 14, color: colors.textSecondary }}>
                {row.lastVisit.title || 'Визит'}
              </Text>
              <Text style={small}>{row.lastVisit.mileageKm ? fmtKm(row.lastVisit.mileageKm) : 'Пробег не указан'}</Text>
            </>
          ) : (
            <>
              <Text style={strong}>Нет визитов</Text>
              <Text style={small}>{`${row.stats?.visitsCount || 0} визитов`}</Text>
            </>
          )}
        </View>
        <Text style={{ paddingLeft: 48, paddingRight: ACTION_WIDTH, fontSize: 14, fontWeight: '500', color: colors.text }}>{visitDate || '—'}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${action.label}: ${clientName(row)}`}
        onPress={() => {
          tapFeedback()
          onAction(action)
        }}
        style={({ pressed }) => ({
          position: 'absolute',
          right: 12,
          bottom: 12,
          minHeight: 44,
          paddingHorizontal: 16,
          justifyContent: 'center',
          borderRadius: radius.button,
          borderCurve: 'continuous',
          backgroundColor: pressed ? colors.borderDefault : colors.elevated,
        })}
      >
        <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>{action.label}</Text>
      </Pressable>
    </Pressable>
  )
}

/** CRM сервиса: клиенты и их авто (`/detailing/clients` сайта). */
export default function CrmScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const toLogin = useToLogin()
  const { sessionRef } = useSession()
  const token = sessionRef.current?.detailingToken || ''
  const [state, setState] = useState({ status: 'loading', items: [], stats: {}, detailing: null, error: '' })
  const [unread, setUnread] = useState(0)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [shown, setShown] = useState(PAGE)
  const [refreshing, setRefreshing] = useState(false)
  const requestId = useRef(0)

  const openWeb = useCallback((path) => router.push({ pathname: '/web', params: { path } }), [router])

  const load = useCallback(async () => {
    if (!token) return toLogin()
    const id = ++requestId.current
    fetchUnreadNotifications(token)
      .then((n) => id === requestId.current && setUnread(n))
      .catch(() => {})
    try {
      const [res, me] = await Promise.all([detailingApi.crmClients(token), detailingApi.me(token).catch(() => null)])
      if (id !== requestId.current) return
      setState({
        status: 'ready',
        items: Array.isArray(res?.items) ? res.items : [],
        stats: res?.stats && typeof res.stats === 'object' ? res.stats : {},
        detailing: me?.detailing || me || null,
        error: '',
      })
    } catch (e) {
      if (id !== requestId.current) return
      if (e?.status === 401) return toLogin()
      setState((p) => (p.status === 'ready' ? p : { ...p, status: 'error', error: apiErrorMessage(e, 'Не удалось загрузить клиентов.') }))
    }
  }, [token, toLogin])

  // Обновляем при возврате: после визита, нового авто или правки клиента.
  useFocusEffect(
    useCallback(() => {
      load()
    }, [load]),
  )

  const staleDays = staleVisitDays(state.detailing?.businessType)
  const rows = useMemo(
    () => state.items.filter((r) => matchesCrmFilter(r, filter, staleDays)).filter((r) => matchesCrmQuery(r, query)).sort(sortCrmRows),
    [state.items, filter, query, staleDays],
  )
  const visibleRows = rows.slice(0, shown)
  const stats = {
    ...state.stats,
    visits: state.stats.visits ?? state.items.reduce((sum, r) => sum + Number(r.stats?.visitsCount || 0), 0),
  }

  const openRow = (row) => {
    const car = crmAccessibleCar(row)
    if (car) router.push({ pathname: '/car/[id]', params: { id: String(car.id) } })
    else router.push({ pathname: '/crm/client', params: { id: row.id } })
  }

  const openMenu = () => {
    const name = String(state.detailing?.name || '').trim() || 'Сервис'
    const items = [
      ['Профиль сервиса', () => openWeb('/detailing/landing')],
      ['Заявки на привязку авто', () => router.push('/requests')],
      ['Выйти', () => Alert.alert('Выйти из аккаунта?', undefined, [{ text: 'Отмена', style: 'cancel' }, { text: 'Выйти', style: 'destructive', onPress: toLogin }])],
    ]
    ActionSheetIOS.showActionSheetWithOptions(
      { title: name, options: [...items.map((i) => i[0]), 'Отмена'], destructiveButtonIndex: items.length - 1, cancelButtonIndex: items.length },
      (index) => items[index]?.[1](),
    )
  }

  const chooseFilter = () => {
    ActionSheetIOS.showActionSheetWithOptions(
      { title: 'Фильтр клиентов', options: [...FILTERS.map((f) => f[1]), 'Отмена'], cancelButtonIndex: FILTERS.length },
      (index) => {
        if (FILTERS[index]) {
          setFilter(FILTERS[index][0])
          setShown(PAGE)
        }
      },
    )
  }

  const header = (
    <View style={{ gap: 14, paddingBottom: 10 }}>
      <Text accessibilityRole="header" style={{ fontSize: 28, color: colors.text, letterSpacing: -0.3 }}>
        Клиенты и автомобили
      </Text>
      <Button title="+ Добавить авто" onPress={() => router.push('/car-form')} />

      {state.detailing?.profileCompleted === false ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => openWeb('/detailing/landing')}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            padding: 14,
            borderRadius: radius.md,
            borderCurve: 'continuous',
            borderWidth: 1,
            borderColor: colors.warningBorder,
            backgroundColor: colors.warningSoft,
          }}
        >
          <SymbolView name="exclamationmark.circle" size={16} tintColor={colors.warning} />
          <Text style={{ flex: 1, fontSize: 15, color: colors.warning }}>Заполните профиль сервиса — его увидят клиенты</Text>
          <SymbolView name="chevron.right" size={13} tintColor={colors.warning} />
        </Pressable>
      ) : null}

      <View accessibilityLabel="Статистика" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        {STATS.map(([key, label]) => {
          const value = Number(stats[key]) || 0
          return (
            <View
              key={key}
              style={{
                flexBasis: '47%',
                flexGrow: 1,
                overflow: 'hidden',
                gap: 4,
                paddingHorizontal: 16,
                paddingTop: 20,
                paddingBottom: value > 0 ? 66 : 20,
                borderRadius: radius.lg,
                borderCurve: 'continuous',
                backgroundColor: colors.surface,
              }}
            >
              <Text style={{ fontSize: 24, color: colors.text, letterSpacing: -0.4, fontVariant: ['tabular-nums'] }}>{value}</Text>
              <Text style={{ fontSize: 13, lineHeight: 17, color: colors.textSecondary }}>{label}</Text>
              {value > 0 ? (
                <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 56 }}>
                  <StatTrend values={stats.trends?.[key]} value={value} />
                </View>
              ) : null}
            </View>
          )
        })}
      </View>
    </View>
  )

  const listTop = (
    <View style={{ gap: 10, paddingBottom: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: 22, color: colors.text }}>
          Клиенты
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Фильтр клиентов: ${FILTERS.find((f) => f[0] === filter)?.[1]}`}
          onPress={chooseFilter}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            minHeight: 46,
            paddingHorizontal: 16,
            borderRadius: radius.md,
            borderCurve: 'continuous',
            backgroundColor: pressed ? colors.elevated : colors.field,
          })}
        >
          <Text style={{ fontSize: 16, color: colors.text }}>{FILTERS.find((f) => f[0] === filter)?.[1]}</Text>
          <SymbolView name="chevron.down" size={13} weight="semibold" tintColor={colors.textSecondary} />
        </Pressable>
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingHorizontal: 14,
          minHeight: 46,
          borderRadius: radius.md,
          borderCurve: 'continuous',
          backgroundColor: colors.field,
        }}
      >
        <SymbolView name="magnifyingglass" size={17} tintColor={colors.textSecondary} />
        <TextInput
          value={query}
          onChangeText={(t) => {
            setQuery(t)
            setShown(PAGE)
          }}
          placeholder="Поиск по имени, телефону, VIN или госномеру"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType="search"
          accessibilityLabel="Поиск клиентов и автомобилей"
          style={{ flex: 1, fontSize: 16, color: colors.text, paddingVertical: 10 }}
        />
      </View>
    </View>
  )

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 8 }}>
      <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
        <TopBar
          owner={{ garageAvatar: state.detailing?.logo || '', name: state.detailing?.name || 'Сервис' }}
          unread={unread}
          onNotifications={() => router.push('/notifications')}
          onProfile={openMenu}
          profileIcon="gearshape"
        />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 12, paddingBottom: insets.bottom + 24 }}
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
        {header}
        {/* Список в одной карточке, как на сайте; список ограничен клиентами одного сервиса — без виртуализации. */}
        <View style={{ padding: 16, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.surface }}>
          {listTop}
          {state.status === 'loading' ? <ActivityIndicator color={colors.accent} style={{ marginVertical: 24 }} /> : null}
          {state.status === 'error' ? (
            <View style={{ gap: 12, alignItems: 'flex-start' }}>
              <Text selectable style={{ fontSize: 16, color: colors.danger }}>{state.error}</Text>
              <Button title="Повторить" variant="ghost" onPress={load} />
            </View>
          ) : null}
          {state.status === 'ready' ? (
            <View style={{ gap: 10 }}>
              {visibleRows.map((row) => (
                <ClientRow key={row.id} row={row} onOpen={openRow} onAction={(a) => router.push(crmActionTarget(a))} />
              ))}
              {!rows.length ? (
                <Text style={{ paddingVertical: 12, fontSize: 15, color: colors.textMuted }}>
                  {state.items.length ? 'Клиентов по этому поиску нет.' : 'Клиентов пока нет. Добавьте первое авто.'}
                </Text>
              ) : null}
              {rows.length > visibleRows.length ? (
                <Button title={`Показать ещё (${rows.length - visibleRows.length})`} variant="ghost" onPress={() => setShown((n) => n + PAGE)} />
              ) : null}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  )
}
