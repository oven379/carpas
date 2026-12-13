import { initialMaintenance, maintenanceProgress } from './carpas-demo-maintenance.mjs'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { json } from 'node:stream/consumers'

const host = '127.0.0.1'
const photoPath = '/storage/carpas-demo-vehicle.webp'
const demoOwner = {
  id: 'demo-owner',
  email: 'owner@demo.car',
  name: 'Алексей',
  garageCity: 'Москва',
  garagePrivate: true,
}
const detailing = {
  id: 'demo-partner',
  email: 'partner@demo.car',
  name: 'Демо-автосервис',
  businessType: 'detailing',
  profileCompleted: true,
  city: 'Москва',
}

const demoWorkPhotos = new Map([
  'visit-01-wash-foam.png',
  'visit-02-polishing.png',
  'visit-03-interior-cleaning.png',
  'visit-08-final-delivery.png',
].map(file => [
  `/storage/demo-work/${file}`,
  new URL(`../backend/database/seeders/demo-assets/demo-car-photos/owner01-car01-audi-a4-2020/${file}`, import.meta.url),
]))

const partnerRoutes = new Map([
  ['/api/me', { detailing }],
])

const car = {
  id: 'demo',
  make: 'Honda',
  model: 'Prelude',
  year: 1990,
  city: demoOwner.garageCity,
  plate: 'А123ВС',
  plateRegion: '77',
  vin: 'DEMO0000000000001',
  color: 'Серебристый',
  mileageKm: 48620,
  hero: photoPath,
  updatedAt: '2026-10-24T09:20:00Z',
  ownerEmail: demoOwner.email,
}
const visits = [
  {
    id: 'demo-visit',
    at: car.updatedAt,
    title: 'Плановое ТО',
    type: 'visit',
    source: 'owner',
    mileageKm: car.mileageKm,
    comment: 'Заменили масло и фильтры. Проверили тормозные колодки.',
  },
  {
    id: 'demo-service',
    at: '2026-09-21T13:15:00Z',
    title: 'Полировка и защита кузова',
    type: 'visit',
    source: 'service',
    detailingName: 'Студия на Садовой',
    mileageKm: 46300,
    note: 'Нанесли защитный состав. Рекомендована бережная мойка.',
  },
  {
    id: 'demo-visit-2',
    at: '2026-08-15T11:00:00Z',
    title: 'Мойка и уход',
    type: 'visit',
    source: 'owner',
    mileageKm: 44500,
  },
]
const docs = [
  {
    id: 'demo-photo',
    eventId: visits[0].id,
    kind: 'photo',
    title: 'Фото после обслуживания',
    source: 'owner',
    url: photoPath,
  },
]

const carPath = `/api/owners/cars/${car.id}`
const ownerRoutes = new Map([
  ['/api/owners/cars', [car]],
  ['/api/owners/claims', []],
  [carPath, car],
  [`${carPath}/events`, visits],
  [`${carPath}/docs`, docs],
  [`${carPath}/shares`, []],
  ['/api/notifications', { items: [], unread_count: 0 }],
  ['/api/notifications/unread-count', { unread_count: 0 }],
  ['/api/support/inbox', []],
  ['/api/support/unread-count', { unread_count: 0 }],
])

function sendJson(response, status, data, headers = {}) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  }).end(JSON.stringify(data))
}

async function login(request, response, tokens, account, role) {
  const credentials = await json(request).catch(() => null)
  const email = typeof credentials?.email === 'string' ? credentials.email.trim().toLowerCase() : ''
  const password = typeof credentials?.password === 'string' ? credentials.password : ''
  if (!email || !password) return sendJson(response, 422, { ok: false, reason: 'bad_credentials' })
  if (email !== account.email) return sendJson(response, 401, { ok: false, reason: 'not_found' })
  if (password !== '1111') return sendJson(response, 401, { ok: false, reason: 'bad_password' })

  const token = randomUUID()
  tokens.set(token, role)
  return sendJson(response, 200, { ok: true, [role]: account, token })
}

