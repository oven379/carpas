import type { AccountRole, CarRecord, DocumentRecord, Session, ServiceItem, VisitRecord } from '../domain/types'

export const API_BASE_URL = String(process.env.EXPO_PUBLIC_API_BASE_URL || 'https://back.carpasss.ru/api').replace(/\/+$/, '')

type JsonRecord = Record<string, unknown>
type FetchLike = typeof fetch

export class ApiError extends Error {
  constructor(message: string, public readonly status = 0, public readonly reason = '') {
    super(message)
    this.name = 'ApiError'
  }
}

function record(value: unknown): JsonRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError('Сервер вернул неожиданные данные.')
  return value as JsonRecord
}

function text(value: unknown): string { return typeof value === 'string' ? value : '' }
function id(value: unknown): string {
  if ((typeof value !== 'string' && typeof value !== 'number') || String(value).trim() === '') {
    throw new ApiError('Не удалось определить идентификатор записи.')
  }
  return String(value)
}
function number(value: unknown, fallback = 0): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}
function services(value: unknown): ServiceItem[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is ServiceItem => typeof item === 'string' || (item !== null && typeof item === 'object' && !Array.isArray(item)))
}

export function normalizeCar(value: unknown): CarRecord {
  const r = record(value)
  return {
    id: id(r.id), make: text(r.make), model: text(r.model),
    year: r.year == null || r.year === '' ? null : number(r.year), mileageKm: number(r.mileageKm),
    plate: text(r.plate), plateRegion: text(r.plateRegion), color: text(r.color), hero: text(r.hero), vin: text(r.vin),
  }
}

export function normalizeVisit(value: unknown): VisitRecord {
  const r = record(value)
  return {
    id: id(r.id), title: text(r.title), type: text(r.type) || 'visit', at: text(r.at), mileageKm: number(r.mileageKm),
    services: services(r.services), maintenanceServices: services(r.maintenanceServices), note: text(r.note),
    isDraft: r.isDraft === true || r.isDraft === 1, source: text(r.source) || 'service',
  }
}

export function normalizeDocument(value: unknown): DocumentRecord {
  const r = record(value)
  return { id: id(r.id), title: text(r.title) || 'Документ', kind: text(r.kind) || 'photo', url: text(r.url) }
}

function list<T>(value: unknown, normalize: (item: unknown) => T): T[] {
  if (!Array.isArray(value)) throw new ApiError('Сервер вернул неполный список. Сохранённые данные не изменены.')
  return value.map(normalize)
}

function errorMessage(status: number, body: unknown): { message: string; reason: string } {
  const r = body && typeof body === 'object' ? body as JsonRecord : {}
  const reason = text(r.reason)
  if (reason === 'bad_password') return { reason, message: 'Неверный пароль для этой почты.' }
  if (reason === 'not_found') return { reason, message: 'Аккаунт с такой почтой не найден. Проверьте выбранную роль.' }
  if (reason === 'pending_verification') return { reason, message: 'Аккаунт партнёра ещё на проверке.' }
  if (status === 401) return { reason, message: 'Сессия истекла. Войдите снова; локальные черновики сохранены.' }
  if (status === 403) return { reason, message: 'Нет доступа к этим данным.' }
  if (status === 404) return { reason, message: 'Запись больше недоступна на сервере.' }
  if (status === 429) return { reason, message: 'Слишком много попыток. Попробуйте позже.' }
  if (status >= 500) return { reason, message: 'Сервер временно недоступен. Сохранённые данные остаются на устройстве.' }
  return { reason, message: text(r.message).slice(0, 250) || `Не удалось выполнить запрос (${status}).` }
}

/** Only explicit login and read endpoints are exposed. No generic mutation/replay API. */
export function createCarpasApi(baseUrl = API_BASE_URL, fetcher: FetchLike = fetch) {
  const base = baseUrl.replace(/\/+$/, '')

  async function request(path: string, token?: string, body?: { email: string; password: string }, signal?: AbortSignal): Promise<unknown> {
    const controller = new AbortController()
    const abort = () => controller.abort()
    signal?.addEventListener('abort', abort, { once: true })
    if (signal?.aborted) controller.abort()
    const timeout = setTimeout(abort, 20000)
    try {
      const response = await fetcher(`${base}/${path}`, {
        method: body ? 'POST' : 'GET', signal: controller.signal,
        headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      })
      const raw = await response.text()
      let parsed: unknown = null
      try { parsed = raw ? JSON.parse(raw) : null } catch {
        if (response.ok) throw new ApiError('Сервер вернул ответ в неподдерживаемом формате.', response.status)
      }
      if (!response.ok) {
        const detail = errorMessage(response.status, parsed)
        throw new ApiError(detail.message, response.status, detail.reason)
      }
      return parsed
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(controller.signal.aborted ? 'Время ожидания истекло. Сохранённые данные не изменены.' : 'Нет связи с сервером. Данные и черновики сохранены на устройстве.')
    } finally {
      clearTimeout(timeout)
      signal?.removeEventListener('abort', abort)
    }
  }

  async function identify(token: string, role: AccountRole, signal?: AbortSignal): Promise<Session> {
    if (role === 'owner') {
      // Confirm the role first. /user is raw Eloquent JSON: retain only the stable id.
      const profile = record(record(await request('owners/me', token, undefined, signal)).owner)
      const rawUser = record(await request('user', token, undefined, signal))
      const email = text(profile.email).trim().toLowerCase()
      if (!email || text(rawUser.email).trim().toLowerCase() !== email) throw new ApiError('Не удалось подтвердить аккаунт владельца.')
      return { role, accountId: id(rawUser.id), email, name: text(profile.name) }
    }
    const profile = record(record(await request('me', token, undefined, signal)).detailing)
    const email = text(profile.email).trim().toLowerCase()
    if (!email) throw new ApiError('Не удалось подтвердить аккаунт партнёра.')
    return { role, accountId: id(profile.id), email, name: text(profile.name) }
  }

  return {
    identify,
    async login(email: string, password: string, role: AccountRole, signal?: AbortSignal) {
      const path = role === 'owner' ? 'owners/login' : 'detailings/login'
      const result = record(await request(path, undefined, { email: email.trim().toLowerCase(), password }, signal))
      if (result.ok !== true || !text(result.token)) {
        const detail = errorMessage(422, result)
        throw new ApiError(detail.message, 422, detail.reason)
      }
      const token = text(result.token)
      return { session: await identify(token, role, signal), token }
    },
    async cars(token: string, role: AccountRole, signal?: AbortSignal) {
      return list(await request(role === 'owner' ? 'owners/cars' : 'cars', token, undefined, signal), normalizeCar)
    },
    async events(token: string, role: AccountRole, carId: string, signal?: AbortSignal) {
      return list(await request(`${role === 'owner' ? 'owners/cars' : 'cars'}/${encodeURIComponent(carId)}/events`, token, undefined, signal), normalizeVisit)
    },
    async documents(token: string, role: AccountRole, carId: string, signal?: AbortSignal) {
      return list(await request(`${role === 'owner' ? 'owners/cars' : 'cars'}/${encodeURIComponent(carId)}/docs`, token, undefined, signal), normalizeDocument)
    },
  }
}
