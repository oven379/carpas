import * as Notifications from 'expo-notifications'
import { useFocusEffect, useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { useCallback, useRef, useState } from 'react'
import { ActionSheetIOS, ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { fetchOwnerCars, fetchOwnerClaims, fetchOwnerMe, fetchUnreadNotifications } from '../src/api'
import { CarCard } from '../src/components/car-card'
import { TopBar } from '../src/components/top-bar'
import { Button, Card, tapFeedback } from '../src/components/ui'
import { resetToLogin } from '../src/navigation'
import { useSession } from '../src/session'
import { colors, radius } from '../src/theme'

const FROM_GARAGE = encodeURIComponent('/garage')

/** Нативный гараж владельца. Карточка авто, визиты и настройки пока открываются на сайте. */
export default function GarageScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { session, sessionRef, clearSession } = useSession()
  const [state, setState] = useState({ status: 'loading', owner: null, cars: [], pendingClaims: 0 })
  const [unread, setUnread] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const requestId = useRef(0)

  const toLogin = useCallback(() => resetToLogin(router), [router])

  const load = useCallback(async () => {
    const token = sessionRef.current?.ownerToken
    if (!token) {
      toLogin()
      return
    }
    const id = ++requestId.current
    fetchUnreadNotifications(token)
      .then((count) => {
        if (id !== requestId.current) return
        setUnread(count)
        Notifications.setBadgeCountAsync(count).catch(() => {})
      })
      .catch(() => {})
    try {
      const [owner, cars, claims] = await Promise.all([
        fetchOwnerMe(token),
        fetchOwnerCars(token),
        fetchOwnerClaims(token).catch(() => []),
      ])
      if (id !== requestId.current) return
      setState({
        status: 'ready',
        owner,
        cars,
        // Как на странице заявок: владелец видит только заявки сервисов к нему.
        pendingClaims: claims.filter((c) => c?.status === 'pending' && c?.direction === 'detailing_to_owner').length,
      })
    } catch (e) {
      if (id !== requestId.current) return
      if (e?.status === 401) {
        clearSession()
        toLogin()
        return
      }
      // Уже показанные данные не прячем: ошибку видно только при первой загрузке.
      setState((prev) => (prev.status === 'ready' ? prev : { ...prev, status: 'error' }))
    }
  }, [clearSession, sessionRef, toLogin])

  // Обновляем при каждом возврате на экран: после добавления авто, визита или чтения уведомлений.
  useFocusEffect(
    useCallback(() => {
      load()
    }, [load]),
  )

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }, [load])

  const logout = useCallback(() => {
    clearSession()
    toLogin()
  }, [clearSession, toLogin])

  const owner = state.owner || session?.owner || null
  const ownerTitle = String(owner?.name || '').trim() || String(owner?.email || '').trim() || 'Личный гараж'

  const openProfileMenu = useCallback(() => {
    if (process.env.EXPO_OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { title: ownerTitle, options: ['Профиль', 'Выйти', 'Отмена'], destructiveButtonIndex: 1, cancelButtonIndex: 2 },
        (index) => {
          if (index === 0) router.push('/settings')
          if (index === 1) logout()
        },
      )
      return
    }
    Alert.alert(ownerTitle, undefined, [
      { text: 'Профиль', onPress: () => router.push('/settings') },
      { text: 'Выйти', style: 'destructive', onPress: logout },
      { text: 'Отмена', style: 'cancel' },
    ])
  }, [logout, router, ownerTitle])

  const addCar = () => router.push('/car-form')

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 8 }}>
      <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
        <TopBar
          owner={owner}
          unread={unread}
          onNotifications={() => router.push('/notifications')}
          onProfile={openProfileMenu}
        />
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 12, paddingBottom: insets.bottom + 24, gap: 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Text accessibilityRole="header" style={{ fontSize: 34, fontWeight: '700', color: colors.text }}>
            Гараж
          </Text>
          {state.cars.length > 0 ? <Button title="+ Добавить авто" onPress={addCar} /> : null}
        </View>

        {state.pendingClaims > 0 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              tapFeedback()
              router.push('/requests')
            }}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              padding: 14,
              borderRadius: radius.md,
              borderCurve: 'continuous',
              borderWidth: 1,
              borderColor: colors.warningBorder,
              backgroundColor: colors.warningSoft,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <SymbolView name="clock" size={16} tintColor={colors.warning} />
            <Text style={{ flex: 1, fontSize: 15, color: colors.warning }}>
              Заявок на модерации: {state.pendingClaims}
            </Text>
            <SymbolView name="chevron.right" size={13} weight="semibold" tintColor={colors.warning} />
          </Pressable>
        ) : null}

        {state.status === 'loading' ? (
          <View style={{ paddingVertical: 48, alignItems: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : null}

        {state.status === 'error' ? (
          <Card style={{ padding: 20, gap: 12, alignItems: 'flex-start' }}>
            <Text selectable style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>
              Не удалось загрузить гараж
            </Text>
            <Text style={{ fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
              Проверьте подключение к интернету и попробуйте ещё раз.
            </Text>
            <Button
              title="Повторить"
              variant="outline"
              onPress={() => {
                setState((prev) => ({ ...prev, status: 'loading' }))
                load()
              }}
            />
          </Card>
        ) : null}

        {state.status === 'ready' && state.cars.length === 0 ? (
          <Card style={{ padding: 20, gap: 12 }}>
            <Text style={{ fontSize: 20, fontWeight: '600', color: colors.text }}>Добавить автомобиль</Text>
            <Text style={{ fontSize: 15, lineHeight: 22, color: colors.textSecondary }}>
              Заведите карточку вручную: марка, модель, при желании VIN и госномер. История визитов из кабинетов
              партнёров по совпадению VIN подтянется в эту карточку, когда вы укажете тот же номер.
            </Text>
            <Button title="Заполнить данные авто" onPress={addCar} />
          </Card>
        ) : null}

        {state.status === 'ready'
          ? state.cars.map((car) => (
              <CarCard
                key={car.id}
                car={car}
                onOpen={() => router.push({ pathname: '/car/[id]', params: { id: String(car.id) } })}
                onAddVisit={() => router.push({ pathname: '/visit/new', params: { carId: String(car.id) } })}
              />
            ))
          : null}
      </ScrollView>
    </View>
  )
}
