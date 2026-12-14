import DateTimePicker from '@react-native-community/datetimepicker'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { colors, radius } from '../theme'
import { tapFeedback } from './ui'

/** «3 декабря 2026» — в поле даты всегда с годом. */
function fmtFullDate(d) {
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '')
}

/**
 * Поле даты в стиле остальных полей формы: по нажатию под ним раскрывается календарь.
 * `onClear` — показать «Сбросить» (дата необязательна). Пустое поле по нажатию ставит `emptyDefault`.
 */
export function DateField({ value, onChange, onClear, minimumDate, maximumDate, emptyDefault, label = 'Дата' }) {
  const [open, setOpen] = useState(false)
  const text = value ? fmtFullDate(value) : ''
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={value ? `${label}: ${text}. Изменить` : 'Выбрать дату'}
          accessibilityState={{ expanded: open }}
          onPress={() => {
            tapFeedback()
            if (!value) {
              onChange(emptyDefault || new Date())
              setOpen(true)
            } else setOpen((o) => !o)
          }}
          style={({ pressed }) => ({
            flex: 1,
            minHeight: 48,
            paddingHorizontal: 14,
            borderRadius: radius.md,
            borderCurve: 'continuous',
            backgroundColor: colors.field,
            opacity: pressed ? 0.8 : 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          })}
        >
          <Text style={{ fontSize: 16, color: value ? colors.text : colors.textMuted }}>
            {value ? text : 'Выбрать дату'}
          </Text>
          <SymbolView name="calendar" size={17} tintColor={open ? colors.accent : colors.textMuted} />
        </Pressable>
        {value && onClear ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={10}
            onPress={() => {
              setOpen(false)
              onClear()
            }}
          >
            <Text style={{ fontSize: 15, color: colors.accent }}>Сбросить</Text>
          </Pressable>
        ) : null}
      </View>
      {value && open ? (
        <DateTimePicker
          value={value}
          mode="date"
          display="inline"
          locale="ru-RU"
          accentColor={colors.accent}
          themeVariant="light"
          maximumDate={maximumDate}
          minimumDate={minimumDate}
          onChange={(_, next) => next && onChange(next)}
        />
      ) : null}
    </View>
  )
}
