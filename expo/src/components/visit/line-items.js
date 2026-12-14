import { SymbolView } from 'expo-symbols'
import { Pressable, Text, View } from 'react-native'
import { fmtInt } from '../../shared'
import { colors, radius } from '../../theme'
import { Button, Input } from '../ui'

// Логика сумм — как `WorkItemsEditor` / `PartsItemsEditor` сайта.
function parseNum(raw) {
  const n = Number(String(raw).replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : 0
}
const newId = () => String(Date.now() + Math.random())
const workTotal = (it) => parseNum(it.qty) * parseNum(it.price)
const partTotal = (it) => Math.max(0, parseNum(it.qty) * parseNum(it.price) - parseNum(it.discount))
const decimal = (t) => t.replace(/[^\d.,]/g, '').slice(0, 12)

function NumField({ label, value, onChange, disabled }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={{ fontSize: 12, color: colors.textMuted }}>{label}</Text>
      <Input
        value={String(value ?? '')}
        onChangeText={(t) => onChange(decimal(t))}
        keyboardType="decimal-pad"
        editable={!disabled}
        accessibilityLabel={label}
        style={{ minHeight: 44, paddingHorizontal: 10 }}
      />
    </View>
  )
}

/** Одна строка перечня — карточкой: на телефоне таблица сайта не помещается. */
function ItemCard({ index, noun, total, disabled, onRemove, children }) {
  return (
    <View style={{ gap: 8, padding: 12, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ fontSize: 13, color: colors.textMuted }}>{index + 1}</Text>
        <Text style={{ flex: 1, fontSize: 13, color: colors.textMuted, textAlign: 'right' }}>
          {'Сумма: '}
          <Text style={{ color: colors.text, fontWeight: '600' }}>{total > 0 ? `${fmtInt(total)} ₽` : '—'}</Text>
        </Text>
        {!disabled ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Удалить ${noun} ${index + 1}`}
            hitSlop={8}
            onPress={onRemove}
            style={({ pressed }) => ({
              width: 30,
              height: 30,
              borderRadius: 15,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? colors.dangerBorder : colors.dangerSoft,
            })}
          >
            <SymbolView name="xmark" size={12} weight="semibold" tintColor={colors.danger} />
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  )
}

function Footer({ addTitle, onAdd, totalLabel, total, show, disabled }) {
  return (
    <View style={{ gap: 10 }}>
      {!disabled ? <Button title={addTitle} variant="outline" onPress={onAdd} /> : null}
      {show ? (
        <Text style={{ fontSize: 14, color: colors.textMuted }}>
          {`${totalLabel}: `}
          <Text style={{ fontWeight: '700', color: colors.text }}>{`${fmtInt(total)} ₽`}</Text>
        </Text>
      ) : null}
    </View>
  )
}

/** Выполненные работы (с ценами) — для заказ-наряда сервиса. */
export function WorkItemsEditor({ items, onChange, disabled }) {
  const update = (id, patch) => onChange(items.map((it) => (it.id === id ? { ...it, ...patch } : it)))
  return (
    <View style={{ gap: 10 }}>
      {items.map((it, i) => (
        <ItemCard key={it.id} index={i} noun="работу" total={workTotal(it)} disabled={disabled} onRemove={() => onChange(items.filter((x) => x.id !== it.id))}>
          <Input
            value={it.title}
            onChangeText={(t) => update(it.id, { title: t })}
            placeholder="Название работы"
            editable={!disabled}
            accessibilityLabel={`Работа ${i + 1}: название`}
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <NumField label="Кол-во" value={it.qty} disabled={disabled} onChange={(v) => update(it.id, { qty: v })} />
            <NumField label="Цена, ₽" value={it.price} disabled={disabled} onChange={(v) => update(it.id, { price: v })} />
          </View>
        </ItemCard>
      ))}
      <Footer
        addTitle="+ Добавить работу"
        onAdd={() => onChange([...items, { id: newId(), title: '', qty: 1, price: 0 }])}
        totalLabel="Итого работ"
        total={items.reduce((s, it) => s + workTotal(it), 0)}
        show={items.length > 0}
        disabled={disabled}
      />
    </View>
  )
}

/** Запасные части и материалы: артикул, название, количество, цена, скидка. */
export function PartsItemsEditor({ items, onChange, disabled }) {
  const update = (id, patch) => onChange(items.map((it) => (it.id === id ? { ...it, ...patch } : it)))
  return (
    <View style={{ gap: 10 }}>
      {items.map((it, i) => (
        <ItemCard key={it.id} index={i} noun="запчасть" total={partTotal(it)} disabled={disabled} onRemove={() => onChange(items.filter((x) => x.id !== it.id))}>
          <Input
            value={it.title}
            onChangeText={(t) => update(it.id, { title: t })}
            placeholder="Название детали"
            editable={!disabled}
            accessibilityLabel={`Запчасть ${i + 1}: название`}
          />
          <Input
            value={it.number}
            onChangeText={(t) => update(it.id, { number: t })}
            placeholder="Артикул"
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!disabled}
            accessibilityLabel={`Запчасть ${i + 1}: артикул`}
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <NumField label="Кол-во" value={it.qty} disabled={disabled} onChange={(v) => update(it.id, { qty: v })} />
            <NumField label="Цена, ₽" value={it.price} disabled={disabled} onChange={(v) => update(it.id, { price: v })} />
            <NumField label="Скидка, ₽" value={it.discount} disabled={disabled} onChange={(v) => update(it.id, { discount: v })} />
          </View>
        </ItemCard>
      ))}
      <Footer
        addTitle="+ Добавить запчасть / материал"
        onAdd={() => onChange([...items, { id: newId(), number: '', title: '', qty: 1, price: 0, discount: 0 }])}
        totalLabel="Итого запчастей"
        total={items.reduce((s, it) => s + partTotal(it), 0)}
        show={items.length > 0}
        disabled={disabled}
      />
    </View>
  )
}
