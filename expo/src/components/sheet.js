import { KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, View } from 'react-native'
import { colors } from '../theme'

/**
 * Нативная шторка iOS (pageSheet): заголовок, «Закрыть», прокручиваемое содержимое.
 * Замена `AppDialog` сайта.
 */
export function Sheet({ visible, title, onClose, closeDisabled, children }) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => {
        if (!closeDisabled) onClose?.()
      }}
    >
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.surface }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingHorizontal: 20,
            paddingTop: 20,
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
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 16 }}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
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
