import { Image } from 'expo-image'
import { useFocusEffect, useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Linking, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { apiErrorMessage, fetchOwnerCars, fetchOwnerClaims, mediaUrl, reviewOwnerClaim, serviceCarApi } from '../src/api'
import { Button, Card, IconButton } from '../src/components/ui'
import { useGoBack, useToLogin } from '../src/navigation'
import { useSession } from '../src/session'
import { avatarPlaceholderColors, avatarPlaceholderLetter, displayRuPhone, fmtInt, fmtPlateFull } from '../src/shared'
import { colors, radius } from '../src/theme'

const STATUS = {
  pending: { label: 'Ожидает', fg: colors.warning, bg: colors.warningSoft },
  approved: { label: 'Разрешено', fg: colors.accent, bg: colors.elevated },
  rejected: { label: 'Отклонено', fg: colors.textMuted, bg: colors.elevated },
}

function Fact({ label, children }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Text style={{ width: 120, fontSize: 14, color: colors.textMuted }}>{label}</Text>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  )
}

function Phone({ raw }) {
  const { display, telHref } = displayRuPhone(raw)
  if (!raw) return <Text style={{ fontSize: 14, color: colors.textMuted }}>не указан</Text>
  if (!telHref) return <Text style={{ fontSize: 14, color: colors.text }}>{display || raw}</Text>
  return (
    <Text accessibilityRole="link" onPress={() => Linking.openURL(telHref)} style={{ fontSize: 14, color: colors.accent }}>
      {display}
    </Text>
  )
}

/** Аватар владельца в заявке сервису: фото гаража или инициалы. */
function OwnerAvatar({ claim }) {
  const uri = String(claim.ownerGarageAvatar || '').trim()
  const name = String(claim.ownerName || '').trim() || 'Владелец'
  const { bg, fg } = avatarPlaceholderColors(claim.ownerEmail, name)
  return (
    <View style={{ width: 40, height: 40, borderRadius: 20, overflow: 'hidden', backgroundColor: uri ? colors.elevated : bg, alignItems: 'center', justifyContent: 'center' }}>
      {uri ? (
        <Image source={{ uri: mediaUrl(uri) }} style={{ width: 40, height: 40 }} contentFit="cover" />
      ) : (
        <Text style={{ fontSize: 15, fontWeight: '600', color: fg }}>{avatarPlaceholderLetter(claim.ownerEmail, name)}</Text>
      )}
    </View>
  )
}

function ClaimCard({ claim, car, busy, onReview, forService }) {
  const ev = claim.evidence || {}
  const service = forService ? String(claim.ownerName || '').trim() || 'Владелец' : String(ev.detailingName || '').trim() || 'Сервис'
  const status = STATUS[claim.status] || STATUS.rejected
  const hero = car?.hero ? mediaUrl(car.hero) : ''
  const plate = car ? fmtPlateFull(car.plate, car.plateRegion) : ''
  const pending = claim.status === 'pending'
  return (
    <Card style={{ padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {forService ? (
          <OwnerAvatar claim={claim} />
        ) : (
          <View
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.elevated, alignItems: 'center', justifyContent: 'center' }}
          >
            <SymbolView name="wrench.and.screwdriver" size={17} tintColor={colors.accent} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }} numberOfLines={1}>
            {service}
          </Text>
          <Text style={{ fontSize: 14, color: colors.textSecondary }} numberOfLines={1}>
            {car ? `${car.make || ''} ${car.model || ''}`.trim() || 'Авто' : 'Авто'}
          </Text>
        </View>
        <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.button, backgroundColor: status.bg }}>
          <Text style={{ fontSize: 13, fontWeight: '600', color: status.fg }}>{status.label}</Text>
        </View>
      </View>

      {hero ? (
        <Image
          source={{ uri: hero }}
          style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md, borderCurve: 'continuous' }}
          contentFit="cover"
          transition={150}
        />
      ) : null}

      {pending ? (
        <Text style={{ fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>
          {forService
            ? 'Сверьте заявителя с фото автомобиля и телефоном в вашей карточке клиента.'
            : 'Сервис просит доступ к авто. Проверьте сервис перед подтверждением: после него машина появится в кабинете сервиса.'}
        </Text>
      ) : null}

      <View style={{ gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.borderSubtle }}>
        {car ? (
          <Fact label="Пробег">
            <Text style={{ fontSize: 14, color: colors.text }}>{fmtInt(Number(car.mileageKm) || 0)} км</Text>
          </Fact>
        ) : null}
        <Fact label="Госномер">
          <Text style={{ fontSize: 14, color: plate ? colors.text : colors.textMuted }}>{plate || 'не указан'}</Text>
        </Fact>
        {forService ? (
          <Fact label="Телефон в карточке">
            <Phone raw={String(car?.clientPhone || '').trim()} />
          </Fact>
        ) : null}
        {ev.contactPhone ? (
          <Fact label={forService ? 'Телефон для сверки' : 'Телефон сервиса'}>
            <Phone raw={String(ev.contactPhone).trim()} />
          </Fact>
        ) : null}
      </View>

      {pending ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Button
              title={forService ? 'Отменить' : 'Отклонить'}
              variant="outline"
              disabled={Boolean(busy)}
              busy={busy === 'rejected'}
              onPress={() => onReview('rejected')}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              title={forService ? 'Добавить авто' : 'Разрешить'}
              disabled={Boolean(busy)}
              busy={busy === 'approved'}
              onPress={() => onReview('approved')}
            />
          </View>
        </View>
      ) : null}
    </Card>
  )
}

