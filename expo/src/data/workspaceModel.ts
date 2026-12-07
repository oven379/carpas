import type { CarRecord, Session } from '../domain/types'
import type { MaintenanceItem, WorkspaceCompany, WorkspaceProfile, WorkspaceRemote, WorkspaceStored } from '../domain/workspace'

export const maintenanceTitles: Record<string, string> = { oil: 'Замена масла', inspection: 'Осмотр автомобиля', wash: 'Мойка и уход' }
export function emptyProfile(session?: Session | null): WorkspaceProfile {
  return { name: session?.name || '', email: session?.email || '', phone: '', city: '', garagePrivate: true }
}
export function emptyCompany(): WorkspaceCompany {
  return { name: '', businessType: 'detailing', contactName: '', phone: '', email: '', city: '', address: '', description: '', inn: '', legalName: '', workingHours: '', website: '', workOrderEnabled: false, warrantyText: '', services: [] }
}
export function emptyWorkspace(session?: Session | null): WorkspaceStored {
  return { schemaVersion: 1,
    remote: { profile: emptyProfile(session), company: emptyCompany(), maintenanceByCar: {}, wishlistByCar: {}, notifications: [], requests: [], clients: [] },
    overlay: { profile: {}, company: {}, maintenanceByCar: {}, wishlistItems: [], completedWishlistIds: [], readNoticeIds: [], requestReviews: {}, clientNotes: {}, localCars: [], localVisits: [], supportDrafts: [] },
    localChanges: [],
  }
}

/** Local overlays have independent persistence and are never replaced by a remote pull. */
export function mergeWorkspace(state: WorkspaceStored): WorkspaceRemote {
  const { remote, overlay } = state
  const wishlistByCar = Object.fromEntries(Object.entries(remote.wishlistByCar).map(([id, items]) => [id, items.map(item => ({ ...item }))]))
  for (const item of overlay.wishlistItems) wishlistByCar[item.carId] = [...(wishlistByCar[item.carId] || []).filter(existing => existing.id !== item.id), item]
  for (const id of Object.keys(wishlistByCar)) wishlistByCar[id] = wishlistByCar[id].map(item => ({ ...item, completed: item.completed || overlay.completedWishlistIds.includes(item.id) }))
  const maintenanceByCar = { ...remote.maintenanceByCar }
  for (const [id, items] of Object.entries(overlay.maintenanceByCar)) {
    const categories = new Map((maintenanceByCar[id] || []).map(item => [item.category, item]))
    for (const item of items) categories.set(item.category, item)
    maintenanceByCar[id] = [...categories.values()]
  }
  return {
    profile: { ...remote.profile, ...overlay.profile }, company: { ...remote.company, ...overlay.company }, maintenanceByCar, wishlistByCar,
    notifications: remote.notifications.map(item => ({ ...item, readAt: overlay.readNoticeIds.includes(item.id) ? item.readAt || state.localChanges.find(change => change.kind === 'notice.read' && change.entityId === item.id)?.createdAt || new Date(0).toISOString() : item.readAt })),
    requests: remote.requests.map(item => ({ ...item, status: overlay.requestReviews[item.id] || item.status })),
    clients: remote.clients.map(item => ({ ...item, ...(overlay.clientNotes[item.id] || {}) })),
  }
}

export function withRemoteWorkspace(state: WorkspaceStored, remote: WorkspaceRemote): WorkspaceStored {
  return { ...state, remote }
}

export function maintenanceFor(category: string, car: CarRecord, patch: Partial<MaintenanceItem> = {}, now = Date.now()): MaintenanceItem {
  const completedAt = patch.completedAt || ''
  const completedMileageKm = patch.completedMileageKm ?? car.mileageKm
  const intervalKm = category === 'oil' ? patch.intervalKm ?? 7500 : null
  const intervalDays = category === 'inspection' ? 90 : 14
  const elapsedDays = completedAt ? Math.max(0, (now - new Date(completedAt).getTime()) / 86400000) : 0
  const remainingKm = intervalKm === null ? null : Math.max(0, intervalKm - Math.max(0, car.mileageKm - completedMileageKm))
  const remainingDays = category === 'oil' ? null : Math.max(0, Math.ceil(intervalDays - elapsedDays))
  const progress = !completedAt ? 0 : Math.max(0, Math.min(1, intervalKm ? (remainingKm || 0) / intervalKm : 1 - elapsedDays / intervalDays))
  return { category, title: maintenanceTitles[category] || category, completedAt, completedMileageKm, intervalKm, remainingKm, remainingDays, progress,
    status: !completedAt ? 'soon' : progress >= .55 ? 'ok' : progress >= .15 ? 'soon' : 'overdue' }
}

