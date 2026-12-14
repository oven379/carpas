import { Image } from 'expo-image'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { apiErrorMessage, carApiFor, mediaUrl, ownerCarApi } from '../../src/api'
import { PhotoViewer } from '../../src/components/car/car-documents'
import { Button, Card, IconButton, tapFeedback } from '../../src/components/ui'
import { displayRuPhone, fmtKm } from '../../src/format'
import { useGoBack } from '../../src/navigation'
import { useSession } from '../../src/session'
import {
  carDocHasImageThumbnail,
  fmtDate,
  isSameCalendarDayAsVisit,
  mergeStoredCareTipsToPlainText,
  normalizeCarEventServices,
  splitWashDetailingServices,
} from '../../src/shared'
import { colors, radius } from '../../src/theme'

const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2, minimumFractionDigits: 0 })

function num(raw) {
  const n = Number(String(raw ?? '').replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : 0
}

/** «132» → «132 ₽»; произвольный текст стоимости оставляем как ввели. */
function priceText(raw) {
  const s = String(raw ?? '').trim()
  return /^\d[\d\s]*([.,]\d+)?$/.test(s) ? money.format(num(s)) : s
}

const workTotal = (it) => num(it.qty) * num(it.price)
const partTotal = (it) => Math.max(0, num(it.qty) * num(it.price) - num(it.discount))

function SectionTitle({ children }) {
  return (
    <Text accessibilityRole="header" style={{ fontSize: 13, fontWeight: '600', color: colors.textMuted, textTransform: 'uppercase' }}>
      {children}
    </Text>
  )
}

function Labeled({ label, children }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ fontSize: 13, color: colors.textMuted }}>{label}</Text>
      <Text selectable style={{ fontSize: 16, lineHeight: 22, color: colors.text }}>
        {children}
      </Text>
    </View>
  )
}

/** Работы или запчасти: строка «название — количество × цена = сумма», итог внизу. */
function ItemsTable({ title, items, total, withDiscount }) {
  const sum = items.reduce((s, it) => s + total(it), 0)
  return (
    <Card style={{ padding: 16, gap: 12 }}>
      <SectionTitle>{title}</SectionTitle>
      {items.map((it, i) => (
        <View
          key={it.id || i}
          style={{ gap: 2, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }}
        >
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Text selectable style={{ flex: 1, fontSize: 16, color: colors.text }}>
              {it.title || 'Без названия'}
            </Text>
            <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text, fontVariant: ['tabular-nums'] }}>
              {money.format(total(it))}
            </Text>
          </View>
          <Text style={{ fontSize: 13, color: colors.textMuted, fontVariant: ['tabular-nums'] }}>
            {[
              it.number ? `Арт. ${it.number}` : '',
              `${num(it.qty)} × ${money.format(num(it.price))}`,
              withDiscount && num(it.discount) ? `скидка ${money.format(num(it.discount))}` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      ))}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 16, color: colors.textSecondary }}>Итого</Text>
        <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] }}>
          {money.format(sum)}
        </Text>
      </View>
    </Card>
  )
}

