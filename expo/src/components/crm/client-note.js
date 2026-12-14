import { useState } from 'react'
import { SymbolView } from 'expo-symbols'
import { Pressable, Text, View } from 'react-native'
import { apiErrorMessage, detailingApi } from '../../api'
import { colors, radius } from '../../theme'
import { ErrorText } from '../sheet'
import { Button, Card, Input } from '../ui'

// Как `.detCrmProfile__clientNote`: смесь фона карточки и фона страницы.
const NOTE_BG = '#fbf9f4'

export function Section({ title, children, action }) {
  return (
    <Card style={{ padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: 17, fontWeight: '600', color: colors.text }}>
          {title}
        </Text>
        {action}
      </View>
      {children}
    </Card>
  )
}


const NOTE_MAX = 1000
const NOTE_EMPTY = 'Постоянная заметка для менеджера: предпочтения, удобное время звонка, важные детали.'

/**
 * Заметка и скидка клиента — как `DetailingClientNote` сайта: светлая вставка внутри карточки,
 * мелкий заголовок с карандашом, плашка скидки «−N%», редактор со счётчиком символов.
 */
export function ClientNote({ row, token, onSaved, style }) {
  const client = row.client || {}
  const note = String(client.note || '').trim()
  const discount = client.discountPercent
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const save = async () => {
    const savedDiscount = draft.discount === '' ? null : Math.min(100, Math.max(0, Number(draft.discount)))
    setSaving(true)
    setError('')
    try {
      const body = { note: draft.note, discountPercent: savedDiscount }
      const res = row.clientId ? await detailingApi.updateClient(token, row.clientId, body) : await detailingApi.updateClientNote(token, row.car?.id, body)
      onSaved({ note: String(res?.clientNote ?? draft.note).trim(), discountPercent: res?.discountPercent ?? savedDiscount })
      setDraft(null)
    } catch (e) {
      setError(apiErrorMessage(e, 'Не удалось сохранить заметку.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <View style={[{ padding: 12, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: NOTE_BG, gap: 4 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text accessibilityRole="header" style={{ fontSize: 12, fontWeight: '700', lineHeight: 16, color: colors.textMuted }}>
          Заметка по клиенту
        </Text>
        {!draft ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={note || discount != null ? 'Изменить заметку' : 'Добавить заметку'}
            hitSlop={10}
            onPress={() => setDraft({ note, discount: discount == null ? '' : String(discount) })}
            style={({ pressed }) => ({
              width: 24,
              height: 24,
              borderRadius: radius.sm,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? colors.accentDim : 'transparent',
            })}
          >
            <SymbolView name="pencil" size={14} weight="medium" tintColor={colors.accent} />
          </Pressable>
        ) : null}
      </View>
      {draft ? (
        <View style={{ gap: 8, marginTop: 4 }}>
          <Input
            value={draft.discount}
            onChangeText={(t) => setDraft((d) => ({ ...d, discount: t.replace(/\D/g, '').slice(0, 3) }))}
            keyboardType="number-pad"
            placeholder="Скидка, %"
            accessibilityLabel="Скидка в процентах"
            editable={!saving}
            style={{ width: 128 }}
          />
          <Input
            value={draft.note}
            onChangeText={(t) => setDraft((d) => ({ ...d, note: t }))}
            multiline
            maxLength={NOTE_MAX}
            placeholder="Заметка о клиенте"
            accessibilityLabel="Заметка о клиенте"
            editable={!saving}
            style={{ minHeight: 96, textAlignVertical: 'top' }}
          />
          <ErrorText>{error}</ErrorText>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <Text style={{ marginRight: 'auto', fontSize: 13, color: colors.textMuted }}>{`${draft.note.length} / ${NOTE_MAX}`}</Text>
            <Button
              title="Отмена"
              variant="ghost"
              disabled={saving}
              onPress={() => {
                setDraft(null)
                setError('')
              }}
            />
            <Button title={saving ? 'Сохраняем…' : 'Сохранить'} disabled={saving} onPress={save} />
          </View>
        </View>
      ) : (
        <>
          {discount != null ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
              <View style={{ paddingHorizontal: 10, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.accentDim }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.accent }}>{`−${discount}%`}</Text>
              </View>
              <Text style={{ fontSize: 13, color: colors.textMuted }}>постоянная скидка</Text>
            </View>
          ) : null}
          <Text selectable style={{ fontSize: 14, lineHeight: 20, color: note ? colors.text : colors.textMuted }}>
            {note || NOTE_EMPTY}
          </Text>
        </>
      )}
    </View>
  )
}
