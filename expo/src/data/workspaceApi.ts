import type { CarRecord, Session } from '../domain/types'
import type { CrmClient, MaintenanceItem, Notice, Request, WishlistItem, WorkspaceCompany, WorkspaceProfile, WorkspaceRemote } from '../domain/workspace'
import { ApiError } from './api'
import { emptyCompany, maintenanceTitles } from './workspaceModel'

type Json = Record<string, unknown>
function object(value: unknown): Json {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError('Сервер вернул неполные данные. Сохранённая копия не изменена.')
  return value as Json
}
function array(value: unknown): unknown[] { if (!Array.isArray(value)) throw new ApiError('Сервер вернул неполный список. Сохранённая копия не изменена.'); return value }
function text(value: unknown): string { return typeof value === 'string' ? value : '' }
function num(value: unknown): number { return Number.isFinite(Number(value)) ? Number(value) : 0 }
function identifier(value: unknown): string { if ((typeof value !== 'string' && typeof value !== 'number') || String(value) === '') throw new ApiError('Запись не содержит идентификатор.'); return String(value) }
function optionalNumber(value: unknown): number | null { return value == null ? null : num(value) }

export function workspaceProfile(raw: unknown): WorkspaceProfile {
  const r = object(raw)
  return { name: text(r.name), email: text(r.email), phone: text(r.phone), city: text(r.garageCity ?? r.city), garagePrivate: r.garagePrivate !== false }
}
export function workspaceCompany(raw: unknown): WorkspaceCompany {
  const r = object(raw)
  return { ...emptyCompany(), name: text(r.name), businessType: text(r.businessType) || 'detailing', contactName: text(r.contactName), phone: text(r.phone), email: text(r.email), city: text(r.city), address: text(r.address), description: text(r.description), inn: text(r.inn), legalName: text(r.legalName), workingHours: text(r.workingHours), website: text(r.website), workOrderEnabled: r.workOrderEnabled === true, warrantyText: text(r.warrantyText), services: Array.isArray(r.servicesOffered) ? r.servicesOffered.filter((value): value is string => typeof value === 'string') : [] }
}
export function workspaceMaintenance(raw: unknown, now = Date.now()): MaintenanceItem[] {
  return array(object(raw).items).map(value => {
    const r = object(value), category = text(r.key)
    if (!category) throw new ApiError('Сервер вернул обслуживание без категории.')
    const completedAt = text(r.completedAt), dueAt = text(r.dueAt)
    const progress = Math.max(0, Math.min(1, num(r.remainingPercent) / 100))
    return { category, title: maintenanceTitles[category] || category, completedAt, completedMileageKm: num(r.completedMileageKm), intervalKm: optionalNumber(r.intervalKm), remainingKm: optionalNumber(r.remainingKm), remainingDays: dueAt && Number.isFinite(Date.parse(dueAt)) ? Math.max(0, Math.ceil((Date.parse(dueAt) - now) / 86400000)) : null, progress, status: !completedAt ? 'soon' : r.status === 'red' ? 'overdue' : r.status === 'yellow' ? 'soon' : 'ok' }
  })
}
export function workspaceWishlist(raw: unknown, carId: string): WishlistItem[] {
  return array(object(raw).items).map(value => { const r = object(value); return { id: identifier(r.id), carId, title: text(r.title), zone: text(r.zone) || 'other', note: text(r.note), completed: r.completed === true } })
}
export function workspaceNotices(raw: unknown): Notice[] {
  return array(object(raw).items).map(value => { const r = object(value); return { id: identifier(r.id), title: text(r.title), body: text(r.body), createdAt: text(r.createdAt), readAt: text(r.readAt) || null, kind: text(r.kind) } })
}
export function workspaceRequests(raw: unknown, session: Session, cars: CarRecord[]): Request[] {
  return array(raw).map(value => {
    const r = object(value)
    const incoming = session.role === 'owner' ? r.direction === 'detailing_to_owner' : r.direction !== 'detailing_to_owner'
    const car = cars.find(item => item.id === String(r.carId))
    return { id: identifier(r.id), title: incoming ? 'Запрос на подключение автомобиля' : 'Ваша заявка на подключение', description: session.role === 'partner' && text(r.ownerName) ? `Владелец: ${text(r.ownerName)}` : 'Заявка на доступ к истории автомобиля', carName: car ? `${car.make} ${car.model}` : 'Автомобиль', createdAt: text(r.createdAt), status: r.status === 'approved' || r.status === 'accepted' ? 'accepted' : r.status === 'rejected' ? 'rejected' : 'pending', direction: incoming ? 'incoming' : 'outgoing' }
  })
}
export function workspaceClients(raw: unknown): CrmClient[] {
  return array(object(raw).items).map(value => {
    const r = object(value), car = object(r.car), client = object(r.client), stats = object(r.stats)
    const last = r.lastVisit && typeof r.lastVisit === 'object' ? object(r.lastVisit) : {}
    return { id: identifier(r.id), carId: identifier(car.id), name: text(client.name), phone: text(client.phone), carName: `${text(car.make)} ${text(car.model)}`.trim(), lastVisitAt: text(last.at), mileageKm: num(car.mileageKm), visitsCount: num(stats.visitsCount), totalRub: typeof stats.totalRub === 'number' && Number.isFinite(stats.totalRub) ? stats.totalRub : null, note: text(client.note), discountPercent: num(client.discountPercent) }
  })
}

