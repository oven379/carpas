import { maintenanceDisplayPercent, maintenanceDisplayStatus } from '../lib/maintenanceProgress.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Field, Input } from './components.jsx'
import { useRepo } from './useRepo.js'
import { useVisibleAutoRefresh } from './useVisibleAutoRefresh.js'
import { formatHttpErrorMessage } from '../api/http.js'
import { fmtDate, fmtInt } from '../lib/format.js'

const LABELS = { oil: 'Замена масла / ТО', inspection: 'Тех. осмотр', wash: 'Мойка / Детейлинг' }
const INTERVALS = { inspection: 'Каждые 3 месяца', wash: 'Каждые 14 дней' }

function intervalLabel(item) {
  if (item?.key !== 'oil') return INTERVALS[item?.key] || ''
  return `Каждые ${fmtInt(item.intervalKm ?? 7500)} км`
}

// Срок вышел: советуем пройти обслуживание или обновить данные, если оно уже было.
const DUE_ADVICE = {
  oil: 'Пришло время заменить масло. Если замена уже позади, можете обновить данные',
  inspection: 'Пришло время техосмотра. Если он уже позади, можете обновить данные',
  wash: 'Пришло время для мойки. Если она уже позади, можете обновить данные',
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
      if (mounted.current && request === generation.current) setError(formatHttpErrorMessage(failure, 'Не получилось загрузить сроки обслуживания.'))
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

  // Границы пробега проверяет сервер по истории; здесь — его же текущий пробег, а не значение карточки.
  const currentMileage = Number(data?.currentMileageKm ?? mileageKm) || 0
  const selectedKey = selected?.key
  // Последнее обслуживание записано визитом сервиса: его не правим, а добавляем более позднее.
  const addsNewer = Boolean(selected?.completedAt && !selected?.editable)
  const today = localDate(new Date())
  const items = (data?.items || []).map((item) => ({ ...item, displayPercent: maintenanceDisplayPercent(item) }))
  const open = (item) => {
    const keepsVisit = Boolean(item.completedAt && item.editable)
    setSelected(item)
    setDate(keepsVisit ? localDate(item.completedAt) : '')
    setMileage(keepsVisit && item.completedMileageKm != null ? String(item.completedMileageKm) : '')
    setSaveError('')
    setOilIntervalThousands(String((item.intervalKm ?? 7500) / 1000))
    dialog.current?.showModal()
  }
  const save = async () => {
    if (saving) return
    setSaveError('')
    const intervalKm = Math.round(Number(oilIntervalThousands) * 1000)
    if (selectedKey === 'oil' && (!Number.isFinite(intervalKm) || intervalKm < 1000 || intervalKm > 100000)) {
      setSaveError('Интервал замены — от 1 до 100 тыс. км.')
      return
    }
    const body = { cycleId: selected.cycleId, ...(selectedKey === 'oil' ? { intervalKm } : {}) }
    if (date) {
      let completedDate = new Date(selected.completedAt)
      if (!selected.editable || date !== localDate(selected.completedAt)) {
        completedDate = date === today ? new Date() : new Date(`${date}T12:00:00Z`)
      }
      if (!Number.isFinite(+completedDate) || completedDate > new Date()) {
        setSaveError('Дата обслуживания не может быть в будущем.')
        return
      }
      body.completedAt = completedDate.toISOString()
      if (selectedKey === 'oil') {
        const completedMileageKm = Number(mileage)
        if (!Number.isInteger(completedMileageKm) || completedMileageKm < 0) {
          setSaveError('Укажите пробег в километрах, без дробной части.')
          return
        }
        body.completedMileageKm = completedMileageKm
      }
    }
    setSaving(true)
    try {
      await repo.updateCarMaintenance(carId, selectedKey, body)
      if (!mounted.current) return
      await load()
      dialog.current?.close()
      onSaved?.()
    } catch (failure) {
      if (!mounted.current) return
      setSaveError(formatHttpErrorMessage(failure, 'Не получилось сохранить изменения. Попробуйте ещё раз.'))
    } finally {
      if (mounted.current) setSaving(false)
    }
  }

  const completeToday = async () => {
    if (saving) return
    setSaveError('')
    setSaving(true)
    try {
      await repo.completeCarMaintenance(carId, selectedKey, { cycleId: selected.cycleId })
      if (!mounted.current) return
      await load()
      dialog.current?.close()
      onSaved?.()
    } catch (failure) {
      if (!mounted.current) return
      setSaveError(formatHttpErrorMessage(failure, 'Не получилось отметить обслуживание. Попробуйте ещё раз.'))
    } finally {
      if (mounted.current) setSaving(false)
    }
  }

  return (
    <div className="carMaintenance" aria-label="Сроки обслуживания">
      {error ? (
        <div className="carMaintenance__error" role="status">
          <span>{error}</span>
          <button type="button" className="link" onClick={load}>Попробовать снова</button>
        </div>
      ) : !data ? <p className="muted small" role="status">Загружаем сроки обслуживания…</p> : (
        <div className="carMaintenance__grid">
          {items.map((item) => !item.completedAt ? (
            <div key={item.key} className="carMaintenance__item carMaintenance__item--empty">
              <span className="carMaintenance__label"><span>{LABELS[item.key]}</span></span>
              <span className="muted small">Данных пока нет</span>
              {data.canEdit ? <button type="button" className="carMaintenance__emptyAction" aria-label={`Добавить данные: ${LABELS[item.key]}`} onClick={() => open(item)}>Добавить данные</button> : <span className="muted small">Данные добавляет владелец автомобиля</span>}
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
          {selected?.completedAt ? <p className="small">{lastServiceLabel(selected)}</p> : null}
          {data?.canEdit ? (
            <>
              <div className="carMaintenanceDialog__quick">
                <Button className="btn" variant="ghost" disabled={saving} onClick={completeToday}>Выполнено сегодня</Button>
                <span className="muted small">Мы добавим в историю визит от сегодняшнего дня с пробегом {fmtInt(currentMileage)} км.</span>
              </div>
              {addsNewer ? <p className="muted small">Обслуживание было позже? Укажите дату, и мы добавим визит в историю. Визит сервиса можно изменить в истории автомобиля.</p> : null}
              <Field label={addsNewer ? 'Дата нового обслуживания' : 'Дата последнего обслуживания'}>
                <Input type="date" className="input" value={date} min={addsNewer ? localDate(selected.completedAt) : undefined} max={today} onChange={(event) => setDate(event.target.value)} />
              </Field>
              {selectedKey === 'oil' && date ? (
                <Field
                  insetLabel
                  label="Пробег при замене масла, км"
                  hint={date === today
                    ? `По истории сейчас ${fmtInt(currentMileage)} км. Если на одометре больше, укажите актуальное значение, и мы обновим пробег автомобиля.`
                    : `Пробег на выбранную дату — не больше текущего (${fmtInt(currentMileage)} км).`}
                >
                  <Input className="input" type="number" min="0" max={date === today ? undefined : currentMileage} value={mileage} onChange={(event) => setMileage(event.target.value)} />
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
                <Button className="btn" disabled={saving || (!date && !addsNewer) || (selectedKey === 'oil' && ((date && mileage === '') || oilIntervalThousands === ''))} onClick={save}>Сохранить</Button>
              </div>
            </>
          ) : <p className="muted small">Изменять данные обслуживания может владелец автомобиля.</p>}
        </div>
      </dialog>
    </div>
  )
}
