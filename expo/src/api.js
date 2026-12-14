import { apiBaseUrl, apiOrigin } from './config'

export { apiBaseUrl }

const TIMEOUT_MS = 45000

async function json(path, { method = 'GET', body, token } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  let res
  let text
  try {
    res = await fetch(`${apiBaseUrl()}/${String(path).replace(/^\/+/, '')}`, {
      method,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body == null ? undefined : JSON.stringify(body),
    })
    text = await res.text()
  } catch (e) {
    const err = new Error('network')
    err.status = 0
    err.cause = e
    throw err
  } finally {
    clearTimeout(timer)
  }
  let parsed = null
  try {
    parsed = text ? JSON.parse(text) : null
  } catch {
    parsed = null
  }
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status}`)
    err.status = res.status
    err.body = parsed
    throw err
  }
  return parsed
}

export async function pushSettings() {
  return json('push/settings')
}

export async function registerOwnerPushToken(ownerToken, token) {
  return json('owners/me/device-push-token', {
    method: 'POST',
    token: ownerToken,
    body: { token, platform: 'expo' },
  })
}

/** Отвязать устройство: `role` — 'owners' или 'detailings'. */
export function unregisterPushToken(role, authToken, token) {
  return json(`${role}/me/device-push-token`, { method: 'DELETE', token: authToken, body: { token } })
}

export async function registerDetailingPushToken(detailingToken, token) {
  return json('detailings/me/device-push-token', {
    method: 'POST',
    token: detailingToken,
    body: { token, platform: 'expo' },
  })
}

export async function fetchOwnerMe(ownerToken) {
  const res = await json('owners/me', { token: ownerToken })
  return res?.owner || null
}

/** Авто владельца; `mileageKm` уже учитывает визиты (CarMileageSync на бэкенде). */
export async function fetchOwnerCars(ownerToken) {
  const res = await json('owners/cars', { token: ownerToken })
  const list = Array.isArray(res) ? res : []
  const seen = new Set()
  return list.filter((car) => {
    const id = String(car?.id ?? '')
    if (!id || seen.has(id)) return false
    seen.add(id)
    return true
  })
}

/** Ответ владельца на заявку сервиса: `approved` | `rejected`. */
export function reviewOwnerClaim(ownerToken, id, status) {
  return json(`owners/claims/${encodeURIComponent(String(id))}`, { method: 'PATCH', token: ownerToken, body: { status } })
}

export async function fetchOwnerClaims(ownerToken) {
  const res = await json('owners/claims', { token: ownerToken })
  return Array.isArray(res) ? res : []
}

const carPath = (carId) => `owners/cars/${encodeURIComponent(String(carId))}`

/** Гараж владельца: добавление, правка и удаление авто — как `CarEditPage` сайта. */
export const ownerGarageApi = {
  /** `{ status: 'not_found' | 'orphan' | 'claimed', car? }` — есть ли машина с этим VIN в КарПас. */
  lookupForAdd: (token, vin) => json(`owners/cars/lookup-for-add?vin=${encodeURIComponent(vin)}`, { token }),
  attachExisting: (token, carId) => json('owners/cars/attach-existing', { method: 'POST', body: { carId }, token }),
  searchByPlate: (token, plate, plateRegion) =>
    json(
      `owners/cars/search-by-plate?plate=${encodeURIComponent(plate)}&plateRegion=${encodeURIComponent(plateRegion)}`,
      { token },
    ),
  create: (token, body) => json('owners/cars', { method: 'POST', body, token }),
  update: (token, carId, body) => json(carPath(carId), { method: 'PATCH', body, token }),
  remove: (token, carId) => json(carPath(carId), { method: 'DELETE', token }),
}

export const ownerCarApi = {
  get: (token, carId) => json(carPath(carId), { token }),
  events: (token, carId) => json(`${carPath(carId)}/events`, { token }).then((r) => (Array.isArray(r) ? r : [])),
  docs: (token, carId) => json(`${carPath(carId)}/docs`, { token }).then((r) => (Array.isArray(r) ? r : [])),
  maintenance: (token, carId) => json(`${carPath(carId)}/maintenance`, { token }),
  updateMaintenance: (token, carId, key, body) =>
    json(`${carPath(carId)}/maintenance/${encodeURIComponent(key)}`, { method: 'PATCH', body, token }),
  completeMaintenance: (token, carId, key, body) =>
    json(`${carPath(carId)}/maintenance/${encodeURIComponent(key)}/complete`, { method: 'POST', body, token }),
  wishlist: (token, carId) => json(`${carPath(carId)}/wishlist`, { token }),
  createWish: (token, carId, body) => json(`${carPath(carId)}/wishlist`, { method: 'POST', body, token }),
  completeWish: (token, carId, id) =>
    json(`${carPath(carId)}/wishlist/${encodeURIComponent(id)}`, { method: 'PATCH', body: { completed: true }, token }),
  shares: (token, carId) => json(`${carPath(carId)}/shares`, { token }).then((r) => (Array.isArray(r) ? r : [])),
  createShare: (token, carId) => json(`${carPath(carId)}/shares`, { method: 'POST', body: {}, token }),
  revokeShare: (token, shareToken) =>
    json(`owners/shares/${encodeURIComponent(shareToken)}`, { method: 'DELETE', token }),
  createQr: (token, carId) => json(`${carPath(carId)}/qr`, { method: 'POST', body: {}, token }),
  createEvent: (token, carId, body) => json(`${carPath(carId)}/events`, { method: 'POST', body, token }),
  updateEvent: (token, carId, eventId, body) =>
    json(`${carPath(carId)}/events/${encodeURIComponent(eventId)}`, { method: 'PATCH', body, token }),
  /** Документ или фото визита: `url` — data URL, сервер сам кладёт файл в хранилище. */
  createDoc: (token, carId, body) => json(`${carPath(carId)}/docs`, { method: 'POST', body, token }),
  deleteEvent: (token, carId, eventId) =>
    json(`${carPath(carId)}/events/${encodeURIComponent(eventId)}`, { method: 'DELETE', token }),
  deleteDoc: (token, docId) => json(`owners/docs/${encodeURIComponent(docId)}`, { method: 'DELETE', token }),
  /** «Записаться» из визита сервиса: заявка уходит в этот сервис. */
  bookService: (token, carId, eventId) =>
    json('owners/service-booking-requests', {
      method: 'POST',
      body: { carId: String(carId), eventId: String(eventId) },
      token,
    }),
}

/** Текст ошибки API для пользователя (сообщение Laravel или первая ошибка валидации). */
const serviceCarPath = (carId) => `cars/${encodeURIComponent(String(carId))}`
const asList = (r) => (Array.isArray(r) ? r : [])

/** Те же действия с авто, что у `ownerCarApi`, но от имени сервиса (маршруты `/cars`, `/events`, `/docs`). */
export const serviceCarApi = {
  get: (token, carId) => json(serviceCarPath(carId), { token }),
  events: (token, carId) => json(`${serviceCarPath(carId)}/events`, { token }).then(asList),
  docs: (token, carId) => json(`${serviceCarPath(carId)}/docs`, { token }).then(asList),
  maintenance: (token, carId) => json(`${serviceCarPath(carId)}/maintenance`, { token }),
  update: (token, carId, body) => json(serviceCarPath(carId), { method: 'PATCH', body, token }),
  createEvent: (token, carId, body) => json(`${serviceCarPath(carId)}/events`, { method: 'POST', body, token }),
  updateEvent: (token, _carId, eventId, body) =>
    json(`events/${encodeURIComponent(String(eventId))}`, { method: 'PATCH', body, token }),
  deleteEvent: (token, _carId, eventId) => json(`events/${encodeURIComponent(String(eventId))}`, { method: 'DELETE', token }),
  createDoc: (token, carId, body) => json(`${serviceCarPath(carId)}/docs`, { method: 'POST', body, token }),
  deleteDoc: (token, docId) => json(`docs/${encodeURIComponent(String(docId))}`, { method: 'DELETE', token }),
  claimsInbox: (token) => json('claims/inbox', { token }).then(asList),
  list: (token) => json('cars', { token }).then(asList),
  reviewClaim: (token, id, status) => json(`claims/${encodeURIComponent(String(id))}`, { method: 'PATCH', body: { status }, token }),
  create: (token, body) => json('cars', { method: 'POST', body, token }),
  remove: (token, carId) => json(serviceCarPath(carId), { method: 'DELETE', token }),
  /** Карточки по VIN с флагами `alreadyInDetailingCabinet`, `canAddToDetailing`, `ownerApprovalRequired`. */
  searchByVin: (token, vin) => json(`cars/search-duplicate?vin=${encodeURIComponent(vin)}`, { token }).then(asList),
  addExisting: (token, carId, vin) => json('cars/add-existing', { method: 'POST', body: { carId, vin }, token }),
  requestAccess: (token, carId) => json('claims/outbox', { method: 'POST', body: { carId: String(carId), message: '' }, token }),
}

/** API авто и токен для текущей сессии: сервис или владелец. */
export function carApiFor(session) {
  if (session?.detailingToken) return { role: 'detailing', api: serviceCarApi, token: session.detailingToken }
  return { role: 'owner', api: ownerCarApi, token: session?.ownerToken || '' }
}

export function apiErrorMessage(e, fallback) {
  const b = e?.body
  if (b && typeof b === 'object') {
    const top = typeof b.message === 'string' ? b.message.trim() : ''
    if (top && top !== 'The given data was invalid.') return top
    const errs = b.errors && typeof b.errors === 'object' ? Object.values(b.errors) : []
    const first = errs.map((v) => (Array.isArray(v) ? v[0] : v)).find(Boolean)
    if (first) return String(first)
  }
  return fallback
}

/** Вход и регистрация владельца: `{ ok, owner, token }`; ошибка входа — `{ ok: false, reason }`. */
export const ownerAuthApi = {
  async login(email, password) {
    try {
      return await json('owners/login', { method: 'POST', body: { email, password } })
    } catch (e) {
      if (e?.body && typeof e.body === 'object' && 'ok' in e.body) return e.body
      throw e
    }
  },
  register: (body) => json('owners/register', { method: 'POST', body }),
  forgotPassword: (email) => json('owners/forgot-password', { method: 'POST', body: { email } }),
}

/** Сервис (детейлинг/СТО): вход, профиль и CRM клиентов. */
export const detailingApi = {
  async login(email, password) {
    try {
      return await json('detailings/login', { method: 'POST', body: { email, password } })
    } catch (e) {
      if (e?.body && typeof e.body === 'object' && 'ok' in e.body) return e.body
      throw e
    }
  },
  register: (body) => json('detailings', { method: 'POST', body }),
  forgotPassword: (email) => json('detailings/forgot-password', { method: 'POST', body: { email } }),
  me: (token) => json('me', { token }),
  crmClients: (token) => json('detailings/crm/clients', { token }),
  updateClient: (token, clientId, body) =>
    json(`detailings/crm/clients/${encodeURIComponent(String(clientId))}`, { method: 'PATCH', token, body }),
  updateClientNote: (token, carId, body) =>
    json(`detailings/crm/clients/${encodeURIComponent(String(carId))}/note`, { method: 'PATCH', token, body }),
  createClientQr: (token, carId) =>
    json(`detailings/crm/cars/${encodeURIComponent(String(carId))}/qr`, { method: 'POST', body: {}, token }),
  deleteClient: (token, clientId) => json(`detailings/crm/clients/${encodeURIComponent(String(clientId))}`, { method: 'DELETE', token }),
}

/** Профиль владельца: PATCH отдаёт `{ owner, passwordChanged? }`. */
export const ownerProfileApi = {
  update: (token, patch) => json('owners/me', { method: 'PATCH', token, body: patch }),
  remove: (token) => json('owners/me', { method: 'DELETE', token }),
}

/** Уведомления: `{ items, unread_count }`, последние 500. */
export const notificationsApi = {
  list: (token) => json('notifications', { token }),
  markRead: (token, id) => json(`notifications/${encodeURIComponent(String(id))}/read`, { method: 'PATCH', token }),
  markAllRead: (token) => json('notifications/read-all', { method: 'PATCH', token }),
}

export async function fetchUnreadNotifications(token) {
  const res = await json('notifications/unread-count', { token })
  return Math.max(0, Number(res?.unread_count || 0))
}

function isLoopbackHost(host) {
  return /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(host)
}

/** URL медиа из API (`/storage/…`, абсолютный http(s)) → адрес, который откроется на устройстве. */
export function mediaUrl(raw) {
  const u = String(raw || '').trim()
  if (!u || u.startsWith('data:')) return u
  if (u.startsWith('//')) return `https:${u}`
  const abs = /^https?:\/\/([^/:?#]+)(?::\d+)?(\/[^]*)?$/i.exec(u)
  if (abs) {
    const [, host, rest = '/'] = abs
    // Laravel с APP_URL=localhost отдаёт ссылки на :80 — переводим на адрес API.
    if (isLoopbackHost(host) && rest.startsWith('/storage/')) return `${apiOrigin()}${rest}`
    return u
  }
  return u.startsWith('/') ? `${apiOrigin()}${u}` : u
}