/** Current API GETs only; all mutations in Workspace are independent local drafts. */
export function createWorkspaceApi(baseUrl: string, fetcher: typeof fetch = fetch) {
  async function get(path: string, token: string, signal?: AbortSignal): Promise<unknown> {
    const controller = new AbortController()
    const abort = () => controller.abort()
    signal?.addEventListener('abort', abort, { once: true })
    if (signal?.aborted) controller.abort()
    const timeout = setTimeout(abort, 20000)
    try {
      const response = await fetcher(`${baseUrl.replace(/\/+$/, '')}/${path}`, { method: 'GET', signal: controller.signal, headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } })
      if (!response.ok) throw new ApiError(response.status === 401 ? 'Для обновления войдите снова. Локальные изменения сохранены.' : 'Не удалось обновить разделы. Показываем сохранённые данные.', response.status)
      try { return JSON.parse(await response.text()) } catch { throw new ApiError('Сервер вернул ответ в неподдерживаемом формате.') }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError('Нет связи с сервером. Локальные изменения сохранены.')
    } finally { clearTimeout(timeout); signal?.removeEventListener('abort', abort) }
  }
  return {
    async read(token: string, session: Session, cars: CarRecord[], signal?: AbortSignal): Promise<WorkspaceRemote> {
      const owner = session.role === 'owner'
      const [rawProfile, notices, requests, crm] = await Promise.all([
        get(owner ? 'owners/me' : 'me', token, signal), get('notifications', token, signal),
        get(owner ? 'owners/claims' : 'claims/inbox', token, signal), owner ? Promise.resolve(null) : get('detailings/crm/clients', token, signal),
      ])
      const profile = object(rawProfile)
      const account = owner ? profile.owner : profile.detailing
      const maintenanceByCar: Record<string, MaintenanceItem[]> = {}, wishlistByCar: Record<string, WishlistItem[]> = {}
      for (const car of cars) {
        const root = `${owner ? 'owners/cars' : 'cars'}/${encodeURIComponent(car.id)}`
        const [maintenance, wishlist] = await Promise.all([get(`${root}/maintenance`, token, signal), owner ? get(`${root}/wishlist`, token, signal) : Promise.resolve({ items: [] })])
        maintenanceByCar[car.id] = workspaceMaintenance(maintenance)
        wishlistByCar[car.id] = workspaceWishlist(wishlist, car.id)
      }
      return { profile: workspaceProfile(account), company: owner ? emptyCompany() : workspaceCompany(account), maintenanceByCar, wishlistByCar, notifications: workspaceNotices(notices), requests: workspaceRequests(requests, session, cars), clients: owner ? [] : workspaceClients(crm) }
    },
  }
}