/**
 * `/requests` сайта: у владельца — заявки сервисов на доступ к авто,
 * у сервиса — заявки владельцев на привязку авто к приложению.
 */
export default function RequestsScreen() {
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const { sessionRef } = useSession()
  const forService = Boolean(sessionRef.current?.detailingToken)
  const token = (forService ? sessionRef.current?.detailingToken : sessionRef.current?.ownerToken) || ''
  const goBack = useGoBack(forService ? '/crm' : '/garage')
  const toLogin = useToLogin()
  const [state, setState] = useState({ status: 'loading', claims: [], cars: {}, error: '' })
  const [busy, setBusy] = useState({ id: '', action: '' })
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    try {
      const [claims, cars] = forService
        ? await Promise.all([serviceCarApi.claimsInbox(token), serviceCarApi.list(token)])
        : await Promise.all([fetchOwnerClaims(token), fetchOwnerCars(token)])
      const byId = {}
      for (const c of cars) byId[String(c.id)] = c
      setState({
        status: 'ready',
        claims: claims.filter((c) =>
          forService ? String(c?.direction || 'owner_to_detailing') === 'owner_to_detailing' : c?.direction === 'detailing_to_owner',
        ),
        cars: byId,
        error: '',
      })
    } catch (e) {
      if (e?.status === 401) return toLogin()
      setState((p) => (p.status === 'ready' ? p : { ...p, status: 'error', error: apiErrorMessage(e, 'Не удалось загрузить заявки.') }))
    }
  }, [token, toLogin, forService])

  useFocusEffect(
    useCallback(() => {
      load()
    }, [load]),
  )

  const review = async (claim, action) => {
    setBusy({ id: claim.id, action })
    try {
      await (forService ? serviceCarApi.reviewClaim : reviewOwnerClaim)(token, claim.id, action)
      await load()
      if (forService && action === 'approved') {
        Alert.alert('Заявка подтверждена', 'Машина появится в гараже владельца.', [{ text: 'Хорошо', onPress: () => router.dismissTo('/crm') }])
      }
    } catch (e) {
      Alert.alert(
        forService
          ? action === 'approved'
            ? 'Не удалось принять заявку'
            : 'Не удалось отменить заявку'
          : action === 'approved'
            ? 'Не удалось разрешить доступ'
            : 'Не удалось отклонить заявку',
        apiErrorMessage(e, 'Попробуйте ещё раз.'),
      )
    } finally {
      setBusy({ id: '', action: '' })
    }
  }

  const onReview = (claim, action) => {
    if (action === 'approved') return review(claim, action)
    if (forService) {
      Alert.alert(
        'Отменить заявку владельца?',
        'Привязка к приложению не будет создана, карточка у вас останется как раньше.',
        [
          { text: 'Не отменять', style: 'cancel' },
          { text: 'Отменить заявку', style: 'destructive', onPress: () => review(claim, action) },
        ],
      )
      return
    }
    Alert.alert('Отклонить заявку сервиса?', 'Автомобиль не появится в кабинете сервиса.', [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Отклонить', style: 'destructive', onPress: () => review(claim, action) },
    ])
  }

  const pending = state.claims.filter((c) => c.status === 'pending')
  const done = state.claims.filter((c) => c.status !== 'pending')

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
          <IconButton icon="chevron.left" background={colors.surface} accessibilityLabel="Назад" onPress={goBack} />
          <Text accessibilityRole="header" style={{ fontSize: 30, color: colors.text }}>
            {forService ? 'Заявки на привязку авто' : 'Заявки от сервисов'}
          </Text>
          {pending.length && !forService ? (
            <Text style={{ fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
              Подтверждайте доступ к автомобилю только для знакомых сервисов.
            </Text>
          ) : null}
        </View>

        {state.status === 'loading' ? (
          <View style={{ paddingVertical: 48, alignItems: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : null}
        {state.status === 'error' ? (
          <Card style={{ padding: 20, gap: 12, alignItems: 'flex-start' }}>
            <Text selectable style={{ fontSize: 16, color: colors.danger }}>{state.error}</Text>
            <Button title="Повторить" variant="ghost" onPress={load} />
          </Card>
        ) : null}
        {state.status === 'ready' && !state.claims.length ? (
          <Card style={{ padding: 20, gap: 6 }}>
            <Text style={{ fontSize: 18, fontWeight: '600', color: colors.text }}>Заявок пока нет</Text>
            <Text style={{ fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
              {forService
                ? 'Когда владелец попросит привязать авто из вашего кабинета к своему гаражу, заявка появится здесь.'
                : 'Когда сервис попросит доступ к вашему авто, заявка появится здесь.'}
            </Text>
          </Card>
        ) : null}

        {pending.map((c) => (
          <ClaimCard
            key={c.id}
            claim={c}
            car={state.cars[String(c.carId)]}
            busy={busy.id === c.id ? busy.action : busy.id ? 'other' : ''}
            forService={forService}
            onReview={(action) => onReview(c, action)}
          />
        ))}

        {done.length ? (
          <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textMuted, textTransform: 'uppercase', marginTop: 8 }}>
            Рассмотренные
          </Text>
        ) : null}
        {done.map((c) => (
          <ClaimCard key={c.id} claim={c} car={state.cars[String(c.carId)]} busy="" forService={forService} onReview={() => {}} />
        ))}
      </ScrollView>
    </View>
  )
}
