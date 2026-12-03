import { maintenanceDisplayPercent, maintenanceDisplayStatus } from '../lib/maintenanceProgress.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Field, Input } from './components.jsx'
import { useRepo } from './useRepo.js'
import { useVisibleAutoRefresh } from './useVisibleAutoRefresh.js'
import { formatHttpErrorMessage } from '../api/http.js'
import { fmtInt } from '../lib/format.js'

const LABELS = { oil: 'Замена масла / ТО', inspection: 'Тех. осмотр', wash: 'Мойка / Детейлинг' }
const INTERVALS = { inspection: 'Раз в 3 месяца', wash: 'Раз в 14 дней' }

function intervalLabel(item) {
  if (item?.key !== 'oil') return INTERVALS[item?.key] || ''
  return `Каждые ${fmtInt(item.intervalKm ?? 7500)} км`
}

function remainingLabel(item) {
  const days = Math.max(0, Math.ceil((Date.parse(item.dueAt) - Date.now()) / 86400000))
  if (item.key === 'oil' && item.remainingKm != null) {
    const km = Math.max(0, item.remainingKm)
    return `До замены: ${fmtInt(km)} км`
  }
  return days > 0 ? `Осталось ${fmtInt(days)} дн.` : 'Срок обслуживания наступил'
}

