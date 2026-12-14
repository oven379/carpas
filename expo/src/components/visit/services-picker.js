import { SymbolView } from 'expo-symbols'
import { useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import {
  DETAILING_SERVICES,
  MAINTENANCE_SERVICES,
  OFFERED_SERVICE_MAX_LEN,
  VISIT_FORM_CHASSIS_MAINT_GROUPS,
  VISIT_FORM_ENGINE_MAINT_GROUPS,
  buildProfileGroupedForPicker,
  buildProfileGroupedForPickerByGroupTitles,
  dedupeOfferedStrings,
  visitFormMaintenanceFlatForPicker,
  visitFormRouteServiceToPayloadField,
  visitFormSearchableOptionStrings,
  VISIT_FORM_BODY_PAINT_GENERIC,
  visitFormDetailingFlatForPicker,
  visitFormPaintPartLabels,
  visitProfileDetailingList,
} from '../../shared'
import { colors } from '../../theme'
import { Muted, Sheet } from '../sheet'
import { Button, Input, tapFeedback } from '../ui'

/**
 * Разделы справочника — как `VisitFormServicesBlock` сайта: владелец видит полный справочник,
 * сервис (`detailing`) — только услуги своего профиля и свои категории.
 */
function buildSections(detailing) {
  const full = !detailing
  const detFlat = visitFormDetailingFlatForPicker(detailing, full)
  const detGroups = buildProfileGroupedForPicker(DETAILING_SERVICES, detFlat)
  const profile = full ? null : new Set(visitProfileDetailingList(detailing))
  const paint = [
    ...(full || detFlat.includes(VISIT_FORM_BODY_PAINT_GENERIC) ? [VISIT_FORM_BODY_PAINT_GENERIC] : []),
    ...visitFormPaintPartLabels().filter((x) => full || profile.has(x)),
  ]
  const maint = visitFormMaintenanceFlatForPicker(detailing, full)
  const byTitles = (titles) => buildProfileGroupedForPickerByGroupTitles(MAINTENANCE_SERVICES, maint, titles)
  const custom = full
    ? []
    : (Array.isArray(detailing?.customServiceCategories) ? detailing.customServiceCategories : [])
        .map((c) => ({ title: String(c?.title || '').trim() || 'Другое', items: (c?.services || []).map((x) => String(x).trim()).filter(Boolean) }))
        .filter((c) => c.items.length)
  const sections = [
    {
      title: 'Кузов',
      groups: [...detGroups.filter((g) => g.title !== 'Дополнительно'), ...(paint.length ? [{ title: 'Покраска', items: paint }] : [])],
    },
    { title: 'ДВС', groups: byTitles(VISIT_FORM_ENGINE_MAINT_GROUPS) },
    { title: 'Ходовая', groups: byTitles(VISIT_FORM_CHASSIS_MAINT_GROUPS) },
    ...custom.map((c) => ({ title: c.title, groups: [{ title: '', items: c.items }] })),
  ]
  return sections
    .map((sec) => ({ ...sec, groups: sec.groups.filter((g) => g.items?.length) }))
    .filter((sec) => sec.groups.length)
}

function Row({ label, on, onPress }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      onPress={() => {
        tapFeedback()
        onPress()
      }}
      style={({ pressed }) => ({
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 8,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 7,
          borderWidth: on ? 0 : 1.5,
          borderColor: colors.borderStrong,
          backgroundColor: on ? colors.accentSolid : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {on ? <SymbolView name="checkmark" size={13} weight="bold" tintColor={colors.onAccent} /> : null}
      </View>
      <Text style={{ flex: 1, fontSize: 16, color: colors.text }}>{label}</Text>
    </Pressable>
  )
}

/**
 * Услуги визита: выбранные — чипами, выбор — шторка со справочником и поиском.
 * Услуги ТО уходят в `maintenanceServices`, остальные — в `services` (как на сайте).
 */
export function ServicesPicker({ services, maintenanceServices, onChange, detailing = null, disabled }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState(null)
  const sections = useMemo(() => buildSections(detailing), [detailing])
  const searchable = useMemo(() => visitFormSearchableOptionStrings(detailing, { useFullCatalog: !detailing }).all, [detailing])

  const selected = useMemo(() => [...services, ...maintenanceServices], [services, maintenanceServices])
  const selectedSet = useMemo(() => new Set(selected), [selected])

  const toggle = (label, on = !selectedSet.has(label)) => {
    const s = dedupeOfferedStrings([label], OFFERED_SERVICE_MAX_LEN)[0]
    if (!s) return
    if (!on) {
      onChange({ services: services.filter((x) => x !== s), maintenanceServices: maintenanceServices.filter((x) => x !== s) })
      return
    }
    if (visitFormRouteServiceToPayloadField(s) === 'maintenanceServices') {
      onChange({ services, maintenanceServices: dedupeOfferedStrings([...maintenanceServices, s]) })
    } else {
      onChange({ services: dedupeOfferedStrings([...services, s]), maintenanceServices })
    }
  }

  const q = query.trim().toLowerCase()
  const matches = q ? searchable.filter((s) => s.toLowerCase().includes(q)).slice(0, 40) : []
  const exact = q && searchable.some((s) => s.toLowerCase() === q)
  const custom = query.trim().replace(/\s+/g, ' ').slice(0, OFFERED_SERVICE_MAX_LEN)

  const close = () => {
    setOpen(false)
    setQuery('')
  }

  return (
    <View style={{ gap: 10 }}>
      {selected.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {selected.map((s) => (
            <Pressable
              key={s}
              accessibilityRole="button"
              accessibilityLabel={`Убрать услугу: ${s}`}
              disabled={disabled}
              onPress={() => {
                tapFeedback()
                toggle(s, false)
              }}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingLeft: 12,
                paddingRight: 10,
                minHeight: 36,
                borderRadius: 999,
                backgroundColor: colors.accentDim,
                borderWidth: 1,
                borderColor: colors.accentBorder,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <Text style={{ fontSize: 15, color: colors.text }}>{s}</Text>
              <SymbolView name="xmark" size={11} weight="semibold" tintColor={colors.textSecondary} />
            </Pressable>
          ))}
        </View>
      ) : (
        <Muted>Услуги не выбраны.</Muted>
      )}
      {disabled ? null : (
        <Button title={selected.length ? 'Изменить услуги' : 'Выбрать услуги'} icon="plus" variant="outline" onPress={() => setOpen(true)} />
      )}

      <Sheet
        visible={open}
        title="Услуги"
        onClose={close}
        footer={<Button title={selected.length ? `Готово · ${selected.length}` : 'Готово'} onPress={close} />}
      >
        <Input
          value={query}
          onChangeText={setQuery}
          placeholder="Поиск услуги…"
          returnKeyType="done"
          clearButtonMode="while-editing"
          autoCorrect={false}
          accessibilityLabel="Поиск и добавление услуги"
        />
        {q ? (
          <View>
            {matches.map((s) => (
              <Row key={s} label={s} on={selectedSet.has(s)} onPress={() => toggle(s)} />
            ))}
            {!exact && custom && !selectedSet.has(custom) ? (
              <View style={{ paddingTop: 8 }}>
                <Button
                  title={`Добавить «${custom}»`}
                  icon="plus"
                  variant="ghost"
                  onPress={() => {
                    toggle(custom, true)
                    setQuery('')
                  }}
                />
              </View>
            ) : null}
          </View>
        ) : (
          <View style={{ gap: 4 }}>
            {sections.map((section) => {
              const isOpen = expanded === section.title
              const count = section.groups.reduce((n, g) => n + g.items.filter((it) => selectedSet.has(it)).length, 0)
              return (
                <View key={section.title} style={{ borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                    onPress={() => {
                      tapFeedback()
                      setExpanded(isOpen ? null : section.title)
                    }}
                    style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8 }}
                  >
                    <Text style={{ flex: 1, fontSize: 17, fontWeight: '600', color: colors.text }}>{section.title}</Text>
                    {count ? <Text style={{ fontSize: 15, color: colors.accent, fontVariant: ['tabular-nums'] }}>{count}</Text> : null}
                    <SymbolView name={isOpen ? 'chevron.up' : 'chevron.down'} size={14} tintColor={colors.textMuted} />
                  </Pressable>
                  {isOpen ? (
                    <View style={{ paddingBottom: 12, gap: 10 }}>
                      {section.groups.map((g) => (
                        <View key={g.title}>
                          {g.title ? (
                            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textMuted, textTransform: 'uppercase', paddingTop: 4 }}>
                              {g.title}
                            </Text>
                          ) : null}
                          {g.items.map((it) => (
                            <Row key={it} label={it} on={selectedSet.has(it)} onPress={() => toggle(it)} />
                          ))}
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              )
            })}
            <Muted style={{ paddingTop: 8, fontSize: 14 }}>
              Нет нужной услуги — введите её название в поиске и нажмите «Добавить».
            </Muted>
          </View>
        )}
      </Sheet>
    </View>
  )
}
