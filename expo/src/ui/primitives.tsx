import { type ReactNode, useRef, useState } from 'react'
import {
  ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type ViewStyle,
} from 'react-native'
import { ArrowLeft, ChevronRight, type LucideIcon } from 'lucide-react-native'
import { colors, radii } from '../design/tokens'
import Svg, { G, Path, Rect } from 'react-native-svg'

export function Button({ title, onPress, variant = 'primary', icon: Icon, disabled, testID, style }: {
  title: string; onPress: () => void | Promise<unknown>; variant?: 'primary' | 'outline' | 'quiet' | 'danger';
  icon?: LucideIcon; disabled?: boolean; testID?: string; style?: StyleProp<ViewStyle>;
}) {
  const [pending, setPending] = useState(false)
  const locked = useRef(false)
  const foreground = variant === 'primary' ? colors.onPrimary : variant === 'danger' ? colors.danger : colors.text
  const press = async () => {
    if (locked.current || disabled) return
    locked.current = true
    setPending(true)
    try { await onPress() } finally { locked.current = false; setPending(false) }
  }
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={title}
      accessibilityState={{ disabled: disabled || pending, busy: pending }} disabled={disabled || pending}
      onPress={() => { void press() }}
      style={({ pressed }) => [styles.button, variant === 'primary' ? styles.primary : variant === 'outline' ? styles.outline : variant === 'danger' ? styles.danger : styles.quiet,
        pressed && { opacity: .8 }, (disabled || pending) && { opacity: .55 }, style]}>
      {pending ? <ActivityIndicator size="small" color={foreground} /> : Icon ? <Icon size={17} color={foreground} strokeWidth={1.7} /> : null}
      <Text style={[styles.buttonText, { color: foreground }]}>{title}</Text>
    </Pressable>
  )
}

export function IconButton({ icon: Icon, label, onPress, testID }: { icon: LucideIcon; label: string; onPress: () => void; testID?: string }) {
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} onPress={onPress}
    style={({ pressed }) => [styles.iconButton, pressed && { backgroundColor: colors.elevated }]}>
    <Icon color={colors.secondary} size={21} strokeWidth={1.65} />
  </Pressable>
}

export function Card({ children, style, testID }: { children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  return <View testID={testID} style={[styles.card, style]}>{children}</View>
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text>{children}{hint ? <Text style={styles.hint}>{hint}</Text> : null}</View>
}

export function Input(props: TextInputProps) {
  return <TextInput placeholderTextColor={colors.muted} selectionColor={colors.primary} {...props} style={[styles.input, props.multiline && styles.multiline, props.style]} />
}

export function BackLink({ title = 'Назад', onPress }: { title?: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} hitSlop={4} style={styles.back}>
    <ArrowLeft size={17} color={colors.secondary} strokeWidth={1.7} /><Text style={styles.backText}>{title}</Text>
  </Pressable>
}

export function MenuRow({ icon: Icon, title, caption, onPress, testID, trailing }: {
  icon?: LucideIcon; title: string; caption?: string; onPress?: () => void; testID?: string; trailing?: ReactNode;
}) {
  const content = <>
    {Icon ? <View style={styles.rowIcon}><Icon size={21} color={colors.accent} strokeWidth={1.65} /></View> : null}
    <View style={styles.rowBody}><Text style={styles.rowTitle}>{title}</Text>{caption ? <Text style={styles.hint}>{caption}</Text> : null}</View>
    {trailing || (onPress ? <ChevronRight size={18} color={colors.muted} /> : null)}
  </>
  return onPress ? <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={caption ? `${title}. ${caption}` : title}
    onPress={onPress} style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: colors.elevated }]}>{content}</Pressable>
    : <View testID={testID} style={styles.menuRow}>{content}</View>
}

export function Badge({ children, kind = 'neutral' }: { children: ReactNode; kind?: 'neutral' | 'success' | 'warning' }) {
  return <View style={[styles.badge, { backgroundColor: kind === 'success' ? colors.successSoft : kind === 'warning' ? colors.warningSoft : colors.elevated }]}>
    <Text style={[styles.badgeText, { color: kind === 'success' ? colors.success : kind === 'warning' ? colors.warning : colors.secondary }]}>{children}</Text>
  </View>
}

export const textStyles = StyleSheet.create({
  title: { fontSize: 26, lineHeight: 33, color: colors.text, fontWeight: '400', letterSpacing: -.55 },
  heading: { fontSize: 19, lineHeight: 26, color: colors.text, fontWeight: '400', letterSpacing: -.2 },
  body: { fontSize: 15, lineHeight: 23, color: colors.text },
  muted: { fontSize: 13, lineHeight: 20, color: colors.muted },
})

const styles = StyleSheet.create({
  button: { minHeight: 44, paddingHorizontal: 18, paddingVertical: 11, borderRadius: radii.button, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  primary: { backgroundColor: colors.primary, borderColor: colors.primary },
  outline: { backgroundColor: 'transparent', borderColor: colors.border }, quiet: { backgroundColor: 'transparent', borderColor: 'transparent' },
  danger: { backgroundColor: colors.dangerSoft, borderColor: colors.dangerSoft }, buttonText: { fontSize: 14, fontWeight: '600', lineHeight: 21, textAlign: 'center', flexShrink: 1 },
  iconButton: { width: 44, height: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: radii.card, padding: 18, gap: 16 },
  field: { gap: 8 }, label: { fontSize: 13, lineHeight: 19, color: colors.secondary, fontWeight: '500' },
  hint: { fontSize: 12, lineHeight: 18, color: colors.muted },
  input: { minHeight: 48, paddingVertical: 11, paddingHorizontal: 14, borderRadius: radii.input, backgroundColor: colors.field, borderWidth: 1, borderColor: colors.borderSubtle, fontSize: 16, lineHeight: 23, color: colors.text },
  multiline: { minHeight: 122, textAlignVertical: 'top' },
  back: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', paddingRight: 12 },
  backText: { color: colors.secondary, fontSize: 13, lineHeight: 20 },
  menuRow: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 16, borderRadius: 14 },
  rowIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.elevated },
  rowBody: { flex: 1, gap: 3 }, rowTitle: { fontSize: 15, lineHeight: 22, color: colors.text },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  badgeText: { fontSize: 11, lineHeight: 15, fontWeight: '500' },
})


/** Exact graphic mark from src/assets/brand-mark.svg; wordmark is rendered as Carpas. */
export function BrandMark({ size = 32 }: { size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 64 64" accessible={false}>
    <Rect width="64" height="64" rx="14" fill="#faf6f1" />
    <G transform="translate(7.6 17) scale(2)">
      <Path d="M8.43291 0.463023C8.61648 0.174632 8.93465 0 9.27651 0H14.3816C15.1657 0 15.6448 0.86141 15.2311 1.52756L7.15802 14.5276C6.97558 14.8213 6.65431 15 6.3085 15H1.00162C0.212479 15 -0.265726 14.1287 0.158025 13.463L8.43291 0.463023Z" fill="#D78B4E" />
      <Path d="M17.8748 0.486079C18.0554 0.184547 18.3811 0 18.7326 0H23.4369C24.2091 0 24.6899 0.837954 24.3003 1.50461L16.7021 14.5046C16.5228 14.8114 16.1941 15 15.8388 15H10.9445C10.1675 15 9.68735 14.1526 10.0867 13.4861L17.8748 0.486079Z" fill="black" />
    </G>
  </Svg>
}
