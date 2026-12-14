import { useEffect, useState } from 'react'
import { ActionSheetIOS, Modal, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors, radius } from '../theme'
import { tapFeedback } from './ui'

let present = null

/**
 * Меню действий с тем же API, что `ActionSheetIOS.showActionSheetWithOptions`:
 * `options` — подписи, `cancelButtonIndex` — «Отмена», `destructiveButtonIndex` — красный пункт;
 * `onSelect(index)` получает номер пункта (при закрытии без выбора — номер «Отмены»).
 * На iOS — системное меню, на Android — нижняя шторка `ActionMenuHost`.
 */
export function showActionMenu(config, onSelect) {
  if (process.env.EXPO_OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(config, onSelect)
    return
  }
  present?.({ config, onSelect })
}

/** Подключается один раз в корневом layout: рисует меню для Android. */
export function ActionMenuHost() {
  const insets = useSafeAreaInsets()
  const [menu, setMenu] = useState(null)

  useEffect(() => {
    present = setMenu
    return () => {
      if (present === setMenu) present = null
    }
  }, [])

  const close = (index) => {
    const current = menu
    setMenu(null)
    if (current && index != null) current.onSelect?.(index)
  }

  const config = menu?.config || {}
  const options = Array.isArray(config.options) ? config.options : []
  const cancelIndex = config.cancelButtonIndex
  const items = options.map((label, index) => ({ label, index })).filter((it) => it.index !== cancelIndex)

  return (
    <Modal visible={Boolean(menu)} transparent animationType="fade" statusBarTranslucent onRequestClose={() => close(cancelIndex)}>
      <Pressable
        accessibilityLabel="Закрыть меню"
        onPress={() => close(cancelIndex)}
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' }}
      >
        <Pressable
          onPress={() => {}}
          style={{
            margin: 8,
            marginBottom: insets.bottom + 8,
            gap: 8,
          }}
        >
          <View style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface }}>
            {config.title ? (
              <Text
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  textAlign: 'center',
                  fontSize: 13,
                  fontWeight: '600',
                  color: colors.textMuted,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.borderSubtle,
                }}
              >
                {config.title}
              </Text>
            ) : null}
            {items.map((it, i) => (
              <Pressable
                key={it.index}
                accessibilityRole="button"
                onPress={() => {
                  tapFeedback()
                  close(it.index)
                }}
                style={({ pressed }) => ({
                  minHeight: 52,
                  paddingHorizontal: 16,
                  justifyContent: 'center',
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: colors.borderSubtle,
                  backgroundColor: pressed ? colors.elevated : colors.surface,
                })}
              >
                <Text
                  style={{
                    textAlign: 'center',
                    fontSize: 17,
                    color: it.index === config.destructiveButtonIndex ? colors.danger : colors.accent,
                  }}
                >
                  {it.label}
                </Text>
              </Pressable>
            ))}
          </View>
          {cancelIndex != null ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => close(cancelIndex)}
              style={({ pressed }) => ({
                minHeight: 52,
                borderRadius: radius.lg,
                justifyContent: 'center',
                backgroundColor: pressed ? colors.elevated : colors.surface,
              })}
            >
              <Text style={{ textAlign: 'center', fontSize: 17, fontWeight: '600', color: colors.text }}>
                {options[cancelIndex] || 'Отмена'}
              </Text>
            </Pressable>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  )
}