async function updateProfile(request, response, owner) {
  const patch = await json(request).catch(() => null)
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return sendJson(response, 422, { message: 'Укажите данные профиля.' })
  }
  if ('currentPassword' in patch || 'newPassword' in patch) {
    return sendJson(response, 422, { message: 'Смена пароля недоступна в демо-режиме.' })
  }
  for (const field of ['name', 'phone', 'garageCity', 'garageAvatar']) {
    if (typeof patch[field] === 'string') owner[field] = patch[field].trim()
  }
  return sendJson(response, 200, { owner })
}

export function createDemoApi() {
  const owner = { ...demoOwner }
  const wishlist = new Map()
  const wishlistZones = new Set(['engine', 'front', 'rear', 'left', 'right', 'roof', 'cabin', 'wheels', 'whole', 'other'])
  const maintenance = new Map()
  const ownerEvents = visits.map((event) => ({ ...event }))
  const notifications = []
  const reminderCycles = new Set()
  const maintenanceResponse = (target, canEdit) => {
    if (!maintenance.has(target.id)) maintenance.set(target.id, initialMaintenance(target.mileageKm || 0).map(item => ({ ...item, hasData: false })))
    const items = maintenance.get(target.id).map((item) => maintenanceProgress(item, target.mileageKm || 0))
    if (canEdit) {
      for (const item of items) {
        if (!item.reminderDue || reminderCycles.has(item.cycleId)) continue
        reminderCycles.add(item.cycleId)
        const labels = { oil: 'замену масла / ТО', inspection: 'тех. осмотр', wash: 'мойку / детейлинг' }
        notifications.push({
          id: randomUUID(), kind: 'service_reminder', title: 'Пора записаться на ' + labels[item.key],
          body: [target.make, target.model].filter(Boolean).join(' ') + ': осталось ' + item.remainingPercent + '%.',
          createdAt: new Date().toISOString(), readAt: null,
          data: { carId: target.id, category: item.key, cycleId: item.cycleId, requestType: 'car_maintenance', remainingPercent: item.remainingPercent },
        })
      }
    }
    return { carId: target.id, canEdit, currentMileageKm: target.mileageKm || 0, items }
  }
  const cabinetCars = new Map()
  const pendingClaims = new Map()
  const networkCar = {
    id: 'demo-network',
    vin: '1HGCM82633A004352',
    make: 'Honda',
    model: 'Accord',
    year: 2003,
    color: 'Серебристый',
    mileageKm: 160000,
  }
  const ownerCar = { ...car, city: owner.garageCity }
  const findCarByVin = (vin) => [ownerCar, networkCar, ...cabinetCars.values()].find((item) => item.vin === vin)
  const tokens = new Map()
  const photo = readFileSync(new URL('../src/assets/home-mountain-honda.webp', import.meta.url))

  return createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(request.url, `http://${host}`)
    if (request.method === 'GET' && demoWorkPhotos.has(pathname)) {
      const file = await readFile(demoWorkPhotos.get(pathname)).catch(() => null)
      if (!file) return sendJson(response, 404, { message: 'Not Found' })
      return response.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'max-age=3600' }).end(file)
    }
    if (request.method === 'GET' && pathname === `/api/public/detailings/${detailing.id}`) {
      const { id, name, businessType, city } = detailing
      return sendJson(response, 200, {
        detailing: {
          id, name, businessType, city,
          address: 'ул. Автозаводская, 23',
          phone: '+7 000 000 00 00',
          workingHours: 'Ежедневно с 9:00 до 21:00',
          website: 'https://example.com',
          description: 'Ухаживаем за кузовом и салоном автомобиля. Перед началом работ осматриваем машину вместе с вами, согласуем стоимость и сроки. После визита отправляем фото и рекомендации по уходу.',
          servicesOffered: ['Детейлинг-мойка', 'Полировка кузова', 'Химчистка салона', 'Керамическое покрытие', 'Антидождь'],
          customServiceCategories: [{ title: 'Защита кузова', services: ['Оклейка зон риска', 'Бронирование фар'] }],
        },
        carsCount: cabinetCars.size,
        lastWorkPhotos: [...demoWorkPhotos.keys()],
      })
    }
    if (pathname === '/api/owners/login' || pathname === '/api/detailings/login') {
      if (request.method !== 'POST') {
        return sendJson(response, 405, { message: 'Method Not Allowed' }, { Allow: 'POST' })
      }
      return pathname === '/api/owners/login'
        ? login(request, response, tokens, owner, 'owner')
        : login(request, response, tokens, detailing, 'detailing')
    }

    const partnerCarRoute = /^\/api\/cars\/([^/]+)(?:\/(events|docs))?$/.exec(pathname)
    const partnerCar = partnerCarRoute ? cabinetCars.get(partnerCarRoute[1]) : null
    const vinAction = [
      '/api/cars', '/api/cars/search-duplicate', '/api/cars/add-existing', '/api/claims/outbox',
      '/api/detailings/crm/clients',
    ].includes(pathname)
    const role = tokens.get(request.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1])
    const wishlistRoute = /^\/api\/owners\/cars\/([^/]+)\/wishlist(?:\/([^/]+))?$/.exec(pathname)
    if (wishlistRoute) {
      const [, carId, id] = wishlistRoute
      if (!role) return sendJson(response, 401, { message: 'Unauthenticated.' })
      if (role !== 'owner' || carId !== ownerCar.id) return sendJson(response, 404, { message: 'Автомобиль не найден.' })
      if (request.method === 'GET' && !id) {
        return sendJson(response, 200, { items: [...wishlist.values()].reverse() })
      }
      if (request.method === 'POST' && !id) {
        const input = await json(request).catch(() => null)
        const title = typeof input?.title === 'string' ? input.title.trim() : ''
        if (!title || [...title].length > 120 || !wishlistZones.has(input.zone) ||
            (input.note != null && (typeof input.note !== 'string' || [...input.note.trim()].length > 500))) {
          return sendJson(response, 422, { message: 'Проверьте название, зону и комментарий.' })
        }
        const item = { id: randomUUID(), title, zone: input.zone, note: input.note?.trim() || null, completed: false }
        wishlist.set(item.id, item)
        return sendJson(response, 201, item)
      }
      if (request.method === 'PATCH' && id) {
        const input = await json(request).catch(() => null)
        if (input?.completed !== true) return sendJson(response, 422, { message: 'Укажите статус плана.' })
        wishlist.delete(id)
        return sendJson(response, 200, { ok: true })
      }
      return sendJson(response, 405, { message: 'Method Not Allowed' })
    }
    const maintenanceRoute = /^\/api\/(owners\/)?cars\/([^/]+)\/maintenance(?:\/(oil|inspection|wash)(\/complete)?)?$/.exec(pathname)
    if (maintenanceRoute) {
      if (!role) return sendJson(response, 401, { message: 'Unauthenticated.' })
      const [, ownerPrefix, id, key, complete] = maintenanceRoute
      const target = ownerPrefix ? (role === 'owner' && id === ownerCar.id ? ownerCar : null) : (role === 'detailing' ? cabinetCars.get(id) : null)
      if (!target) return sendJson(response, 404, { message: 'Автомобиль не найден.' })
      if (request.method === 'GET' && !key) return sendJson(response, 200, maintenanceResponse(target, Boolean(ownerPrefix)))
      if ((request.method === 'POST' && complete || request.method === 'PATCH' && !complete) && key && ownerPrefix) {
        maintenanceResponse(target, false)
        const input = await json(request).catch(() => null)
        const item = maintenance.get(id).find((row) => row.key === key)
        const at = new Date(input?.completedAt ?? (complete ? Date.now() : item.completedAt))
        const mileage = input?.completedMileageKm ?? (complete ? target.mileageKm : item.completedMileageKm)
        const intervalKm = input?.intervalKm ?? item.intervalKm
        if (input?.intervalKm !== undefined && (key !== 'oil' || !Number.isInteger(intervalKm) || intervalKm < 100 || intervalKm > 100000)) {
          return sendJson(response, 422, { message: 'Укажите интервал замены масла от 100 до 100 000 км.' })
        }
        const reminderPercent = input?.reminderPercent ?? item.reminderPercent ?? 20
        if (!Number.isInteger(reminderPercent) || reminderPercent < 1 || reminderPercent > 100) {
          return sendJson(response, 422, { message: 'Укажите остаток шкалы от 1 до 100%.' })
        }
        const isRecent = +at > Date.now() - 86400000
        const maxMileage = isRecent ? 100000000 : target.mileageKm
        if (!input?.cycleId || !Number.isFinite(+at) || at > new Date() || !Number.isInteger(mileage) || mileage < 0 || mileage > maxMileage) {
          return sendJson(response, 422, { message: 'Проверьте дату и пробег обслуживания.' })
        }
        if (!complete && input.cycleId !== item.cycleId) return sendJson(response, 409, { message: 'Данные обслуживания обновились. Откройте шкалу заново.' })
        if (item.cycleId === input.cycleId && (complete || (item.hasData === false && input.completedAt) || +at !== +new Date(item.completedAt) || mileage !== item.completedMileageKm || intervalKm !== item.intervalKm)) {
          const serviceChanged = complete || (item.hasData === false && input.completedAt) || +at !== +new Date(item.completedAt) || mileage !== item.completedMileageKm
          if (serviceChanged) {
            item.hasData = true
            target.mileageKm = Math.max(target.mileageKm, mileage)
            const previousDay = item.completedAt.slice(0, 10)
            const event = !complete && at.toISOString().slice(0, 10) <= previousDay
              ? ownerEvents.find((row) => row.id === item.lastEventId) : null
            if (event) {
              Object.assign(event, { at: at.toISOString(), mileageKm: mileage })
            } else {
              const labels = { oil: 'Замена масла / ТО', inspection: 'Тех. осмотр', wash: 'Мойка / Детейлинг' }
              const visit = { id: randomUUID(), carId: id, source: 'owner', isDraft: false, type: 'visit', title: labels[key], at: at.toISOString(), mileageKm: mileage, services: [], maintenanceServices: [] }
              ownerEvents.push(visit)
              item.lastEventId = visit.id
            }
          }
          item.reminderPercent = reminderPercent
          Object.assign(item, { completedAt: at.toISOString(), completedMileageKm: mileage, intervalKm, cycleId: randomUUID() })
        }
        if (input.cycleId === item.cycleId || !complete) item.reminderPercent = reminderPercent
        return sendJson(response, 200, maintenanceResponse(target, true))
      }
      return sendJson(response, 405, { message: 'Method Not Allowed' })
    }
    if (pathname === `${carPath}/events` && request.method === 'GET') {
      if (!role) return sendJson(response, 401, { message: 'Unauthenticated.' })
      if (role !== 'owner') return sendJson(response, 403, { message: 'Forbidden' })
      return sendJson(response, 200, [...ownerEvents].sort((a, b) => +new Date(b.at) - +new Date(a.at)))
    }
    const notificationRead = /^\/api\/notifications\/([^/]+)\/read$/.exec(pathname)
    if (role === 'owner' && request.method === 'PATCH' && notificationRead) {
      const notification = notifications.find((item) => item.id === notificationRead[1])
      if (!notification) return sendJson(response, 404, { message: 'Уведомление не найдено.' })
      notification.readAt ||= new Date().toISOString()
      return sendJson(response, 200, { ok: true })
    }
    if (role && pathname === '/api/notifications') {
      if (role === 'owner') maintenanceResponse(ownerCar, true)
      return sendJson(response, 200, { items: role === 'owner' ? notifications : [], unread_count: role === 'owner' ? notifications.filter((item) => !item.readAt).length : 0 })
    }
    if (role && pathname === '/api/notifications/unread-count') {
      if (role === 'owner') maintenanceResponse(ownerCar, true)
      return sendJson(response, 200, { unread_count: role === 'owner' ? notifications.filter((item) => !item.readAt).length : 0 })
    }
    if (role && request.method === 'PATCH' && pathname === '/api/notifications/read-all') {
      if (role === 'owner') notifications.forEach((item) => { item.readAt ||= new Date().toISOString() })
      return sendJson(response, 200, { ok: true })
    }
    if (vinAction || partnerCar) {
      if (!role) return sendJson(response, 401, { message: 'Unauthenticated.' })
      if (role !== 'detailing') return sendJson(response, 403, { message: 'Forbidden' })

      if (request.method === 'GET') {
        if (pathname === '/api/cars') return sendJson(response, 200, [...cabinetCars.values()])
        if (pathname === '/api/detailings/crm/clients') {
          const items = [...cabinetCars.values()].map((item) => ({
            id: item.id,
            car: item,
            client: { name: item.clientName, phone: item.clientPhone, email: item.clientEmail },
            stats: { visitsCount: 0 },
          }))
          return sendJson(response, 200, { items, stats: {
            clients: items.length,
            cars: items.length,
            trends: { clients: [0, items.length], cars: [0, items.length] },
          } })
        }
        if (pathname === '/api/cars/search-duplicate') {
          const match = findCarByVin(searchParams.get('vin'))
          if (!match) return sendJson(response, 200, [])
          const { id, make, model, year, mileageKm, color, city, hero } = match
          return sendJson(response, 200, [{
            id, make, model, year, mileageKm, color, city, hero,
            alreadyInDetailingCabinet: cabinetCars.has(id),
            ownerApprovalRequired: id === ownerCar.id,
            canAddToDetailing: true,
          }])
        }
        if (partnerCar) return sendJson(response, 200, partnerCarRoute[2] ? [] : partnerCar)
      }

      if (request.method === 'POST') {
        const data = await json(request).catch(() => null)
        if (!data) return sendJson(response, 422, { message: 'Укажите данные автомобиля.' })
        if (pathname === '/api/claims/outbox' && data.carId === ownerCar.id) {
          if (!pendingClaims.has(data.carId)) pendingClaims.set(data.carId, { id: randomUUID(), status: 'pending' })
          return sendJson(response, 200, pendingClaims.get(data.carId))
        }
        if (pathname === '/api/cars/add-existing') {
          const match = findCarByVin(data.vin)
          if (!match || match.id !== data.carId) return sendJson(response, 404, { message: 'Автомобиль не найден.' })
          if (match.id === ownerCar.id) return sendJson(response, 409, { code: 'owner_approval_required', message: 'Требуется подтверждение владельца.' })
          cabinetCars.set(match.id, match)
          return sendJson(response, 200, { carId: match.id })
        }
        if (pathname === '/api/cars') {
          if (!/^[A-Z0-9]{17}$/.test(data.vin) || !data.legalConsentAccepted || findCarByVin(data.vin)) {
            return sendJson(response, 422, { message: 'Проверьте VIN и согласие на обработку данных.' })
          }
          const created = { ...data, id: randomUUID(), detailingId: detailing.id }
          cabinetCars.set(created.id, created)
          return sendJson(response, 201, created)
        }
      }
      return sendJson(response, 405, { message: 'Method Not Allowed' })
    }

    const profileRoute = pathname === '/api/owners/me'
    const ownerData = profileRoute ? { owner } : ownerRoutes.get(pathname)
    const publicRoute = pathname === photoPath || pathname === '/api/health' || pathname === '/api/push/settings'
    const partnerData = partnerRoutes.get(pathname)
    if (!ownerData && !partnerData && !publicRoute) return sendJson(response, 404, { message: 'Not Found' })
    const patchProfile = profileRoute && request.method === 'PATCH'
    if (request.method !== 'GET' && !patchProfile) {
      return sendJson(response, 405, { message: 'Method Not Allowed' }, { Allow: profileRoute ? 'GET, PATCH' : 'GET' })
    }

    if (pathname === photoPath) return response.writeHead(200, { 'Content-Type': 'image/webp' }).end(photo)
    if (pathname === '/api/health') return sendJson(response, 200, { ok: true })
    if (pathname === '/api/push/settings') return sendJson(response, 200, { enabled: false })

    // Выход в интерфейсе удаляет локальный токен, серверного вызова у клиента нет.
    if (!role) return sendJson(response, 401, { message: 'Unauthenticated.' })
    const data = pathname.startsWith('/api/owners/')
      ? (role === 'owner' ? ownerData : undefined)
      : partnerData ? (role === 'detailing' ? partnerData : undefined) : ownerData
    if (!data) return sendJson(response, 403, { message: 'Forbidden' })
    if (patchProfile) return updateProfile(request, response, owner)
    return sendJson(response, 200, data)
  })
}

if (import.meta.main) {
  const port = Number(process.env.PORT || 8088)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535')
  createDemoApi().listen(port, host, () => console.log(`CarPass demo API: http://${host}:${port}/api`))
}