function localDate(value) {
  const date = new Date(value)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function CarMaintenance({ carId, mileageKm, onSaved }) {
  const repo = useRepo()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [date, setDate] = useState('')
  const [mileage, setMileage] = useState('')
  const [saveError, setSaveError] = useState('')
  const [oilIntervalThousands, setOilIntervalThousands] = useState('7.5')
  const [saving, setSaving] = useState(false)
  const dialog = useRef(null)
  const generation = useRef(0)
  const mounted = useRef(false)

  const load = useCallback(async () => {
    const request = ++generation.current
    try {
      const result = await repo.getCarMaintenance(carId)
      if (!mounted.current || request !== generation.current) return
      setData(result)
      setError('')
    } catch (failure) {
      if (mounted.current && request === generation.current) setError(formatHttpErrorMessage(failure, 'Не удалось загрузить обслуживание.'))
    }
  }, [carId, repo])

  useEffect(() => {
    mounted.current = true
    setData(null)
    dialog.current?.close()
    void load()
    const requests = generation
    const lifecycle = mounted
    return () => {
      lifecycle.current = false
      requests.current++
    }
  }, [load])
  useVisibleAutoRefresh(load, { intervalMs: 60_000 })

  const currentMileage = Math.max(Number(data?.currentMileageKm) || 0, Number(mileageKm) || 0)
  const selectedKey = selected?.key
  const items = (data?.items || []).map((item) => ({ ...item, displayPercent: maintenanceDisplayPercent(item) }))
  const open = (item) => {
    setSelected(item)
    setDate(item.completedAt ? localDate(item.completedAt) : '')
    setMileage(item.completedMileageKm != null ? String(item.completedMileageKm) : item.key === 'oil' ? '' : String(currentMileage))
    setSaveError('')
    setOilIntervalThousands(String((item.intervalKm ?? 7500) / 1000))
    dialog.current?.showModal()
  }
  const save = async () => {
    if (saving) return
    setSaveError('')
    const intervalKm = Math.round(Number(oilIntervalThousands) * 1000)
    if (selectedKey === 'oil' && (!Number.isFinite(intervalKm) || intervalKm < 1000 || intervalKm > 100000)) {
      setSaveError('Укажите интервал замены от 1 до 100 тыс. км.')
      return
    }
    setSaving(true)
    try {
      let completedDate = selected.completedAt ? new Date(selected.completedAt) : new Date(NaN)
      if (!selected.completedAt || date !== localDate(selected.completedAt)) {
        completedDate = date === localDate(new Date()) ? new Date() : new Date(`${date}T12:00:00Z`)
      }
      const completedMileageKm = Number(mileage)
      if (!Number.isFinite(+completedDate) || completedDate > new Date() || !Number.isInteger(completedMileageKm) || completedMileageKm < 0 || completedMileageKm > currentMileage) {
        setSaveError('Укажите прошедшую дату и пробег не больше текущего.')
        return
      }
      const completedAt = completedDate.toISOString()
      const body = { completedAt, completedMileageKm, cycleId: selected.cycleId, ...(selectedKey === 'oil' ? { intervalKm } : {}) }
      await repo.updateCarMaintenance(carId, selectedKey, body)
      if (!mounted.current) return
      await load()
      dialog.current?.close()
      onSaved?.()
    } catch (failure) {
      if (!mounted.current) return
      setSaveError(formatHttpErrorMessage(failure, 'Не удалось сохранить обслуживание.'))
    } finally {
      if (mounted.current) setSaving(false)
    }
  }

  return (
    <div className="carMaintenance" aria-label="Сроки обслуживания">
      {error ? (
        <div className="carMaintenance__error" role="status">
          <span>{error}</span>
          <button type="button" className="link" onClick={load}>Повторить</button>
        </div>
      ) : !data ? <p className="muted small" role="status">Загрузка обслуживания…</p> : (
        <div className="carMaintenance__grid">
          {items.map((item) => !item.completedAt ? (
            <div key={item.key} className="carMaintenance__item carMaintenance__item--empty">
              <span className="carMaintenance__label"><span>{LABELS[item.key]}</span></span>
              <span className="muted small">Нет данных об обслуживании</span>
              {data.canEdit ? <button type="button" className="carMaintenance__emptyAction" aria-label={`Указать информацию: ${LABELS[item.key]}`} onClick={() => open(item)}>Указать информацию</button> : <span className="muted small">Информацию указывает владелец</span>}
            </div>
          ) : (
            <button
              key={item.key}
              className="carMaintenance__item"
              type="button"
              data-status={maintenanceDisplayStatus(item.displayPercent)}
              aria-label={`${LABELS[item.key]} — осталось ${item.displayPercent}%${item.key === 'oil' ? ' по пробегу' : ''}`}
              aria-haspopup="dialog"
              onClick={() => open(item)}
            >
              <span className="carMaintenance__label"><span>{LABELS[item.key]}</span><strong>{item.displayPercent?.toLocaleString('ru-RU')}%</strong></span>
              <span role="progressbar" aria-label={LABELS[item.key]} aria-valuenow={item.displayPercent} aria-valuetext={`${item.displayPercent}%${item.key === 'oil' ? ' по пробегу' : ''}`} aria-valuemin={0} aria-valuemax={100} className="carMaintenance__track">
                <span style={{ width: `${item.displayPercent}%` }} />
              </span>
              <span className="carMaintenance__remaining">{remainingLabel(item)}</span>
              <span className="carMaintenance__interval">{intervalLabel(item)}</span>
            </button>
          ))}
        </div>
      )}
      <dialog className="carMaintenanceDialog" ref={dialog} aria-labelledby="maintenance-dialog-title">
        <div className="carMaintenanceDialog__body">
          <div className="row spread gap">
            <h2 className="h2" id="maintenance-dialog-title">{LABELS[selectedKey]}</h2>
            <button type="button" className="carMaintenanceDialog__close" aria-label="Закрыть обслуживание" onClick={() => dialog.current.close()}>×</button>
          </div>
          <p className="muted small">{intervalLabel(selected)}.</p>
          {data?.canEdit ? (
            <>
              <Field label="Дата последнего обслуживания">
                <Input type="date" className="input" value={date} max={localDate(new Date())} onChange={(event) => setDate(event.target.value)} />
              </Field>
              {selectedKey === 'oil' ? (
                <Field insetLabel label="Пробег при замене масла, км">
                  <Input className="input" type="number" min="0" max={currentMileage} value={mileage} onChange={(event) => setMileage(event.target.value)} />
                </Field>
              ) : null}
              {selectedKey === 'oil' ? (
                <Field insetLabel label="Интервал замены масла, тыс. км" hint="Например: 5, 7,5 или 10.">
                  <Input className="input" type="number" min="1" max="100" step="0.5" value={oilIntervalThousands} onChange={(event) => setOilIntervalThousands(event.target.value)} />
                </Field>
              ) : null}
              {saveError ? <p className="field__error" role="alert">{saveError}</p> : null}
              <div className="formActions">
                <Button className="btn" variant="ghost" disabled={saving} onClick={() => dialog.current?.close()}>Отмена</Button>
                <Button className="btn" disabled={saving || !date || (selectedKey === 'oil' && (mileage === '' || oilIntervalThousands === ''))} onClick={save}>Сохранить</Button>
              </div>
            </>
          ) : <p className="muted small">Настройки обслуживания меняет владелец автомобиля.</p>}
        </div>
      </dialog>
    </div>
  )
}
