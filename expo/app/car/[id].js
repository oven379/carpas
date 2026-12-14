import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { apiErrorMessage, carApiFor, detailingApi, ownerCarApi, serviceCarApi } from '../../src/api'
import { CarDocuments } from '../../src/components/car/car-documents'
import { CarHistory } from '../../src/components/car/car-history'
import { CarMaintenance } from '../../src/components/car/car-maintenance'
import { CarCover, CarSpecs } from '../../src/components/car/car-overview'
import { VehiclePager } from '../../src/components/car/vehicle-pager'
import { QrSheet, ShareSheet } from '../../src/components/car/car-share'
import { CarWishlist } from '../../src/components/car/car-wishlist'
import { ServiceClientCard } from '../../src/components/crm/service-client-card'
import { useToast } from '../../src/components/toast'
import { Button, Card, IconButton, tapFeedback } from '../../src/components/ui'
import { useGoBack, useToLogin } from '../../src/navigation'
import { useSession } from '../../src/session'
import { carDocHasImageThumbnail, isSameCalendarDayAsVisit, resolveEffectiveMileageKm } from '../../src/shared'
import { colors, radius } from '../../src/theme'

const TABS = [
  { key: 'history', label: 'История' },
  { key: 'docs', label: 'Документы' },
  { key: 'wishlist', label: 'Вишлист' },
]
// У сервиса нет вишлиста владельца — как на сайте.
const SERVICE_TABS = TABS.filter((t) => t.key !== 'wishlist')
const FROM_CRM = '?from=%2Fdetailing%2Fclients'

const CLIENT_QR = {
  title: 'QR-код для клиента',
  hint: 'Клиент сканирует код камерой телефона, регистрируется в КарПас — и авто сразу в его гараже. Код действует 30 дней и срабатывает один раз.',
  label: 'QR-код для клиента',
}

