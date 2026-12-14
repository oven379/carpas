import { useCallback, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors } from '../theme'

/** Короткое уведомление внизу экрана, как `showToast` сайта. */
export function useToast() {
  const [message, setMessage] = useState('')
  const timer = useRef(null)
  const insets = useSafeAreaInsets()

  const show = useCallback((text) => {
    if (timer.current) clearTimeout(timer.current)
    setMessage(text)
    AccessibilityInfo.announceForAccessibility(text)
    timer.current = setTimeout(() => setMessage(''), 2200)
  }, [])

  useEffect(() => () => timer.current && clearTimeout(timer.current), [])

  const node = message ? (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 16, alignItems: 'center' }}
    >
      <View
        style={{
          paddingHorizontal: 16,
          paddingVertical: 10,
          borderRadius: 999,
          backgroundColor: colors.text,
          boxShadow: '0 8px 28px rgba(49, 38, 27, 0.15)',
        }}
      >
        <Text style={{ color: colors.onAccent, fontSize: 15, fontWeight: '600' }}>{message}</Text>
      </View>
    </View>
  ) : null

  return [show, node]
}
