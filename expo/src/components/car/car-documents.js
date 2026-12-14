import { Image } from 'expo-image'
import { SymbolView } from 'expo-symbols'
import * as WebBrowser from 'expo-web-browser'
import { useState } from 'react'
import { Alert, FlatList, Modal, Pressable, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { mediaUrl } from '../../api'
import { carDocDeletableByOwner, carDocFileBadgeLabel, carDocHasImageThumbnail } from '../../shared'
import { colors, radius } from '../../theme'
import { Muted } from '../sheet'
import { Button, Card, tapFeedback } from '../ui'

function DocCard({ doc, onPress, onDelete }) {
  const image = carDocHasImageThumbnail(doc)
  const title = String(doc.title || '').trim() || 'Документ'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Открыть документ: ${title}`}
      onPress={() => {
        tapFeedback()
        onPress()
      }}
      style={({ pressed }) => ({
        flex: 1,
        borderRadius: radius.button,
        borderCurve: 'continuous',
        overflow: 'hidden',
        backgroundColor: colors.bg,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View style={{ aspectRatio: 4 / 3, backgroundColor: colors.elevated, alignItems: 'center', justifyContent: 'center' }}>
        {image ? (
          <Image source={{ uri: mediaUrl(doc.url) }} style={{ position: 'absolute', inset: 0 }} contentFit="cover" />
        ) : (
          <Text style={{ fontSize: 18, fontWeight: '700', color: colors.accent }}>{carDocFileBadgeLabel(doc)}</Text>
        )}
      </View>
      <View style={{ padding: 10, gap: 2 }}>
        <Text numberOfLines={2} style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>
          {title}
        </Text>
        <Text style={{ fontSize: 12, color: colors.textMuted }}>{image ? 'Изображение' : carDocFileBadgeLabel(doc)}</Text>
        <Text style={{ fontSize: 13, color: colors.accent, marginTop: 4 }}>Открыть</Text>
      </View>
      {onDelete ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Удалить документ: ${title}`}
          hitSlop={8}
          onPress={() => {
            tapFeedback()
            onDelete()
          }}
          style={{
            position: 'absolute',
            top: 8,
            right: 8,
            width: 30,
            height: 30,
            borderRadius: 15,
            backgroundColor: colors.mediaScrim,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <SymbolView name="xmark" size={11} weight="bold" tintColor={colors.onMedia} />
        </Pressable>
      ) : null}
    </Pressable>
  )
}

/** Полноэкранный просмотр фото документов с листанием — замена `PhotoLightbox`. */
export function PhotoViewer({ items, startIndex, onClose }) {
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const [index, setIndex] = useState(startIndex)
  return (
    <Modal visible animationType="fade" presentationStyle="overFullScreen" onRequestClose={onClose} transparent>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <FlatList
          data={items}
          horizontal
          pagingEnabled
          initialScrollIndex={startIndex}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => String(item.id)}
          onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item }) => (
            <Image source={{ uri: mediaUrl(item.url) }} style={{ width, height }} contentFit="contain" />
          )}
        />
        <View
          style={{
            position: 'absolute',
            top: insets.top + 8,
            left: 16,
            right: 16,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Text style={{ color: '#fff', fontSize: 15, fontVariant: ['tabular-nums'] }}>
            {items.length > 1 ? `${index + 1} / ${items.length}` : ''}
          </Text>
          <Pressable accessibilityRole="button" hitSlop={12} onPress={onClose}>
            <Text style={{ color: '#fff', fontSize: 17, fontWeight: '600' }}>Готово</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}

/** Документы авто: сетка карточек; фото открываются в приложении, файлы — во встроенном браузере. */
/** `onDelete(doc)` — удалить свой документ; документы сервисов не удаляются (`carDocDeletableByOwner`). */
export function CarDocuments({ docs, onAdd, onDelete }) {
  const [viewer, setViewer] = useState(null)
  const images = docs.filter((d) => carDocHasImageThumbnail(d))

  const open = (doc) => {
    if (carDocHasImageThumbnail(doc)) {
      setViewer({ startIndex: Math.max(0, images.findIndex((d) => d.id === doc.id)) })
    } else {
      WebBrowser.openBrowserAsync(mediaUrl(doc.url)).catch(() => {})
    }
  }

  const rows = []
  for (let i = 0; i < docs.length; i += 2) rows.push(docs.slice(i, i + 2))

  return (
    <Card style={{ padding: 14, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Text accessibilityRole="header" style={{ fontSize: 22, color: colors.text }}>
          Документы:
        </Text>
        {docs.length > 0 && onAdd ? <Button title="Добавить документ" variant="ghost" onPress={onAdd} /> : null}
      </View>
      {docs.length === 0 ? (
        <View
          style={{
            alignItems: 'center',
            gap: 12,
            paddingVertical: 32,
            borderRadius: radius.button,
            backgroundColor: colors.bg,
          }}
        >
          <Muted>Пока нет документов.</Muted>
          {onAdd ? <Button title="Добавить документ" variant="ghost" onPress={onAdd} /> : null}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {rows.map((row) => (
            <View key={row.map((d) => d.id).join('-')} style={{ flexDirection: 'row', gap: 10 }}>
              {row.map((doc) => (
                <DocCard
                  key={doc.id}
                  doc={doc}
                  onPress={() => open(doc)}
                  onDelete={
                    onDelete && carDocDeletableByOwner(doc)
                      ? () =>
                          Alert.alert('Удалить этот документ?', 'Восстановить будет невозможно.', [
                            { text: 'Отмена', style: 'cancel' },
                            { text: 'Удалить', style: 'destructive', onPress: () => onDelete(doc) },
                          ])
                      : undefined
                  }
                />
              ))}
              {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
            </View>
          ))}
        </View>
      )}
      {viewer ? <PhotoViewer items={images} startIndex={viewer.startIndex} onClose={() => setViewer(null)} /> : null}
    </Card>
  )
}