function Tabs({ tabs, value, onChange }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 6 }}>
      {tabs.map((tab) => {
        const selected = tab.key === value
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              tapFeedback()
              onChange(tab.key)
            }}
            style={({ pressed }) => ({
              minHeight: 44,
              paddingHorizontal: 14,
              borderRadius: radius.button,
              borderCurve: 'continuous',
              justifyContent: 'center',
              backgroundColor: selected ? colors.borderSubtle : pressed ? colors.elevated : 'transparent',
            })}
          >
            <Text style={{ fontSize: 15, fontWeight: selected ? '700' : '500', color: selected ? colors.text : colors.textSecondary }}>
              {tab.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** Карточка авто: у владельца — его гараж, у сервиса — «Профиль клиента» с блоком клиента сверху, как на сайте. */
export default function CarScreen() {
  const { id } = useLocalSearchParams()
  // Авто клиента листаются на месте, без нового экрана: текущее держим в состоянии.
  const [carId, setCarId] = useState(String(id))
  const router = useRouter()
  const { sessionRef } = useSession()
  const { role, api, token } = carApiFor(sessionRef.current)
  const service = role === 'detailing'
  const goBack = useGoBack(service ? '/crm' : '/garage')
  const toLogin = useToLogin()
  const insets = useSafeAreaInsets()
  const [state, setState] = useState({ status: 'loading', car: null, events: [], docs: [], error: '' })
  // Только у сервиса: строка CRM этого авто (клиент, заметка, другие авто) и заявки владельцев.
  const [crm, setCrm] = useState({ rows: null, claims: [] })
  // Краткие карточки других авто клиента — для фото и характеристик при листании.
  const [briefs, setBriefs] = useState({})
  const [tab, setTab] = useState('history')
  const [sheet, setSheet] = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const [maintenanceKey, setMaintenanceKey] = useState(0)
  const requestId = useRef(0)
  const [toast, toastNode] = useToast()


  const load = useCallback(async () => {
    if (!token) {
      toLogin()
      return
    }
    const request = ++requestId.current
    try {
      const [car, events, docs] = await Promise.all([api.get(token, carId), api.events(token, carId), api.docs(token, carId)])
      if (request !== requestId.current) return
      setState({ status: 'ready', car, events, docs, error: '' })
      if (service) {
        // Блок клиента и переключатель авто необязательны: карточка открыта и без них.
        Promise.all([detailingApi.crmClients(token).catch(() => null), serviceCarApi.claimsInbox(token).catch(() => [])]).then(
          ([res, claims]) => {
            if (request !== requestId.current) return
            setCrm((prev) => ({ rows: Array.isArray(res?.items) ? res.items : prev.rows, claims }))
          },
        )
      }
    } catch (e) {
      if (request !== requestId.current) return
      if (e?.status === 401) {
        toLogin()
        return
      }
      setState((prev) =>
        prev.status === 'ready'
          ? prev
          : { ...prev, status: 'error', error: e?.status === 404 ? 'Автомобиль не найден.' : apiErrorMessage(e, 'Не удалось загрузить карточку.') },
      )
    }
  }, [token, carId, api, service, toLogin])

  // Возврат с сайта (новый визит, редактирование, документ) — обновляем всё, включая ТО.
  useFocusEffect(
    useCallback(() => {
      load()
      setMaintenanceKey((k) => k + 1)
    }, [load]),
  )

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    setMaintenanceKey((k) => k + 1)
    await load()
    setRefreshing(false)
  }, [load])

  const { car, events } = state
  // Документы авто — без привязки к визиту; фото визитов показываем в строках истории.
  const docs = useMemo(() => state.docs.filter((d) => !d.eventId), [state.docs])
  const photosByEvent = useMemo(() => {
    const map = new Map()
    for (const d of state.docs) {
      if (!d.eventId || !carDocHasImageThumbnail(d)) continue
      const key = String(d.eventId)
      map.set(key, [...(map.get(key) || []), d])
    }
    return map
  }, [state.docs])
  const finalized = useMemo(() => events.filter((e) => e && e.id != null), [events])
  const mileageKm = useMemo(() => (car ? resolveEffectiveMileageKm(car, events) : 0), [car, events])
  const title = car ? [car.make, car.model].filter(Boolean).join(' ') : ''
  const tabs = service ? SERVICE_TABS : TABS
  const crmRow = useMemo(
    () => crm.rows?.find((row) => row.cars?.some((c) => c.accessible && String(c.id) === carId)) || null,
    [crm.rows, carId],
  )
  const clientCars = useMemo(() => crmRow?.cars?.filter((c) => c.accessible) || [], [crmRow])
  const carIndex = clientCars.findIndex((c) => String(c.id) === carId)
  const pendingClaim =
    service && !String(car?.ownerEmail || '').trim() && crm.claims.some((c) => String(c.carId) === carId && c.status === 'pending')

  const openWeb = (path) => router.push({ pathname: '/web', params: { path } })
  const newVisit = (forId = carId) => router.push({ pathname: '/visit/new', params: { carId: forId } })
  const pagerItems = service && carIndex >= 0 ? clientCars : []

  // Фото и характеристики соседних авто подгружаем заранее, чтобы при свайпе не было пустых страниц.
  useEffect(() => {
    if (pagerItems.length < 2) return
    for (const c of pagerItems) {
      const key = String(c.id)
      if (briefs[key] !== undefined) continue
      setBriefs((prev) => ({ ...prev, [key]: null }))
      serviceCarApi
        .get(token, key)
        .then((full) => setBriefs((prev) => ({ ...prev, [key]: full })))
        .catch(() => {})
    }
  }, [pagerItems, briefs, token])

  const renderVehicle = (c, { arrows }) => {
    const isCurrent = String(c.id) === String(car.id)
    const name = [c.make, c.model].filter(Boolean).join(' ')
    return (
      <View style={{ gap: 16 }}>
        {service ? (
          <View style={{ gap: 12, marginTop: 8 }}>
            <Text accessibilityRole="header" style={{ fontSize: 32, lineHeight: 38, color: colors.text }}>
              {name}
            </Text>
            <Button title="Новый визит" onPress={() => newVisit(String(c.id))} />
          </View>
        ) : null}
        <View>
          <CarCover hero={c.hero} />
          {arrows}
        </View>
        <CarSpecs
          car={c}
          mileageKm={isCurrent ? mileageKm : resolveEffectiveMileageKm(c, [])}
          onEdit={() =>
            router.push({ pathname: '/car-form', params: { id: String(c.id) } })
          }
          onCopied={toast}
        />
      </View>
    )
  }

  const switchCar = (index) => {
    const next = clientCars[index]
    if (!next || String(next.id) === carId) return
    setCarId(String(next.id))
    router.setParams({ id: String(next.id) })
  }
  const deleteClient = () =>
    Alert.alert(
      'Вы действительно хотите удалить этого клиента?',
      'Восстановить карточку клиента будет невозможно. Авто, по которым у вас не было визитов, тоже пропадут из списка. Аккаунт владельца и история визитов сохранятся.',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: async () => {
            try {
              await detailingApi.deleteClient(token, crmRow.clientId)
              router.dismissTo('/crm')
            } catch (e) {
              Alert.alert('Не удалось удалить клиента', apiErrorMessage(e, 'Попробуйте ещё раз.'))
            }
          },
        },
      ],
    )

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 12, paddingBottom: insets.bottom + 32, gap: 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ gap: 12 }}>
          {/* «Назад» и название в одной строке, действия ниже — как мобильная шапка сайта. */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <IconButton
              icon="chevron.left"
              background={colors.surface}
              accessibilityLabel={service ? 'К клиентам' : 'В гараж'}
              onPress={() => goBack()}
            />
            {service || title ? (
              <Text accessibilityRole="header" style={{ flex: 1, fontSize: 30, lineHeight: 36, color: colors.text }} numberOfLines={2}>
                {service ? 'Профиль клиента' : title}
              </Text>
            ) : null}
          </View>
          {car && !service ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="Запись в бортжурнал" style={{ flex: 1 }} onPress={() => newVisit()} />
              <IconButton icon="qrcode" accessibilityLabel="QR-код для сервиса" onPress={() => setSheet('qr')} />
              <IconButton icon="square.and.arrow.up" accessibilityLabel="Поделиться историей автомобиля" onPress={() => setSheet('share')} />
            </View>
          ) : null}
        </View>

        {state.status === 'loading' ? (
          <View style={{ paddingVertical: 64, alignItems: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : null}

        {state.status === 'error' ? (
          <Card style={{ padding: 20, gap: 12, alignItems: 'flex-start' }}>
            <Text selectable style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>
              {state.error}
            </Text>
            <Button
              title="Повторить"
              variant="ghost"
              onPress={() => {
                setState((prev) => ({ ...prev, status: 'loading' }))
                load()
              }}
            />
          </Card>
        ) : null}

        {car && service ? (
          <>
            <ServiceClientCard
              car={car}
              row={crmRow}
              token={token}
              pendingClaim={pendingClaim}
              onQr={() => setSheet('client-qr')}
              onRequests={() => router.push('/requests')}
              onDelete={deleteClient}
              onNoteSaved={(note) =>
                setCrm((prev) => ({
                  ...prev,
                  rows: prev.rows.map((row) => (row.id === crmRow?.id ? { ...row, client: { ...row.client, ...note } } : row)),
                }))
              }
            />
          </>
        ) : null}

        {car ? (
          <>
            {pagerItems.length > 1 ? (
              <VehiclePager
                items={pagerItems}
                index={Math.max(0, carIndex)}
                onChange={switchCar}
                renderPage={(item, { arrows }) => renderVehicle(String(item.id) === String(car.id) ? car : briefs[item.id] || item, { arrows })}
              />
            ) : (
              renderVehicle(car, {})
            )}
            <CarMaintenance
              api={api}
              token={token}
              carId={carId}
              mileageKm={mileageKm}
              refreshKey={maintenanceKey}
              onSaved={load}
            />
            <Tabs tabs={tabs} value={tab} onChange={setTab} />
            {tab === 'history' ? (
              <CarHistory
                events={finalized}
                car={car}
                photosByEvent={photosByEvent}
                onOpenVisit={(event) =>
                  service
                    ? // Свой визит, внесённый сегодня, сервис правит в приложении; остальное пока смотрит на сайте.
                      event.source === 'service' && isSameCalendarDayAsVisit(event.createdAt || event.at)
                      ? router.push({ pathname: '/visit/new', params: { carId, eventId: String(event.id) } })
                      : openWeb(`/car/${encodeURIComponent(carId)}/history${FROM_CRM}&visit=${encodeURIComponent(event.id)}`)
                    : router.push({ pathname: '/visit/[eventId]', params: { eventId: String(event.id), carId } })
                }
              />
            ) : null}
            {tab === 'docs' ? (
              <CarDocuments
                docs={docs}
                onAdd={service ? undefined : () => router.push({ pathname: '/doc/new', params: { carId } })}
                onDelete={service ? undefined : async (doc) => {
                  try {
                    await ownerCarApi.deleteDoc(token, doc.id)
                    toast('Документ удалён')
                    load()
                  } catch (e) {
                    toast(apiErrorMessage(e, 'Не удалось удалить документ.'))
                  }
                }}
              />
            ) : null}
            {tab === 'wishlist' && !service ? <CarWishlist token={token} carId={carId} /> : null}
          </>
        ) : null}
      </ScrollView>
      {/* Фон под строкой состояния: прокручиваемое содержимое не заезжает под часы. */}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.bg }}
      />

      {car && service ? (
        <QrSheet
          visible={sheet === 'client-qr'}
          token={token}
          carId={carId}
          create={detailingApi.createClientQr}
          copy={CLIENT_QR}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {car && !service ? (
        <>
          <ShareSheet visible={sheet === 'share'} token={token} carId={carId} onClose={() => setSheet(null)} onToast={toast} />
          <QrSheet visible={sheet === 'qr'} token={token} carId={carId} onClose={() => setSheet(null)} />
        </>
      ) : null}
      {toastNode}
    </View>
  )
}
