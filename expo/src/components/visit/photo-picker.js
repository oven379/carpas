import { Image } from 'expo-image'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'
import { SymbolView } from 'expo-symbols'
import { Linking, Pressable, Text, View } from 'react-native'
import { Alert } from 'react-native'
import { VISIT_MAX_PHOTOS } from '../../shared'
import { colors, radius } from '../../theme'
import { Muted } from '../sheet'
import { Button, tapFeedback } from '../ui'

const MAX_SIDE = 1600

/**
 * Сжатие как `compressImageFile` сайта: вписываем в maxW×maxH (по умолчанию 1600×1600), JPEG. Возвращает data URL.
 */
export async function photoToDataUrl(photo, { maxW = MAX_SIDE, maxH = MAX_SIDE, quality = 0.84 } = {}) {
  const ctx = ImageManipulator.manipulate(photo.uri)
  const w = photo.width || 0
  const h = photo.height || 0
  const scale = w && h ? Math.min(1, maxW / w, maxH / h) : 1
  if (scale < 1) ctx.resize({ width: Math.round(w * scale) })
  const image = await ctx.renderAsync()
  const out = await image.saveAsync({ compress: quality, format: SaveFormat.JPEG, base64: true })
  return `data:image/jpeg;base64,${out.base64}`
}

/**
 * Фото визита: выбор из галереи, превью, удаление. Новые загружаются после сохранения записи.
 * Уже загруженные приходят с `docId` (`removable: false` — фото нельзя удалить владельцу).
 */
export function PhotoPicker({ photos, onChange, disabled }) {
  const room = VISIT_MAX_PHOTOS - photos.length

  const pick = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!perm.granted && perm.accessPrivileges !== 'limited') {
      Alert.alert('Нет доступа к фото', 'Разрешите КарПас доступ к фото в настройках iPhone.', [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Настройки', onPress: () => Linking.openSettings() },
      ])
      return
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: room,
      orderedSelection: true,
      quality: 1,
    })
    if (res.canceled || !res.assets?.length) return
    onChange([...photos, ...res.assets.map((a) => ({ uri: a.uri, width: a.width, height: a.height }))].slice(0, VISIT_MAX_PHOTOS))
  }

  return (
    <View style={{ gap: 10 }}>
      {photos.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {photos.map((p, i) => (
            <View key={p.docId || p.uri} style={{ width: '31.5%', aspectRatio: 1 }}>
              <Image
                source={{ uri: p.uri }}
                style={{ flex: 1, borderRadius: radius.md, borderCurve: 'continuous' }}
                contentFit="cover"
                accessibilityLabel={`Фото ${i + 1}`}
              />
              {disabled || p.removable === false ? null : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Убрать фото ${i + 1}`}
                  hitSlop={8}
                  onPress={() => {
                    tapFeedback()
                    onChange(photos.filter((x) => x.uri !== p.uri))
                  }}
                  style={{
                    position: 'absolute',
                    top: 6,
                    right: 6,
                    width: 26,
                    height: 26,
                    borderRadius: 13,
                    backgroundColor: colors.mediaScrim,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <SymbolView name="xmark" size={11} weight="bold" tintColor={colors.onMedia} />
                </Pressable>
              )}
            </View>
          ))}
        </View>
      ) : null}
      {room > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Button title="Добавить фото" icon="photo.on.rectangle" variant="outline" disabled={disabled} onPress={pick} />
          <Muted style={{ flex: 1, fontSize: 14 }}>
            {photos.length ? `Можно ещё ${room}` : `До ${VISIT_MAX_PHOTOS} фото`}
          </Muted>
        </View>
      ) : (
        <Text style={{ fontSize: 14, color: colors.textMuted }}>Лимит {VISIT_MAX_PHOTOS} фото на визит</Text>
      )}
    </View>
  )
}