export function demoWorkspace(session: Session, cars: CarRecord[], now = Date.now()): WorkspaceStored {
  const state = emptyWorkspace(session)
  const at = (days: number) => new Date(now - days * 86400000).toISOString()
  state.remote.profile = { ...emptyProfile(session), phone: '+7 (999) 000-00-01', city: 'Москва' }
  state.remote.company = {
    name: 'Бережно', businessType: 'detailing', contactName: 'Александр', phone: '+7 (999) 000-00-02', email: 'demo@carpas.local', city: 'Москва',
    address: 'Тестовый адрес, 12', description: 'Бережный уход за автомобилями: от регулярной мойки до защиты кузова.', inn: '0000000000', legalName: 'Демонстрационная компания',
    workingHours: 'Ежедневно, 09:00–21:00', website: '', workOrderEnabled: true, warrantyText: 'Гарантия на выполненные работы — 30 дней.', services: ['Мойка кузова', 'Полировка кузова', 'Керамическое покрытие', 'Химчистка салона'],
  }
  for (const [index, car] of cars.entries()) {
    state.remote.maintenanceByCar[car.id] = [
      maintenanceFor('oil', car, { completedAt: at(index ? 24 : 8), completedMileageKm: car.mileageKm - (index ? 6200 : 2100), intervalKm: 7500 }, now),
      maintenanceFor('inspection', car, { completedAt: at(index ? 85 : 12), completedMileageKm: car.mileageKm - 700 }, now),
      maintenanceFor('wash', car, { completedAt: at(index ? 3 : 16), completedMileageKm: car.mileageKm - 100 }, now),
    ]
    state.remote.wishlistByCar[car.id] = [
      { id: `demo-wishlist-${index}-1`, carId: car.id, title: index ? 'Проверить тормозные колодки' : 'Обновить защиту кузова', zone: index ? 'wheels' : 'whole', note: 'Обсудить на следующем визите в сервис', completed: false },
      { id: `demo-wishlist-${index}-2`, carId: car.id, title: 'Химчистка салона', zone: 'cabin', note: 'Уход за кожей и чистка ковриков', completed: false },
    ]
    state.remote.clients.push({ id: `demo-client-${index}`, carId: car.id, name: index ? 'Мария' : 'Александр', phone: index ? '+7 (999) 000-00-04' : '+7 (999) 000-00-03', carName: `${car.make} ${car.model}`, lastVisitAt: at(index ? 21 : 8), mileageKm: car.mileageKm, visitsCount: index ? 4 : 7, totalRub: index ? 38500 : 96200, note: index ? 'Предпочитает запись на выходные' : 'Бережный уход за кожей салона', discountPercent: index ? 0 : 10 })
  }
  state.remote.notifications = [
    { id: 'demo-notice-1', title: 'Пора запланировать уход', body: 'Посмотрите состояние обслуживания вашего автомобиля.', createdAt: at(0), readAt: null, kind: 'maintenance' },
    { id: 'demo-notice-2', title: 'Новая запись в истории', body: 'Сервис добавил выполненные работы и рекомендации.', createdAt: at(2), readAt: null, kind: 'visit' },
    { id: 'demo-notice-3', title: 'Добро пожаловать в Carpas', body: 'Здесь хранится история ваших автомобилей. Все данные этого режима демонстрационные.', createdAt: at(7), readAt: at(7), kind: 'welcome' },
  ]
  state.remote.requests = [
    { id: 'demo-request-1', title: session.role === 'owner' ? 'Сервис хочет подключить автомобиль' : 'Запрос на привязку автомобиля', description: 'После подтверждения история работ будет доступна в кабинете. В деморежиме действие сохраняется только на устройстве.', carName: cars[0] ? `${cars[0].make} ${cars[0].model}` : 'Автомобиль', createdAt: at(1), status: 'pending', direction: 'incoming' },
    { id: 'demo-request-2', title: 'Запрос на подключение', description: 'Демонстрационная исходящая заявка.', carName: cars[1] ? `${cars[1].make} ${cars[1].model}` : 'Автомобиль', createdAt: at(3), status: 'accepted', direction: 'outgoing' },
  ]
  return state
}