function ServiceCard({ event, car, onBook, booking }) {
  const name = String(event.detailingName || car?.detailingName || '').trim() || 'Сервис'
  const logo = mediaUrl(event.detailingLogo || car?.detailingLogo || '')
  const phone = displayRuPhone(event.detailingPhone || car?.detailingPhone || '')
  return (
    <Card style={{ padding: 16, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View
          style={{
            width: 48,
            height: 48,
            borderRadius: 24,
            overflow: 'hidden',
            backgroundColor: colors.accentSolid,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {logo ? (
            <Image source={{ uri: logo }} style={{ width: 48, height: 48 }} contentFit="cover" />
          ) : (
            <Text style={{ fontSize: 19, fontWeight: '700', color: colors.onAccent }}>{name.charAt(0).toUpperCase()}</Text>
          )}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>{name}</Text>
          {phone ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`Позвонить: ${phone}`}
              onPress={() => Linking.openURL(`tel:${phone.replace(/\s/g, '')}`)}
            >
              <Text style={{ fontSize: 15, color: colors.accent }}>{phone}</Text>
            </Pressable>
          ) : (
            <Text style={{ fontSize: 15, color: colors.textMuted }}>Телефон не указан</Text>
          )}
        </View>
      </View>
      {event.detailingId && onBook ? <Button title="Записаться" busy={booking} onPress={onBook} /> : null}
    </Card>
  )
}

/**
 * Визит из истории: как карточка визита на сайте. Владелец правит и удаляет свои записи, визит сервиса смотрит.
 * Сервис видит любой визит машины; свой визит правит и удаляет только в день внесения (как на сайте).
 */
export default function VisitScreen() {
  const { eventId, carId: rawCarId } = useLocalSearchParams()
  const carId = String(rawCarId || '')
  const router = useRouter()
  const goBack = useGoBack({ pathname: '/car/[id]', params: { id: carId } })
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const { sessionRef } = useSession()
  const { role, api, token } = carApiFor(sessionRef.current)
  const service = role === 'detailing'
  const myDetailingId = String(sessionRef.current?.detailingId || '')
  const [state, setState] = useState({ status: 'loading', event: null, car: null, photos: [], error: '' })
  const [viewer, setViewer] = useState(null)
  const [busy, setBusy] = useState('')

  const load = useCallback(async () => {
    try {
      const [car, events, docs] = await Promise.all([
        api.get(token, carId),
        api.events(token, carId),
        api.docs(token, carId),
      ])
      const event = events.find((e) => String(e.id) === String(eventId))
      if (!event) {
        setState({ status: 'error', event: null, car, photos: [], error: 'Визит не найден — возможно, его удалили.' })
        return
      }
      const photos = docs.filter((d) => String(d.eventId) === String(eventId) && carDocHasImageThumbnail(d))
      setState({ status: 'ready', event: normalizeCarEventServices(event), car, photos, error: '' })
    } catch (e) {
      setState((prev) =>
        prev.status === 'ready' ? prev : { ...prev, status: 'error', error: apiErrorMessage(e, 'Не удалось загрузить визит.') },
      )
    }
  }, [api, token, carId, eventId])

  // После редактирования возвращаемся сюда — перечитываем визит.
  useFocusEffect(
    useCallback(() => {
      load()
    }, [load]),
  )

  const { event, car, photos } = state
  // «Своя» запись: для владельца — личная, для сервиса — визит этого сервиса.
  const own = service
    ? event?.source === 'service' && (!event?.detailingId || String(event.detailingId) === myDetailingId)
    : event?.source === 'owner'
  const canEdit = own && (!service || isSameCalendarDayAsVisit(event?.createdAt || event?.at))

  const details = useMemo(() => {
    if (!event) return null
    const { wash, other } = splitWashDetailingServices(event.services)
    const created = Date.parse(event.createdAt || '')
    const updated = Date.parse(event.updatedAt || '')
    return {
      maintenance: event.maintenanceServices || [],
      wash,
      detailing: other,
      care: mergeStoredCareTipsToPlainText(event.careTips),
      edited: Number.isFinite(updated) && Number.isFinite(created) && Math.abs(updated - created) >= 60_000 ? event.updatedAt : '',
      works: Array.isArray(event.workItems) ? event.workItems : [],
      parts: Array.isArray(event.partsItems) ? event.partsItems : [],
    }
  }, [event])

  const book = async () => {
    setBusy('book')
    try {
      const res = await ownerCarApi.bookService(token, carId, eventId)
      Alert.alert('Заявка отправлена', res?.message || 'Менеджер сервиса свяжется с вами.')
    } catch (e) {
      Alert.alert('Не удалось отправить заявку', apiErrorMessage(e, 'Проверьте интернет и попробуйте ещё раз.'))
    } finally {
      setBusy('')
    }
  }

  const remove = () => {
    Alert.alert('Удалить запись истории?', 'Восстановить её будет невозможно.', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: async () => {
          setBusy('delete')
          try {
            await api.deleteEvent(token, carId, eventId)
            goBack()
          } catch (e) {
            setBusy('')
            Alert.alert('Не удалось удалить', apiErrorMessage(e, 'Попробуйте ещё раз.'))
          }
        },
      },
    ])
  }

  const thumb = Math.floor((width - 24 - 32 - 16) / 3)
  const meta = event
    ? [fmtDate(event.at), event.mileageKm ? fmtKm(event.mileageKm) : '', priceText(event.price)].filter(Boolean).join(' · ')
    : ''

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 12, paddingBottom: insets.bottom + 32, gap: 16 }}
      >
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconButton icon="chevron.left" background={colors.surface} accessibilityLabel="Назад" onPress={() => goBack()} />
            {event ? (
              <Text accessibilityRole="header" selectable style={{ flex: 1, fontSize: 28, lineHeight: 34, color: colors.text }}>
                {event.title || 'Визит'}
              </Text>
            ) : null}
          </View>
          {event ? (
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 15, color: colors.textSecondary }}>{meta}</Text>
              {details?.edited ? (
                <Text style={{ fontSize: 13, color: colors.textMuted }}>Изменён: {fmtDate(details.edited)}</Text>
              ) : null}
              {!canEdit ? (
                <Text style={{ fontSize: 13, color: colors.textMuted }}>
                  {service
                    ? own
                      ? 'Визит можно править только в день внесения — сейчас только просмотр.'
                      : event.source === 'owner'
                        ? 'Запись владельца — только просмотр.'
                        : 'Визит другого сервиса — только просмотр.'
                    : 'Запись добавлена сервисом — только просмотр.'}
                </Text>
              ) : null}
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
            <Button title="Повторить" variant="ghost" onPress={load} />
          </Card>
        ) : null}

        {event && details ? (
          <>
            {event.source === 'service' && !own ? (
              <ServiceCard event={event} car={car} booking={busy === 'book'} onBook={service ? null : book} />
            ) : null}

            {details.maintenance.length || details.wash.length || details.detailing.length ? (
              <Card style={{ padding: 16, gap: 12 }}>
                <SectionTitle>Услуги</SectionTitle>
                {details.maintenance.length ? <Labeled label="ТО">{details.maintenance.join(', ')}</Labeled> : null}
                {details.wash.length ? <Labeled label="Уход">{details.wash.join(', ')}</Labeled> : null}
                {details.detailing.length ? <Labeled label="Детейлинг">{details.detailing.join(', ')}</Labeled> : null}
              </Card>
            ) : null}

            {details.works.length ? <ItemsTable title="Выполненные работы" items={details.works} total={workTotal} /> : null}
            {details.parts.length ? (
              <ItemsTable title="Запчасти и материалы" items={details.parts} total={partTotal} withDiscount />
            ) : null}

            <Card style={{ padding: 16, gap: 12 }}>
              <SectionTitle>Фото</SectionTitle>
              {photos.length ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {photos.map((doc, i) => (
                    <Pressable
                      key={doc.id}
                      accessibilityRole="imagebutton"
                      accessibilityLabel={`Фото ${i + 1} из ${photos.length}`}
                      onPress={() => {
                        tapFeedback()
                        setViewer({ startIndex: i })
                      }}
                      style={{
                        width: thumb,
                        height: thumb,
                        borderRadius: radius.md,
                        borderCurve: 'continuous',
                        overflow: 'hidden',
                        backgroundColor: colors.elevated,
                      }}
                    >
                      <Image source={{ uri: mediaUrl(doc.url) }} style={{ flex: 1 }} contentFit="cover" transition={150} />
                    </Pressable>
                  ))}
                </View>
              ) : (
                <Text style={{ fontSize: 15, color: colors.textMuted }}>Нет добавленных фотографий.</Text>
              )}
            </Card>

            {String(event.note || '').trim() || details.care || event.masterName || event.warrantyText ? (
              <Card style={{ padding: 16, gap: 14 }}>
                {String(event.note || '').trim() ? (
                  <Labeled label={event.source === 'owner' ? 'Комментарий' : 'Рекомендации мастера'}>{event.note}</Labeled>
                ) : null}
                {details.care ? <Labeled label="Советы по уходу">{details.care}</Labeled> : null}
                {event.masterName ? <Labeled label="Мастер-приёмщик">{event.masterName}</Labeled> : null}
                {event.warrantyText ? <Labeled label="Гарантия">{event.warrantyText}</Labeled> : null}
              </Card>
            ) : null}

            {service && own && (String(event.internalNote || '').trim() || event.nextContactAt) ? (
              <Card style={{ padding: 16, gap: 14 }}>
                <SectionTitle>Только для сервиса</SectionTitle>
                {event.nextContactAt ? <Labeled label="Следующий контакт">{fmtDate(event.nextContactAt)}</Labeled> : null}
                {String(event.internalNote || '').trim() ? <Labeled label="Внутренняя заметка">{event.internalNote}</Labeled> : null}
              </Card>
            ) : null}

            {canEdit ? (
              <View style={{ gap: 10 }}>
                <Button
                  title="Редактировать"
                  icon="pencil"
                  disabled={Boolean(busy)}
                  onPress={() => router.push({ pathname: '/visit/new', params: { carId, eventId: String(event.id) } })}
                />
                <Button title="Удалить запись" variant="danger" busy={busy === 'delete'} disabled={Boolean(busy)} onPress={remove} />
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
      {viewer ? <PhotoViewer items={photos} startIndex={viewer.startIndex} onClose={() => setViewer(null)} /> : null}
    </View>
  )
}
