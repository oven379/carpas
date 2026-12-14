import { Image } from 'expo-image'
import { SymbolView } from 'expo-symbols'
import { useMemo, useState } from 'react'
import { ActionSheetIOS, Alert, Pressable, Text, View } from 'react-native'
import { mediaUrl } from '../../api'
import { fmtDate } from '../../shared'
import { colors, radius } from '../../theme'
import { Muted } from '../sheet'
import { Button, Card, IconButton, Input, tapFeedback } from '../ui'
import { PhotoViewer } from './car-documents'

// Сортировки и подписи — как в `src/ui/CarHistoryTable.jsx`.
const SORTS = [
  { id: 'date-desc', label: 'Новые', key: 'date', direction: 'descending' },
  { id: 'date-asc', label: 'Старые', key: 'date', direction: 'ascending' },
  { id: 'cost-asc', label: 'Сначала дешевле', key: 'cost', direction: 'ascending' },
  { id: 'cost-desc', label: 'Сначала дороже', key: 'cost', direction: 'descending' },
]

const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2, minimumFractionDigits: 0 })

function parseNum(v) {
  const n = Number(String(v ?? '').replace(',', '.').replace(/\s/g, ''))
  return Number.isFinite(n) ? n : 0
}

function workItemsTotal(items) {
  return Array.isArray(items) ? items.reduce((sum, it) => sum + parseNum(it.qty) * parseNum(it.price), 0) : 0
}

function compareValues(a, b, direction) {
  if (a == null) return b == null ? 0 : 1
  if (b == null) return -1
  return direction === 'ascending' ? a - b : b - a
}

function Author({ event, car }) {
  const personal = event.source === 'owner'
  const name = personal ? car.ownerName : String(event.detailingName || '').trim() || 'Детейлинг'
  const image = mediaUrl(personal ? car.ownerGarageAvatar : event.detailingLogo)
  const letter = String(name || 'В').trim().charAt(0).toUpperCase()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
      <View
        style={{
          width: 26,
          height: 26,
          borderRadius: 13,
          overflow: 'hidden',
          backgroundColor: colors.accentSolid,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {image ? (
          <Image source={{ uri: image }} style={{ width: 26, height: 26 }} contentFit="cover" />
        ) : (
          <Text style={{ fontSize: 11, fontWeight: '700', color: colors.onAccent }}>{letter}</Text>
        )}
      </View>
      <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 15, color: colors.text }}>
        {personal ? 'Мой' : name}
      </Text>
      {!personal ? <SymbolView name="checkmark" size={12} weight="bold" tintColor={colors.success} /> : null}
    </View>
  )
}

/** История визитов: поиск, сортировка, «Подробнее» — как таблица истории на сайте. */
/** Сумма из поля «Стоимость» визита владельца («4 500», «4500 ₽»), если работ с ценами нет. */
function priceNumber(raw) {
  const digits = String(raw ?? '').replace(/[^\d.,]/g, '').replace(',', '.')
  const n = Number.parseFloat(digits)
  return Number.isFinite(n) && n > 0 ? n : null
}

function VisitPhotos({ photos, onOpen }) {
  const shown = photos.slice(0, 4)
  const more = photos.length - shown.length
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {shown.map((doc, i) => (
        <Pressable
          key={doc.id}
          accessibilityRole="imagebutton"
          accessibilityLabel={`Фото визита ${i + 1} из ${photos.length}`}
          onPress={() => {
            tapFeedback()
            onOpen(i)
          }}
          style={{ width: 64, height: 64, borderRadius: radius.sm, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.elevated }}
        >
          <Image source={{ uri: mediaUrl(doc.url) }} style={{ flex: 1 }} contentFit="cover" transition={150} />
          {i === shown.length - 1 && more > 0 ? (
            <View style={{ position: 'absolute', inset: 0, backgroundColor: colors.mediaScrim, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: colors.onMedia, fontSize: 15, fontWeight: '600' }}>+{more}</Text>
            </View>
          ) : null}
        </Pressable>
      ))}
    </View>
  )
}

