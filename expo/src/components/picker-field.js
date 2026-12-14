import { SymbolView } from 'expo-symbols'
import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { colors, radius } from '../theme'
import { Muted, Sheet } from './sheet'
import { Input, tapFeedback } from './ui'

/**
 * Поле выбора из справочника (замена `ComboBox` сайта): по нажатию — шторка с поиском.
 * Если нужного пункта нет, можно взять введённый текст (`allowCustom`).
 * `loadOptions(query, signal)` — варианты с сервера по мере ввода (например, города DaData) вместо `options`.
 */
export function PickerField({
  label,
  value,
  options = [],
  loadOptions,
  onChange,
  placeholder = 'Выбрать',
  disabled,
  allowCustom = true,
  emptyText = 'Ничего не найдено',
  searchPlaceholder = 'Поиск',
  keyboardType,
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const [remote, setRemote] = useState({ query: '', items: [], loading: false })

  // Подсказки с сервера: от 2 символов, с паузой 300 мс, устаревшие ответы отбрасываем.
  useEffect(() => {
    if (!loadOptions || !open) return undefined
    const text = query.trim()
    if (text.length < 2) {
      setRemote({ query: '', items: [], loading: false })
      return undefined
    }
    const ac = new AbortController()
    setRemote((r) => ({ ...r, loading: true }))
    const t = setTimeout(() => {
      loadOptions(text, ac.signal)
        .then((items) => setRemote({ query: text, items: Array.isArray(items) ? items : [], loading: false }))
        .catch(() => {
          if (!ac.signal.aborted) setRemote({ query: text, items: [], loading: false })
        })
    }, 300)
    return () => {
      clearTimeout(t)
      ac.abort()
    }
  }, [loadOptions, open, query])

  const list = useMemo(() => {
    // Сервер сам ищет и по синонимам («питер» → Санкт-Петербург) — не фильтруем его ответ.
    if (loadOptions) return remote.items
    if (!q) return options
    const starts = options.filter((o) => o.toLowerCase().startsWith(q))
    const rest = options.filter((o) => !o.toLowerCase().startsWith(q) && o.toLowerCase().includes(q))
    return [...starts, ...rest]
  }, [options, q, loadOptions, remote.items])
  const exact = q && options.some((o) => o.toLowerCase() === q)
  const custom = query.trim().replace(/\s+/g, ' ')

  const pick = (v) => {
    tapFeedback()
    onChange(v)
    setOpen(false)
    setQuery('')
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || 'не выбрано'}`}
        accessibilityState={{ disabled: Boolean(disabled) }}
        disabled={disabled}
        onPress={() => {
          tapFeedback()
          setOpen(true)
        }}
        style={({ pressed }) => ({
          minHeight: 48,
          paddingHorizontal: 14,
          borderRadius: radius.md,
          borderCurve: 'continuous',
          backgroundColor: colors.field,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
        })}
      >
        <Text numberOfLines={1} style={{ flex: 1, fontSize: 16, color: value ? colors.text : colors.textMuted }}>
          {value || placeholder}
        </Text>
        <SymbolView name="chevron.up.chevron.down" size={13} tintColor={colors.textMuted} />
      </Pressable>

      <Sheet
        visible={open}
        title={label}
        onClose={() => {
          setOpen(false)
          setQuery('')
        }}
      >
        <Input
          value={query}
          onChangeText={setQuery}
          placeholder={searchPlaceholder}
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType="done"
          keyboardType={keyboardType}
          onSubmitEditing={() => {
            if (list.length === 1) pick(list[0])
            else if (allowCustom && custom) pick(exact ? options.find((o) => o.toLowerCase() === q) : custom)
          }}
        />
        {loadOptions && remote.loading ? <ActivityIndicator color={colors.accent} style={{ alignSelf: 'flex-start' }} /> : null}
        {allowCustom && custom && !exact ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => pick(custom)}
            style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
          >
            <Text style={{ fontSize: 16, color: colors.accent }}>Использовать «{custom}»</Text>
          </Pressable>
        ) : null}
        <View>
          {list.slice(0, 300).map((o) => {
            const selected = o === value
            return (
              <Pressable
                key={o}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => pick(o)}
                style={({ pressed }) => ({
                  minHeight: 46,
                  flexDirection: 'row',
                  alignItems: 'center',
                  borderBottomWidth: 1,
                  borderBottomColor: colors.borderSubtle,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Text style={{ flex: 1, fontSize: 16, color: colors.text, fontWeight: selected ? '600' : '400' }}>{o}</Text>
                {selected ? <SymbolView name="checkmark" size={15} weight="semibold" tintColor={colors.accent} /> : null}
              </Pressable>
            )
          })}
          {!list.length && !(allowCustom && custom) ? <Muted>{emptyText}</Muted> : null}
        </View>
      </Sheet>
    </>
  )
}
