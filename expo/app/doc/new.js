import * as DocumentPicker from 'expo-document-picker'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { useLocalSearchParams } from 'expo-router'
import { SymbolView } from '../../src/components/symbol'
import { useState } from 'react'
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { apiErrorMessage, ownerCarApi } from '../../src/api'
import { ErrorText } from '../../src/components/sheet'
import { Button, Card, Field, Input } from '../../src/components/ui'
import { photoToDataUrl } from '../../src/components/visit/photo-picker'
import { useGoBack } from '../../src/navigation'
import { useSession } from '../../src/session'
import { DOCS_UPLOAD_BATCH_MAX, PHOTO_UPLOAD_HINTS_PARAGRAPH } from '../../src/shared'
import { colors, radius } from '../../src/theme'

// Как на сайте (`DocsPage`): файлы не больше 4 МБ, фото сжимаем до 2000 px.
const MAX_FILE_BYTES = 4 * 1024 * 1024
const FILE_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/*',
]

let seq = 0
const nextId = () => `f${++seq}`

/** Файл с устройства → data URL (так же, как `fileToDataUrl` сайта). */
async function fileToDataUrl(uri, mimeType) {
  const blob = await (await fetch(uri)).blob()
  const raw = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('read failed'))
    reader.readAsDataURL(blob)
  })
  // У части файлов iOS отдаёт пустой тип — подставляем тип из пикера.
  return mimeType ? raw.replace(/^data:[^;]*;/, `data:${mimeType};`) : raw
}

