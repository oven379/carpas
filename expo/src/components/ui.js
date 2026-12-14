import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native'
import { buttonHeight, colors, radius } from '../theme'

export function tapFeedback() {
  if (process.env.EXPO_OS === 'ios') Haptics.selectionAsync().catch(() => {})
}

const VARIANTS = {
  primary: { bg: colors.accentSolid, pressed: '#61422f', text: colors.onAccent, border: null },
  outline: { bg: 'transparent', pressed: colors.accentDim, text: colors.accent, border: colors.accentBorder },
  // Как `.btn[data-variant='ghost']` сайта: бежевая плашка без рамки.
  ghost: { bg: colors.elevated, pressed: colors.borderDefault, text: colors.textSecondary, border: null },
  danger: { bg: 'transparent', pressed: colors.dangerSoft, text: colors.danger, border: colors.dangerBorder },
}

/** Кнопка в стиле сайта. */
export function Button({ title, onPress, variant = 'primary', icon, accessibilityLabel, disabled, busy, style }) {
  const v = VARIANTS[variant] || VARIANTS.primary
  const inactive = disabled || busy
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: Boolean(inactive), busy: Boolean(busy) }}
      disabled={inactive}
      onPress={() => {
        tapFeedback()
        onPress?.()
      }}
      style={({ pressed }) => [
        {
          minHeight: buttonHeight,
          paddingHorizontal: 18,
          borderRadius: radius.button,
          borderCurve: 'continuous',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          backgroundColor: pressed ? v.pressed : v.bg,
          borderWidth: v.border ? 1 : 0,
          borderColor: v.border || 'transparent',
          opacity: inactive ? 0.55 : 1,
        },
        style,
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={v.text} /> : null}
      {!busy && icon ? <SymbolView name={icon} size={15} weight="semibold" tintColor={v.text} /> : null}
      <Text style={{ fontSize: 16, fontWeight: '600', color: v.text }}>{title}</Text>
    </Pressable>
  )
}

/** Квадратная кнопка-иконка 44×44 (назад, QR, поделиться). */
export function IconButton({ icon, onPress, accessibilityLabel, background = colors.elevated, pressedBackground = colors.borderDefault, tint = colors.text, size = 19 }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={4}
      onPress={() => {
        tapFeedback()
        onPress?.()
      }}
      style={({ pressed }) => ({
        width: buttonHeight,
        height: buttonHeight,
        borderRadius: radius.button,
        borderCurve: 'continuous',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? pressedBackground : background,
      })}
    >
      <SymbolView name={icon} size={size} weight="medium" tintColor={tint} />
    </Pressable>
  )
}

/** Текстовая ссылка-действие акцентного цвета («Указать информацию»). */
export function LinkButton({ title, onPress, accessibilityLabel }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      hitSlop={8}
      onPress={() => {
        tapFeedback()
        onPress?.()
      }}
      style={({ pressed }) => ({ alignSelf: 'flex-start', opacity: pressed ? 0.6 : 1 })}
    >
      <Text style={{ fontSize: 15, color: colors.accent }}>{title}</Text>
    </Pressable>
  )
}

export function Card({ children, style }) {
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          borderCurve: 'continuous',
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {children}
    </View>
  )
}

/** Поле формы: подпись сверху, подсказка снизу, как `Field` сайта. */
export function Field({ label, hint, children }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>{label}</Text> : null}
      {children}
      {hint ? <Text style={{ fontSize: 13, lineHeight: 18, color: colors.textMuted }}>{hint}</Text> : null}
    </View>
  )
}

export function Input(props) {
  return (
    <TextInput
      placeholderTextColor={colors.textMuted}
      {...props}
      style={[
        {
          minHeight: buttonHeight + 4,
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderRadius: radius.md,
          borderCurve: 'continuous',
          backgroundColor: colors.field,
          fontSize: 16,
          color: colors.text,
        },
        props.style,
      ]}
    />
  )
}
