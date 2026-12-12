/**
 * Единая логика пробега (как в backend CarMileageSync).
 * Пробег авто = max(карточка, финальные визиты). Пробег визита проверяется по датам:
 * не меньше визитов до его даты и не больше визитов после.
 */

export function parseEventMileageKm(raw) {
  if (raw == null || raw === '') return 0
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0
}

/**
 * Пробег для отображения в списках и на карточке: max(карточка, все финальные визиты).
 */
export function resolveEffectiveMileageKm(car, events) {
  return resolveMinMileageKmForVisitForm(car, events, null)
}

/**
 * Минимально допустимый пробег в форме визита.
 * @param {object|null} car
 * @param {Array} events — события карточки (как в state HistoryPage)
 * @param {string|null|undefined} editingEventId — id редактируемого визита или null для нового
 */
export function resolveMinMileageKmForVisitForm(car, events, editingEventId) {
  const carKm = parseEventMileageKm(car?.mileageKm)
  const finalized = (events || []).filter((e) => e && !e.isDraft)
  let maxOther = 0
  for (const e of finalized) {
    if (editingEventId != null && String(e.id) === String(editingEventId)) continue
    const mk = parseEventMileageKm(e.mileageKm)
    if (mk > maxOther) maxOther = mk
  }
  let selfKm = 0
  if (editingEventId != null) {
    const self = finalized.find((e) => String(e.id) === String(editingEventId))
    selfKm = self ? parseEventMileageKm(self.mileageKm) : 0
  }
  return Math.max(carKm, maxOther, selfKm)
}

/** Наибольший пробег среди финальных визитов: ниже него ручной пробег в карточке не опустить. */
export function resolveMaxVisitMileageKm(events) {
  return (events || []).filter((e) => e && !e.isDraft).reduce((m, e) => Math.max(m, parseEventMileageKm(e.mileageKm)), 0)
}

/**
 * Допустимый пробег визита на дату.
 * @returns {{ min: number, max: number | null }}
 */
export function resolveVisitMileageRange(events, at, editingEventId) {
  const t = Date.parse(at || '') || Date.now()
  let min = 0
  let max = null
  for (const e of events || []) {
    if (!e || e.isDraft) continue
    if (editingEventId != null && String(e.id) === String(editingEventId)) continue
    const km = parseEventMileageKm(e.mileageKm)
    const et = Date.parse(e.at || '')
    if (!km || !Number.isFinite(et)) continue
    if (et < t) min = Math.max(min, km)
    else if (et > t) max = max == null ? km : Math.min(max, km)
  }
  return { min, max }
}

/** Текст ошибки или '' — пробег подходит. */
export function visitMileageError(km, range) {
  const { min = 0, max = null } = range || {}
  if (km >= min && (max == null || km <= max)) return ''
  const fmt = (n) => n.toLocaleString('ru-RU')
  const span = max == null ? `не меньше ${fmt(min)} км` : `от ${fmt(min)} до ${fmt(max)} км`
  return `Пробег на эту дату — ${span}: по записям до и после неё.`
}

export function visitMileageHint(range) {
  const { min = 0, max = null } = range || {}
  if (max != null) return `От ${min.toLocaleString('ru-RU')} до ${max.toLocaleString('ru-RU')} км`
  return min ? `Минимум ${min.toLocaleString('ru-RU')} км` : undefined
}