export function CarHistory({ events, car, photosByEvent, onOpenVisit }) {
  const [viewer, setViewer] = useState(null)
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [sortId, setSortId] = useState(SORTS[0].id)
  const sort = SORTS.find((s) => s.id === sortId) ?? SORTS[0]

  const rows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('ru-RU')
    return events
      .map((event) => {
        const date = Date.parse(event.at)
        return {
          event,
          title: event.title || 'Визит',
          date: Number.isFinite(date) ? date : null,
          cost: event.workItems?.length ? workItemsTotal(event.workItems) : priceNumber(event.price),
        }
      })
      .filter((row) => row.title.toLocaleLowerCase('ru-RU').includes(query))
      .sort((a, b) => compareValues(a[sort.key], b[sort.key], sort.direction) || compareValues(a.date, b.date, 'descending'))
  }, [events, search, sort])

  const chooseSort = () => {
    const labels = SORTS.map((s) => s.label)
    const apply = (index) => {
      if (index >= 0 && index < SORTS.length) setSortId(SORTS[index].id)
    }
    if (process.env.EXPO_OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ options: [...labels, 'Отмена'], cancelButtonIndex: labels.length }, apply)
    } else {
      Alert.alert('Сортировка', undefined, [
        ...labels.map((text, i) => ({ text, onPress: () => apply(i) })),
        { text: 'Отмена', style: 'cancel' },
      ])
    }
  }

  return (
    <Card style={{ paddingVertical: 16, gap: 14 }}>
      <View style={{ paddingHorizontal: 14, gap: 12 }}>
        <Text accessibilityRole="header" style={{ fontSize: 22, color: colors.text }}>
          История авто
        </Text>
        {events.length > 0 ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {searchOpen ? (
              <Input
                autoFocus
                placeholder="Поиск по визитам"
                returnKeyType="search"
                value={search}
                onChangeText={setSearch}
                style={{ flex: 1, minHeight: 44 }}
              />
            ) : (
              <View style={{ flex: 1 }} />
            )}
            <IconButton
              icon={searchOpen ? 'xmark' : 'magnifyingglass'}
              size={searchOpen ? 14 : 18}
              accessibilityLabel={searchOpen ? 'Закрыть поиск по визитам' : 'Открыть поиск по визитам'}
              onPress={() => {
                if (searchOpen) setSearch('')
                setSearchOpen(!searchOpen)
              }}
            />
            {!searchOpen ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Сортировка визитов: ${sort.label}`}
                onPress={() => {
                  tapFeedback()
                  chooseSort()
                }}
                style={({ pressed }) => ({
                  minWidth: 150,
                  height: 44,
                  paddingHorizontal: 14,
                  borderRadius: radius.button,
                  borderCurve: 'continuous',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  backgroundColor: pressed ? colors.borderDefault : colors.elevated,
                })}
              >
                <Text style={{ fontSize: 16, color: colors.text }}>{sort.label}</Text>
                <SymbolView name="chevron.down" size={13} weight="semibold" tintColor={colors.text} />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      {events.length === 0 ? (
        <Muted style={{ paddingHorizontal: 14 }}>Пока нет записей в истории.</Muted>
      ) : rows.length === 0 ? (
        <Muted style={{ paddingHorizontal: 14 }}>Визиты не найдены.</Muted>
      ) : (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.borderSubtle }}>
          {rows.map(({ event, title, date, cost }, index) => (
            <View
              key={event.id}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 16,
                gap: 12,
                backgroundColor: index % 2 ? colors.bg : 'transparent',
                borderBottomWidth: 1,
                borderBottomColor: colors.borderSubtle,
              }}
            >
              <Text style={{ fontSize: 15, color: colors.textSecondary }}>{date != null ? fmtDate(event.at) : '—'}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 13, color: colors.textMuted }}>Кто добавил:</Text>
                <Author event={event} car={car} />
              </View>
              <Text style={{ fontSize: 16, color: colors.text }}>{title}</Text>
              {photosByEvent?.get(String(event.id))?.length ? (
                <VisitPhotos
                  photos={photosByEvent.get(String(event.id))}
                  onOpen={(startIndex) => setViewer({ items: photosByEvent.get(String(event.id)), startIndex })}
                />
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <Text style={{ flexShrink: 1, fontSize: 13, color: colors.textMuted }}>
                  Стоимость услуг: <Text style={{ color: colors.text }}>{cost != null ? money.format(cost) : '—'}</Text>
                </Text>
                <Button
                  title="Подробнее"
                  variant="ghost"
                  accessibilityLabel={`Подробнее о визите: ${title}`}
                  onPress={() => onOpenVisit(event)}
                  style={{ paddingHorizontal: 14 }}
                />
              </View>
            </View>
          ))}
        </View>
      )}
      {viewer ? <PhotoViewer items={viewer.items} startIndex={viewer.startIndex} onClose={() => setViewer(null)} /> : null}
    </Card>
  )
}
