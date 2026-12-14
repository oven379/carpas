import { SymbolView } from 'expo-symbols'
import { useCallback, useEffect, useState } from 'react'
import { ActionSheetIOS, Alert, Pressable, Text, View } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { apiErrorMessage, ownerCarApi } from '../../api'
import { colors, radius } from '../../theme'
import { ErrorText, Muted, Sheet, SheetActions } from '../sheet'
import { Button, Card, Field, Input, LinkButton, tapFeedback } from '../ui'
import { CAR_TOP_SVG } from './car-top-svg'

// Зоны и контуры — как в `src/ui/CarWishlist.jsx` сайта.
const ZONES = {
  engine: 'Под капотом',
  front: 'Передняя часть',
  rear: 'Задняя часть',
  left: 'Левая сторона',
  right: 'Правая сторона',
  roof: 'Крыша',
  cabin: 'Салон',
  wheels: 'Колёса и тормоза',
  whole: 'Весь автомобиль',
  other: 'Другое',
}

const ZONE_SHAPES = {
  whole: 'M133 279 Q154 215 198 202 L369 201 L420 205 Q436 175 457 177 L436 205 L702 204 Q766 183 835 206 Q890 219 925 236 Q959 291 958 359 Q956 443 925 494 Q880 518 814 527 L434 520 L454 546 Q438 548 418 520 L200 527 Q160 512 130 442 Z',
  front: 'M133 280 Q148 235 173 213 L218 202 Q165 222 145 284 L145 433 Q166 491 220 522 L179 511 Q150 496 130 442 Z',
  engine: 'M155 367 Q155 325 164 280 Q183 250 205 240 Q280 224 365 223 L386 235 Q364 281 365 360 Q364 425 386 488 L365 499 Q269 494 205 480 Q173 465 163 436 Q155 402 155 367 Z',
  rear: 'M846 264 L865 253 Q904 254 922 262 Q945 300 945 361 Q944 420 922 466 Q892 476 865 477 L846 464 Q857 409 851 361 Q855 304 846 264 Z',
  left: 'M398 506 Q475 473 553 470 Q690 464 770 481 L748 510 Q700 523 584 519 L434 518 L454 546 Q437 544 419 519 L391 519 Z',
  right: 'M391 204 L418 205 Q438 177 457 177 L434 205 L579 204 Q694 204 748 212 L772 247 Q690 261 554 254 Q475 252 398 222 Z',
  roof: 'M502 257 Q606 277 742 278 L742 449 Q616 444 500 456 Q485 359 502 257 Z',
  cabin: 'M399 235 Q500 268 623 268 L744 269 Q750 263 764 263 L839 263 Q854 262 852 360 Q854 465 839 466 L759 466 Q742 468 740 458 L629 458 Q509 455 398 488 Q377 431 379 362 Q379 294 399 235 Z',
  wheels: 'M205 198 Q252 184 337 193 L343 202 L205 207 Z M199 516 L343 518 L338 527 Q249 532 199 523 Z M705 206 Q741 193 798 198 L828 204 L828 213 Z M698 514 L824 514 L814 524 Q755 536 711 523 Z',
}

function schemeXml(zone) {
  const highlight = ZONE_SHAPES[zone]
    ? `<path d="${ZONE_SHAPES[zone]}" fill="#f0c296" stroke="#a36331" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="112 164 864 396">${highlight}${CAR_TOP_SVG}</svg>`
}

const EMPTY_DRAFT = { title: '', zone: '', note: '' }