function FileRow({ file, onRemove, disabled }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: radius.sm,
          borderCurve: 'continuous',
          overflow: 'hidden',
          backgroundColor: colors.elevated,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {file.image ? (
          <Image source={{ uri: file.uri }} style={{ width: 52, height: 52 }} contentFit="cover" />
        ) : (
          <SymbolView name="doc.text" size={22} tintColor={colors.accent} />
        )}
      </View>
      <Text numberOfLines={2} style={{ flex: 1, fontSize: 15, color: colors.text }}>
        {file.name}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Убрать файл ${file.name}`}
        hitSlop={10}
        disabled={disabled}
        onPress={onRemove}
        style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.elevated, alignItems: 'center', justifyContent: 'center' }}
      >
        <SymbolView name="xmark" size={11} weight="bold" tintColor={colors.textSecondary} />
      </Pressable>
    </View>
  )
}

/** Новый документ авто (`/car/:id/docs` сайта): название и до 6 файлов — фото или PDF/Word. */
export default function NewDocScreen() {
  const { carId: rawCarId } = useLocalSearchParams()
  const carId = String(rawCarId || '')
  const insets = useSafeAreaInsets()
  const goBack = useGoBack({ pathname: '/car/[id]', params: { id: carId } })
  const { sessionRef } = useSession()
  const token = sessionRef.current?.ownerToken || ''
  const [title, setTitle] = useState('')
  const [files, setFiles] = useState([])
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')

  const room = DOCS_UPLOAD_BATCH_MAX - files.length

  const addFiles = (picked) => {
    if (!picked.length) return
    if (picked.length > room) {
      Alert.alert('Слишком много файлов', `За один раз можно загрузить не более ${DOCS_UPLOAD_BATCH_MAX} файлов. Добавлены первые ${room}.`)
    }
    setFiles((prev) => [...prev, ...picked.slice(0, Math.max(0, room))])
    setError('')
  }

  const pickPhotos = async () => {
    if (room <= 0) return
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: room, quality: 1 })
    if (res.canceled) return
    addFiles(
      (res.assets || []).map((a, i) => ({
        id: nextId(),
        image: true,
        asset: a,
        uri: a.uri,
        name: a.fileName || `Фото ${files.length + i + 1}`,
      })),
    )
  }

  const pickFiles = async () => {
    if (room <= 0) return
    const res = await DocumentPicker.getDocumentAsync({ type: FILE_TYPES, multiple: true, copyToCacheDirectory: true })
    if (res.canceled) return
    const tooBig = []
    const ok = []
    for (const a of res.assets || []) {
      const image = String(a.mimeType || '').startsWith('image/')
      if (!image && a.size && a.size > MAX_FILE_BYTES) {
        tooBig.push(a.name)
        continue
      }
      ok.push({ id: nextId(), image, asset: a, uri: a.uri, name: a.name || 'Файл', mimeType: a.mimeType })
    }
    if (tooBig.length) Alert.alert('Файл слишком большой', `Максимум 4 МБ: ${tooBig.join(', ')}`)
    addFiles(ok)
  }

  const save = async () => {
    setError('')
    if (!files.length) return setError('Выберите фото или файлы.')
    setBusy(true)
    const name = title.trim()
    let okCount = 0
    let firstErr = null
    for (let i = 0; i < files.length; i++) {
      const f = files[i]
      setProgress(files.length > 1 ? `Загрузка ${i + 1} из ${files.length}…` : 'Загрузка…')
      try {
        const url = f.image
          ? await photoToDataUrl(f.asset, { maxW: 2000, maxH: 2000, quality: 0.85 })
          : await fileToDataUrl(f.uri, f.mimeType)
        // Название — как на сайте: своё для одного файла, «Название · файл» для нескольких.
        const docTitle = name && files.length === 1 ? name : name ? `${name} · ${f.name}` : f.name || 'Документ'
        await ownerCarApi.createDoc(token, carId, { title: docTitle, url, kind: 'document' })
        okCount += 1
      } catch (e) {
        if (!firstErr) firstErr = e
      }
    }
    setBusy(false)
    setProgress('')
    if (firstErr && !okCount) return setError(apiErrorMessage(firstErr, 'Не удалось загрузить документы.'))
    if (firstErr) Alert.alert('Загружено не всё', `Загружено файлов: ${okCount} из ${files.length}.`)
    goBack()
  }

  const close = () => {
    if (busy) return
    if (!files.length && !title.trim()) return goBack()
    Alert.alert('Закрыть без сохранения?', 'Выбранные файлы не загрузятся.', [
      { text: 'Продолжить', style: 'cancel' },
      { text: 'Закрыть', style: 'destructive', onPress: goBack },
    ])
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: insets.top + 8, paddingBottom: 8, gap: 12 }}>
        <Pressable accessibilityRole="button" hitSlop={10} onPress={close} disabled={busy}>
          <Text style={{ fontSize: 17, color: busy ? colors.textMuted : colors.accent }}>Отмена</Text>
        </Pressable>
        <Text accessibilityRole="header" style={{ flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '600', color: colors.text }}>
          Новый документ
        </Text>
        <View style={{ width: 60 }} />
      </View>

      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 16 }}>
          <Text style={{ fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>
            Личные документы хранятся в гараже и скрыты по публичной ссылке.
          </Text>
          <Card style={{ padding: 16, gap: 16 }}>
            <Field label="Название документа">
              <Input value={title} onChangeText={setTitle} placeholder="Например, ОСАГО 2026" editable={!busy} />
            </Field>
            {files.length ? (
              <View style={{ gap: 12 }}>
                {files.map((f) => (
                  <FileRow key={f.id} file={f} disabled={busy} onRemove={() => setFiles((p) => p.filter((x) => x.id !== f.id))} />
                ))}
              </View>
            ) : null}
            {room > 0 ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Button title="Фото" icon="photo.on.rectangle" variant="outline" disabled={busy} onPress={pickPhotos} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button title="Файл" icon="doc" variant="outline" disabled={busy} onPress={pickFiles} />
                </View>
              </View>
            ) : null}
            <Text style={{ fontSize: 13, lineHeight: 18, color: colors.textMuted }}>
              До {DOCS_UPLOAD_BATCH_MAX} файлов за раз: фото, PDF или Word до 4 МБ. Для фото: {PHOTO_UPLOAD_HINTS_PARAGRAPH}
            </Text>
          </Card>
        </ScrollView>

        <View
          style={{
            paddingHorizontal: 16,
            paddingTop: 12,
            paddingBottom: Math.max(insets.bottom, 12),
            gap: 8,
            borderTopWidth: 1,
            borderTopColor: colors.borderSubtle,
            backgroundColor: colors.bg,
          }}
        >
          <ErrorText>{error}</ErrorText>
          <Button title={busy ? progress || 'Загрузка…' : 'Добавить'} busy={busy} disabled={!files.length && !busy} onPress={save} />
        </View>
      </KeyboardAvoidingView>
    </View>
  )
}
