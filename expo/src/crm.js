/** Логика списка клиентов CRM — та же, что в `DetailingClientsPage` сайта. */
import { comparablePhoneDigitsRu, fmtPlateFull, normVin } from './shared'

const FROM = '/detailing/clients'
const DAY = 24 * 60 * 60 * 1000

export function vehicleName(c) {
  return [c?.make, c?.model].filter(Boolean).join(' ').trim() || 'Автомобиль'
}

function carTitle(row) {
  const name = [row?.car?.make, row?.car?.model].filter(Boolean).join(' ').trim()
  if (row?.isFormerCar) return name ? `Раньше: ${name}` : 'Без авто'
  return name || 'Автомобиль'
}

/** «BMW X5 и ещё 1». */
export function crmRowCarsSummary(row) {
  const more = (row?.cars?.length || 0) - 1
  return more > 0 ? `${carTitle(row)} и ещё ${more}` : carTitle(row)
}

export function clientName(row) {
  return String(row?.client?.name || row?.client?.email || row?.client?.phone || 'Клиент').trim()
}

/** Авто, которое можно открыть: само авто строки или первое доступное из нескольких. */
export function crmAccessibleCar(row) {
  if (row?.isFormerCar) return null
  if (row?.carAccessible) return row.car
  return row?.cars?.find((car) => car.accessible) || null
}

/** Главное действие с клиентом: новый визит, добавить авто или запросить доступ (страницы сайта). */
export function crmRowAction(row) {
  const q = new URLSearchParams({ from: FROM })
  if (row?.isFormerCar) {
    const { name, phone, email } = row.client || {}
    if (name) q.set('clientName', name)
    if (phone) q.set('clientPhone', phone)
    if (email) q.set('clientEmail', email)
    return { label: 'Добавить авто', path: `/create?${q}` }
  }
  if (!row?.carAccessible) {
    if (row?.car?.vin) q.set('vin', row.car.vin)
    return { label: 'Запросить доступ к авто', path: `/create?${q}` }
  }
  q.set('new', '1')
  return { label: 'Новый визит', path: `/car/${encodeURIComponent(row.car.id)}/history?${q}` }
}

function rowCars(row) {
  return [row?.car, ...(row?.cars || []), ...(row?.formerCars || [])].filter(Boolean)
}

export function matchesCrmQuery(row, query) {
  const q = String(query || '').trim().toLowerCase()
  if (!q) return true
  const cl = row?.client || {}
  const text = [
    cl.name,
    cl.phone,
    cl.email,
    ...rowCars(row).flatMap((c) => [c.make, c.model, c.vin, c.plate, c.plateRegion, fmtPlateFull(c.plate, c.plateRegion)]),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  if (text.includes(q)) return true
  const phone = comparablePhoneDigitsRu(q)
  if (phone.length >= 3) {
    const c = row?.car || {}
    if ([cl.phone, c.clientPhone, c.ownerPhone, c.ownerAccountPhone].map(comparablePhoneDigitsRu).some((x) => x.includes(phone))) return true
  }
  const vin = normVin(q)
  return Boolean(vin && rowCars(row).some((c) => normVin(c.vin).includes(vin)))
}

const lastVisitTime = (row) => {
  const t = Date.parse(row?.lastVisit?.at || '')
  return Number.isFinite(t) ? t : 0
}
const updatedTime = (row) => {
  const t = Date.parse(row?.updatedAt || '')
  return Number.isFinite(t) ? t : 0
}
const startOfDay = () => {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

export function matchesCrmFilter(row, filter, staleDays) {
  const t = lastVisitTime(row)
  if (filter === 'today') return Boolean(t) && t >= startOfDay() && t < startOfDay() + DAY
  if (filter === 'stale') return Boolean(t) && t < startOfDay() - staleDays * DAY
  if (filter === 'nocar') return Boolean(row?.isFormerCar)
  return true
}

export function sortCrmRows(a, b) {
  return lastVisitTime(b) - lastVisitTime(a) || updatedTime(b) - updatedTime(a)
}

/** Действие строки как маршрут приложения: «Новый визит» — нативная форма, остальное — страница сайта. */
export function crmActionTarget(action) {
  const m = /^\/car\/([^/?]+)\/history\?(.*)$/.exec(action?.path || '')
  if (m && new URLSearchParams(m[2]).get('new') === '1') {
    return { pathname: '/visit/new', params: { carId: decodeURIComponent(m[1]) } }
  }
  return createHrefFor(action?.path) || { pathname: '/web', params: { path: action.path } }
}

/** `/create?vin=…&clientName=…` сайта — нативная форма авто с теми же параметрами. */
export function createHrefFor(path) {
  const [clean, query = ''] = String(path || '').split('?')
  if (clean !== '/create') return null
  const q = new URLSearchParams(query)
  const params = {}
  for (const key of ['vin', 'clientName', 'clientPhone', 'clientEmail']) if (q.get(key)) params[key] = q.get(key)
  return { pathname: '/car-form', params }
}

/** Старые ключи услуг демо-данных — подписью, как на сайте. */
export const LEGACY_SERVICE_LABELS = { ceramic: 'Керамика', wash: 'Мойка', polish: 'Полировка', oil: 'Замена масла', filters: 'Замена фильтров' }
export const serviceLabel = (s) => LEGACY_SERVICE_LABELS[s] || s