/** Вишлист: схема авто (нажатие на работу подсвечивает её зону), список, «Запланировать», отметка выполнения с отменой. */
export function CarWishlist({ token, carId }) {
  const [items, setItems] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [focused, setFocused] = useState(null)
  const [undo, setUndo] = useState(null)

  const load = useCallback(() => {
    setLoadError(false)
    ownerCarApi
      .wishlist(token, carId)
      .then((res) => setItems(Array.isArray(res?.items) ? res.items : []))
      .catch(() => setLoadError(true))
  }, [token, carId])

  useEffect(() => {
    load()
  }, [load])

  const active = items?.filter((item) => !item.completed) ?? []
  const zone = active.find((item) => item.id === focused)?.zone

  const chooseZone = () => {
    const keys = Object.keys(ZONES)
    const labels = keys.map((k) => ZONES[k])
    const apply = (i) => {
      if (i >= 0 && i < keys.length) setDraft((d) => ({ ...d, zone: keys[i] }))
    }
    if (process.env.EXPO_OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ title: 'Зона автомобиля', options: [...labels, 'Отмена'], cancelButtonIndex: labels.length }, apply)
    } else {
      Alert.alert('Зона автомобиля', undefined, [...labels.map((text, i) => ({ text, onPress: () => apply(i) })), { text: 'Отмена', style: 'cancel' }])
    }
  }

  const save = async () => {
    if (busy) return
    const title = draft.title.trim()
    if (!title) {
      setError('Введите название работы.')
      return
    }
    if (!draft.zone) {
      setError('Выберите зону автомобиля.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const item = await ownerCarApi.createWish(token, carId, { ...draft, title })
      setItems((prev) => [item, ...(prev || [])])
      setDraft(null)
    } catch (e) {
      setError(apiErrorMessage(e, 'Не удалось сохранить план.'))
    } finally {
      setBusy(false)
    }
  }

  const complete = async (item) => {
    if (busy) return
    tapFeedback()
    setBusy(true)
    setError('')
    try {
      await ownerCarApi.completeWish(token, carId, item.id)
      setItems((prev) => prev.filter((row) => row.id !== item.id))
      setUndo(item)
      setFocused(null)
    } catch (e) {
      setError(apiErrorMessage(e, 'Не удалось обновить план.'))
    } finally {
      setBusy(false)
    }
  }

  const undoCompletion = async () => {
    if (busy || !undo) return
    const { title, zone: z, note } = undo
    setBusy(true)
    setError('')
    try {
      const restored = await ownerCarApi.createWish(token, carId, { title, zone: z, note })
      setItems((prev) => [restored, ...prev])
      setUndo(null)
    } catch (e) {
      setError(apiErrorMessage(e, 'Не удалось вернуть план.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card style={{ padding: 14, gap: 14 }}>
      {/* Как `.carWishlist__map` мобильной версии: схема по центру с отступом 44, подпись зоны — по центру снизу,
          «+» — в правом нижнем углу поверх. */}
      <View style={{ padding: 16, alignItems: 'center', borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.bg }}>
        <View style={{ width: '100%', maxWidth: 506, marginVertical: 44, aspectRatio: 864 / 396 }}>
          <SvgXml xml={schemeXml(zone)} width="100%" height="100%" />
        </View>
        <Text
          accessibilityLiveRegion="polite"
          numberOfLines={1}
          style={{ position: 'absolute', left: 68, right: 68, bottom: 16, lineHeight: 21, textAlign: 'center', fontSize: 14, color: colors.textMuted }}
        >
          {ZONES[zone] || ''}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Запланировать"
          disabled={!items}
          onPress={() => {
            tapFeedback()
            setError('')
            setDraft(EMPTY_DRAFT)
          }}
          style={({ pressed }) => ({
            position: 'absolute',
            right: 16,
            bottom: 16,
            width: 44,
            height: 44,
            borderRadius: radius.button,
            borderCurve: 'continuous',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? '#61422f' : colors.accentSolid,
            opacity: items ? 1 : 0.5,
          })}
        >
          <SymbolView name="plus" size={18} weight="semibold" tintColor={colors.onAccent} />
        </Pressable>
      </View>

      {!draft ? <ErrorText>{error}</ErrorText> : null}
      {loadError ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <ErrorText>Не удалось загрузить планы.</ErrorText>
          <LinkButton title="Повторить" onPress={load} />
        </View>
      ) : null}
      {!items && !loadError ? <Muted>Загружаем планы…</Muted> : null}
      {items && active.length === 0 ? <Muted>Пока нет запланированных работ.</Muted> : null}

      {active.map((item) => (
        <Pressable
          key={item.id}
          onPress={() => setFocused(focused === item.id ? null : item.id)}
          accessibilityHint="Показать зону на схеме"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            padding: 12,
            borderRadius: radius.md,
            borderCurve: 'continuous',
            backgroundColor: focused === item.id ? colors.accentDim : colors.bg,
          }}
        >
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: false, disabled: busy }}
            accessibilityLabel={`Выполнить: ${item.title}`}
            hitSlop={10}
            onPress={() => complete(item)}
            style={{
              width: 24,
              height: 24,
              borderRadius: 7,
              borderWidth: 1.5,
              borderColor: colors.borderStrong,
              backgroundColor: colors.surface,
            }}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>{item.title}</Text>
            <Text style={{ fontSize: 13, color: colors.textMuted }}>
              {ZONES[item.zone]}
              {item.note ? ` · ${item.note}` : ''}
            </Text>
          </View>
        </Pressable>
      ))}

      {undo ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Muted>Работа отмечена выполненной</Muted>
          <LinkButton title="Отменить" onPress={undoCompletion} />
        </View>
      ) : null}

      <Sheet
        visible={Boolean(draft)}
        title="Запланировать работу"
        closeDisabled={busy}
        onClose={() => setDraft(null)}
        footer={
          draft ? (
            <>
              <ErrorText>{error}</ErrorText>
              <SheetActions onCancel={() => setDraft(null)} onSubmit={save} busy={busy} />
            </>
          ) : null
        }
      >
        {draft ? (
          <>
            <Field label="Название работы">
              <Input
                autoFocus
                maxLength={120}
                value={draft.title}
                onChangeText={(title) => setDraft((d) => ({ ...d, title }))}
              />
            </Field>
            <Field label="Зона автомобиля">
              <Pressable
                accessibilityRole="button"
                onPress={chooseZone}
                style={{
                  minHeight: 48,
                  paddingHorizontal: 14,
                  borderRadius: radius.md,
                  backgroundColor: colors.field,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Text style={{ fontSize: 16, color: draft.zone ? colors.text : colors.textMuted }}>
                  {ZONES[draft.zone] || 'Выберите зону'}
                </Text>
                <SymbolView name="chevron.up.chevron.down" size={13} tintColor={colors.textMuted} />
              </Pressable>
            </Field>
            <Field label="Комментарий (необязательно)">
              <Input
                multiline
                maxLength={500}
                value={draft.note}
                onChangeText={(note) => setDraft((d) => ({ ...d, note }))}
                style={{ minHeight: 72, textAlignVertical: 'top' }}
              />
            </Field>
          </>
        ) : null}
      </Sheet>
    </Card>
  )
}
