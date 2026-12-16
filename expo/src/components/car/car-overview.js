import * as Clipboard from 'expo-clipboard'
import { Image } from 'expo-image'
import { SymbolView } from '../symbol'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { mediaUrl } from '../../api'
import { fmtKm } from '../../format'
import { fmtPlateFull } from '../../shared'
import { colors, radius } from '../../theme'
import { Button, Card, tapFeedback } from '../ui'

/** Фото авто (`.carLight__cover`): пропорция 1.35, без фото — значок на бежевой подложке. */
export function CarCover({ hero }) {
  const [failedUri, setFailedUri] = useState('')
  const raw = mediaUrl(hero)
  // Битая ссылка на фото — показываем заглушку, а не пустой блок.
  const uri = raw && raw !== failedUri ? raw : ''
  return (
    <View
      style={{
        aspectRatio: 1.35,
        borderRadius: 28,
        borderCurve: 'continuous',
        overflow: 'hidden',
        backgroundColor: colors.elevated,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={{ position: 'absolute', inset: 0 }}
          contentFit="cover"
          transition={200}
          onError={() => setFailedUri(uri)}
        />
      ) : (
        <View
          style={{
            width: 96,
            height: 96,
            borderRadius: radius.lg,
            borderCurve: 'continuous',
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <SymbolView name="car.fill" size={44} weight="light" tintColor={colors.accent} />
        </View>
      )}
    </View>
  )
}

const isAndroid = process.env.EXPO_OS === 'android'

function Spec({ label, icon, children, large, style }) {
  return (
    <View style={[{ flex: 1, gap: 4, paddingVertical: 10, paddingHorizontal: 12, minWidth: 0 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {icon ? <SymbolView name={icon} size={15} tintColor={colors.accent} /> : null}
        <Text style={{ fontSize: 13, color: colors.textMuted }}>{label}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text
          selectable
          numberOfLines={1}
          // Android уменьшает шрифт, но не высоту строки — текст обрезается сверху. Там длинное (VIN) просто мельче.
          adjustsFontSizeToFit={!isAndroid}
          style={{
            flexShrink: 1,
            fontSize: large ? 18 : isAndroid && String(children ?? '').length > 12 ? 12 : 15,
            fontWeight: '700',
            color: colors.text,
            fontVariant: ['tabular-nums'],
          }}
        >
          {children}
        </Text>
      </View>
    </View>
  )
}

const divider = { borderLeftWidth: 1, borderLeftColor: colors.borderSubtle }

/** Характеристики (`.carLight__specs`): пробег, год, цвет, VIN с копированием, госномер. */
export function CarSpecs({ car, mileageKm, onEdit, onCopied }) {
  const vin = String(car.vin ?? '').trim()
  const plate = fmtPlateFull(car.plate, car.plateRegion)

  const copyVin = async () => {
    tapFeedback()
    await Clipboard.setStringAsync(vin)
    onCopied?.('VIN скопирован')
  }

  return (
    <Card style={{ paddingHorizontal: 4, paddingTop: 6, paddingBottom: 14 }}>
      <View style={{ flexDirection: 'row' }}>
        <Spec label="Пробег" icon="gauge.with.dots.needle.33percent" large style={{ flex: 1.4 }}>
          {fmtKm(mileageKm)}
        </Spec>
        <Spec label="Год" style={divider}>
          {car.year != null && car.year !== '' ? String(car.year) : '—'}
        </Spec>
        <Spec label="Цвет" style={divider}>
          {car.color || '—'}
        </Spec>
      </View>
      <View style={{ height: 1, backgroundColor: colors.borderSubtle, marginHorizontal: 12 }} />
      <View style={{ flexDirection: 'row', alignItems: 'stretch' }}>
        <View style={{ flex: 1.9, flexDirection: 'row', alignItems: 'flex-end' }}>
          <Spec label="VIN">{vin || '—'}</Spec>
          {vin ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Скопировать VIN"
              hitSlop={10}
              onPress={copyVin}
              style={({ pressed }) => ({ padding: 12, opacity: pressed ? 0.5 : 1 })}
            >
              <SymbolView name="doc.on.doc" size={15} tintColor={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>
        <Spec label="Госномер" style={divider}>
          {plate || '—'}
        </Spec>
      </View>
      <View style={{ paddingHorizontal: 12, paddingTop: 10 }}>
        <Button title="Редактировать" variant="ghost" onPress={onEdit} />
      </View>
    </Card>
  )
}
