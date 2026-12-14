import { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { apiErrorMessage, ownerCarApi } from '../../api'
import { fmtDate, fmtInt, maintenanceDisplayPercent, maintenanceDisplayStatus } from '../../shared'
import { colors } from '../../theme'
import { DateField } from '../date-field'
import { ErrorText, Muted, Sheet } from '../sheet'
import { Button, Card, Field, Input, LinkButton, tapFeedback } from '../ui'

// Тексты и правила — как в `src/ui/CarMaintenance.jsx` сайта.
const LABELS = { oil: 'Замена масла / ТО', inspection: 'Тех. осмотр', wash: 'Мойка / Детейлинг' }
const INTERVALS = { inspection: 'Каждые 3 месяца', wash: 'Каждые 14 дней' }
const DUE_ADVICE = {
  oil: 'Пришло время заменить масло. Если замена уже позади, можете обновить данные',
  inspection: 'Пришло время техосмотра. Если он уже позади, можете обновить данные',
  wash: 'Пришло время для мойки. Если она уже позади, можете обновить данные',
}
const STATUS_COLORS = {
  green: { bar: colors.success, text: colors.success },
  yellow: { bar: colors.warningBorder, text: colors.warning },
  red: { bar: colors.statusRed, text: colors.danger },
}

function intervalLabel(item) {
  if (item?.key !== 'oil') return INTERVALS[item?.key] || ''
  return `Каждые ${fmtInt(item.intervalKm ?? 7500)} км`
}

function daysLabel(days) {
  const mod10 = days % 10
  const mod100 = days % 100
  const word = mod10 === 1 && mod100 !== 11 ? 'день' : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'дня' : 'дней'
  return `${fmtInt(days)} ${word}`
}

function remainingLabel(item) {
  if (item.key === 'oil' && item.remainingKm != null) {
    return item.remainingKm > 0 ? `До замены масла — ${fmtInt(item.remainingKm)} км` : DUE_ADVICE.oil
  }
  const days = Math.ceil((Date.parse(item.dueAt) - Date.now()) / 86400000)
  return days > 0 ? `До следующего раза — ${daysLabel(days)}` : DUE_ADVICE[item.key]
}

function lastServiceLabel(item) {
  if (!item?.completedAt) return ''
  const parts = [fmtDate(item.completedAt)]
  if (item.key === 'oil' && item.completedMileageKm != null) parts.push(`${fmtInt(item.completedMileageKm)} км`)
  if (item.serviceName) parts.push(item.serviceName)
  return `Последнее обслуживание: ${parts.join(', ')}.`
}

function dayKey(value) {
  const d = new Date(value)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function MaintenanceItem({ item, canEdit, onOpen }) {
  const percent = maintenanceDisplayPercent(item)
  if (!item.completedAt) {
    return (
      <Card style={{ padding: 14, gap: 8 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>{LABELS[item.key]}</Text>
        <Muted style={{ fontSize: 14 }}>Нет данных об обслуживании</Muted>
        {canEdit ? (
          <LinkButton
            title="Указать информацию"
            accessibilityLabel={`Указать информацию: ${LABELS[item.key]}`}
            onPress={onOpen}
          />
        ) : (
          <Muted style={{ fontSize: 14 }}>Информацию указывает владелец</Muted>
        )}
      </Card>
    )
  }
  const status = STATUS_COLORS[maintenanceDisplayStatus(percent)] || STATUS_COLORS.green
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${LABELS[item.key]} — осталось ${percent}%${item.key === 'oil' ? ' по пробегу' : ''}`}
      onPress={() => {
        tapFeedback()
        onOpen()
      }}
    >
      {({ pressed }) => (
        <Card style={{ padding: 14, gap: 8, backgroundColor: pressed ? colors.elevated : colors.surface }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>{LABELS[item.key]}</Text>
            <Text style={{ fontSize: 14, fontWeight: '700', color: status.text, fontVariant: ['tabular-nums'] }}>
              {percent?.toLocaleString('ru-RU')}%
            </Text>
          </View>
          <View style={{ height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.borderSubtle }}>
            <View style={{ width: `${percent ?? 0}%`, height: '100%', backgroundColor: status.bar }} />
          </View>
          <Text style={{ fontSize: 14, lineHeight: 19, color: colors.text }}>{remainingLabel(item)}</Text>
          <Text style={{ fontSize: 12, color: colors.textSecondary }}>{intervalLabel(item)}</Text>
        </Card>
      )}
    </Pressable>
  )
}

/** Сроки обслуживания и окно их изменения — нативная версия `CarMaintenance` сайта. */
/** `api` — `ownerCarApi` или `serviceCarApi`; менять данные может только владелец (`canEdit` с сервера). */
export function CarMaintenance({ token, carId, mileageKm, refreshKey, onSaved, api = ownerCarApi }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [date, setDate] = useState(null)
  const [mileage, setMileage] = useState('')
  const [oilInterval, setOilInterval] = useState('7.5')
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const generation = useRef(0)

  const load = useCallback(async () => {
    const request = ++generation.current
    try {
      const result = await api.maintenance(token, carId)
      if (request !== generation.current) return
      setData(result)
      setError('')
    } catch (e) {
      if (request === generation.current) setError(apiErrorMessage(e, 'Не получилось загрузить сроки обслуживания.'))
    }
  }, [token, carId, api])

  useEffect(() => {
    load()
  }, [load, refreshKey])

  const currentMileage = Number(data?.currentMileageKm ?? mileageKm) || 0
  const key = selected?.key
  // Последнее обслуживание записано визитом сервиса: его не правим, а добавляем более позднее.
  const addsNewer = Boolean(selected?.completedAt && !selected?.editable)
  const today = new Date()
  const isToday = date && dayKey(date) === dayKey(today)

  const open = (item) => {
    const keepsVisit = Boolean(item.completedAt && item.editable)
    setSelected(item)
    setDate(keepsVisit ? new Date(item.completedAt) : null)
    setMileage(keepsVisit && item.completedMileageKm != null ? String(item.completedMileageKm) : '')
    setOilInterval(String((item.intervalKm ?? 7500) / 1000))
    setSaveError('')
  }

  const finish = async () => {
    await load()
    setSelected(null)
    onSaved?.()
  }

  const save = async () => {
    if (saving) return
    setSaveError('')
    const intervalKm = Math.round(Number(String(oilInterval).replace(',', '.')) * 1000)
    if (key === 'oil' && (!Number.isFinite(intervalKm) || intervalKm < 1000 || intervalKm > 100000)) {
      setSaveError('Интервал замены — от 1 до 100 тыс. км.')
      return
    }
    const body = { cycleId: selected.cycleId, ...(key === 'oil' ? { intervalKm } : {}) }
    if (date) {
      let completed = new Date(selected.completedAt)
      if (!selected.editable || dayKey(date) !== dayKey(selected.completedAt)) {
        completed = isToday ? new Date() : new Date(`${dayKey(date)}T12:00:00Z`)
      }
      if (!Number.isFinite(+completed) || completed > new Date()) {
        setSaveError('Дата обслуживания не может быть в будущем.')
        return
      }
      body.completedAt = completed.toISOString()
      if (key === 'oil') {
        const km = Number(mileage)
        if (!Number.isInteger(km) || km < 0) {
          setSaveError('Укажите пробег в километрах, без дробной части.')
          return
        }
        body.completedMileageKm = km
      }
    }
    setSaving(true)
    try {
      await ownerCarApi.updateMaintenance(token, carId, key, body)
      await finish()
    } catch (e) {
      setSaveError(apiErrorMessage(e, 'Не получилось сохранить изменения. Попробуйте ещё раз.'))
    } finally {
      setSaving(false)
    }
  }

  const completeToday = async () => {
    if (saving) return
    setSaveError('')
    setSaving(true)
    try {
      await ownerCarApi.completeMaintenance(token, carId, key, { cycleId: selected.cycleId })
      await finish()
    } catch (e) {
      setSaveError(apiErrorMessage(e, 'Не получилось отметить обслуживание. Попробуйте ещё раз.'))
    } finally {
      setSaving(false)
    }
  }

  const minDate = addsNewer ? new Date(selected.completedAt) : undefined
  const saveDisabled = (!date && !addsNewer) || (key === 'oil' && ((date && mileage === '') || oilInterval === ''))

  return (
    <View style={{ gap: 10 }} accessibilityLabel="Сроки обслуживания">
      {error ? (
        <Card style={{ padding: 14, gap: 8 }}>
          <ErrorText>{error}</ErrorText>
          <LinkButton title="Попробовать снова" onPress={load} />
        </Card>
      ) : !data ? (
        <Muted style={{ fontSize: 14 }}>Загружаем сроки обслуживания…</Muted>
      ) : (
        (data.items || []).map((item) => (
          <MaintenanceItem key={item.key} item={item} canEdit={data.canEdit} onOpen={() => open(item)} />
        ))
      )}

      <Sheet visible={Boolean(selected)} title={LABELS[key] || ''} closeDisabled={saving} onClose={() => setSelected(null)}>
        <Muted>{intervalLabel(selected)}.</Muted>
        {selected?.completedAt ? <Text style={{ fontSize: 15, color: colors.text }}>{lastServiceLabel(selected)}</Text> : null}
        {data?.canEdit ? (
          <>
            <View
              style={{ gap: 8, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }}
            >
              <Button title="Выполнено сегодня" variant="ghost" disabled={saving} onPress={completeToday} style={{ alignSelf: 'flex-start' }} />
              <Muted style={{ fontSize: 14 }}>
                Мы добавим в историю визит от сегодняшнего дня с пробегом {fmtInt(currentMileage)} км.
              </Muted>
            </View>
            {addsNewer ? (
              <Muted style={{ fontSize: 14 }}>
                Обслуживание было позже? Укажите дату, и мы добавим визит в историю. Визит сервиса можно изменить в истории
                автомобиля.
              </Muted>
            ) : null}
            <Field label={addsNewer ? 'Дата нового обслуживания' : 'Дата последнего обслуживания'}>
              <DateField
                value={date}
                onChange={setDate}
                onClear={() => setDate(null)}
                minimumDate={minDate}
                maximumDate={today}
                emptyDefault={today}
              />
            </Field>
            {key === 'oil' && date ? (
              <Field
                label="Пробег при замене масла, км"
                hint={
                  isToday
                    ? `По истории сейчас ${fmtInt(currentMileage)} км. Если на одометре больше, укажите актуальное значение, и мы обновим пробег автомобиля.`
                    : `Пробег на выбранную дату — не больше текущего (${fmtInt(currentMileage)} км).`
                }
              >
                <Input keyboardType="number-pad" value={mileage} onChangeText={(t) => setMileage(t.replace(/\D/g, ''))} />
              </Field>
            ) : null}
            {key === 'oil' ? (
              <Field label="Интервал замены масла, тыс. км" hint="Например: 5, 7,5 или 10.">
                <Input keyboardType="decimal-pad" value={oilInterval} onChangeText={setOilInterval} />
              </Field>
            ) : null}
            <ErrorText>{saveError}</ErrorText>
            <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'flex-end' }}>
              <Button title="Отмена" variant="ghost" disabled={saving} onPress={() => setSelected(null)} />
              <Button title="Сохранить" busy={saving} disabled={saveDisabled} onPress={save} />
            </View>
          </>
        ) : (
          <Muted>Изменять данные обслуживания может владелец автомобиля.</Muted>
        )}
      </Sheet>
    </View>
  )
}
