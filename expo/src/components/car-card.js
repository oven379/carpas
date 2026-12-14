import { Image } from 'expo-image'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { mediaUrl } from '../api'
import { fmtKm } from '../format'
import { buttonHeight, colors, radius } from '../theme'
import { tapFeedback } from './ui'

/** Плитка авто как `.garageCarTile` на сайте: фото с годом, название и пробег, «Добавить визит». */
export function CarCard({ car, onOpen, onAddVisit }) {
  const title = [car.make, car.model].filter(Boolean).join(' ') || 'Автомобиль'
  const year = car.year != null && car.year !== '' ? String(car.year) : ''
  const [failedUri, setFailedUri] = useState('')
  const raw = mediaUrl(String(car.hero || car.washPhoto || '').trim())
  // Битая ссылка на фото — показываем заглушку, а не пустой блок.
  const cover = raw && raw !== failedUri ? raw : ''

  const open = () => {
    tapFeedback()
    onOpen?.()
  }

  return (
    <View
      style={{
        borderRadius: radius.button,
        borderCurve: 'continuous',
        overflow: 'hidden',
        backgroundColor: colors.elevated,
      }}
    >
      <Pressable accessibilityRole="button" accessibilityLabel={`Открыть: ${title}`} onPress={open}>
        {({ pressed }) => (
          <View style={{ aspectRatio: 16 / 10, backgroundColor: colors.elevated, opacity: pressed ? 0.85 : 1 }}>
            {cover ? (
              <Image
                source={{ uri: cover }}
                style={{ flex: 1 }}
                contentFit="cover"
                transition={200}
                onError={() => setFailedUri(cover)}
              />
            ) : (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <SymbolView name="car.side" size={44} weight="light" tintColor={colors.accentBorder} />
              </View>
            )}
            {year ? (
              <View
                style={{
                  position: 'absolute',
                  top: 8,
                  right: 8,
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: radius.sm,
                  borderCurve: 'continuous',
                  backgroundColor: colors.surface,
                }}
              >
                <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
                  {year} г
                </Text>
              </View>
            ) : null}
          </View>
        )}
      </Pressable>

      <View style={{ paddingTop: 12, paddingHorizontal: 14, paddingBottom: 14, gap: 12 }}>
        <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Открыть: ${title}`}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
            <Text style={{ flexShrink: 1, fontSize: 16, color: colors.text }} numberOfLines={1}>
              {title}
            </Text>
            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.textSecondary, fontVariant: ['tabular-nums'] }}>
              {fmtKm(car.mileageKm)}
            </Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Добавить визит: ${title}`}
          onPress={() => {
            tapFeedback()
            onAddVisit?.()
          }}
          style={({ pressed }) => ({
            minHeight: buttonHeight,
            borderRadius: radius.button,
            borderCurve: 'continuous',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? colors.borderSubtle : 'transparent',
          })}
        >
          <Text style={{ fontSize: 16, fontWeight: '600', color: colors.textSecondary }}>Добавить визит</Text>
        </Pressable>
      </View>
    </View>
  )
}
