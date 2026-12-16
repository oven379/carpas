import { KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, View } from 'react-native'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors } from '../theme'
import { Button } from './ui'

const isAndroid = process.env.EXPO_OS === 'android'

/**
 * Нативная шторка iOS (pageSheet): заголовок, «Закрыть», прокручиваемое содержимое.
 * Замена `AppDialog` сайта. `footer` — кнопки действий, прижаты к низу шторки над клавиатурой.
 * На Android шторки нет: окно на весь экран под статус-баром и панелью навигации (edge-to-edge),
 * поэтому отступы берём из своего SafeAreaProvider внутри окна.
 */
export function Sheet({ visible, onClose, closeDisabled, ...rest }) {
  const body = <SheetBody onClose={onClose} closeDisabled={closeDisabled} {...rest} />
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => {
        if (!closeDisabled) onClose?.()
      }}
    >
      {isAndroid ? <SafeAreaProvider style={{ flex: 1 }}>{body}</SafeAreaProvider> : body}
    </Modal>
  )
}

function SheetBody({ title, onClose, closeDisabled, footer, children }) {
  const insets = useSafeAreaInsets()
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.surface }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 20,
          paddingTop: isAndroid ? insets.top + 16 : 20,
          paddingBottom: 12,
        }}
      >
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: 20, fontWeight: '600', color: colors.text }}>
          {title}
        </Text>
        <Pressable
          accessibilityRole="button"
          disabled={closeDisabled}
          hitSlop={10}
          onPress={onClose}
          style={({ pressed }) => ({ opacity: pressed || closeDisabled ? 0.5 : 1 })}
        >
          <Text style={{ fontSize: 17, color: colors.accent }}>Закрыть</Text>
        </Pressable>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 + (footer ? 0 : insets.bottom), gap: 16 }}
      >
        {children}
      </ScrollView>
      {footer ? (
        <View
          style={{
            paddingHorizontal: 20,
            paddingTop: 12,
            paddingBottom: Math.max(insets.bottom, 16),
            gap: 10,
            borderTopWidth: 1,
            borderTopColor: colors.borderSubtle,
            backgroundColor: colors.surface,
          }}
        >
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  )
}

/** «Отмена» и основное действие внизу шторки: обе кнопки на всю ширину поровну. */
export function SheetActions({ onCancel, cancelTitle = 'Отмена', onSubmit, submitTitle = 'Сохранить', busy, submitDisabled }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Button title={cancelTitle} variant="ghost" disabled={busy} onPress={onCancel} style={{ flex: 1 }} />
      <Button title={submitTitle} busy={busy} disabled={submitDisabled} onPress={onSubmit} style={{ flex: 1 }} />
    </View>
  )
}

export function Muted({ children, style }) {
  return <Text style={[{ fontSize: 15, lineHeight: 21, color: colors.textSecondary }, style]}>{children}</Text>
}

export function ErrorText({ children }) {
  if (!children) return null
  return (
    <Text selectable accessibilityRole="alert" style={{ fontSize: 15, lineHeight: 21, color: colors.danger }}>
      {children}
    </Text>
  )
}
