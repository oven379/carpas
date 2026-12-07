import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { CarRecord } from '../domain/types'
import type { LocalChange, MaintenanceItem, Request, WorkspaceCompany, WorkspaceContextValue, WorkspaceProfile, WorkspaceStored, WorkspaceVisit, WorkspaceVisitInput } from '../domain/workspace'
import { useCarpas } from './CarpasProvider'
import { API_BASE_URL } from './api'
import { persistLocalCarPhoto, restoreLocalCarPhotos } from './localMedia'
import { openAccountStore } from './database'
import { DEMO_ENVIRONMENT } from './demo'
import { accountScope } from './sqliteStore'
import { readSavedIdentity } from './sessionStore'
import { createWorkspaceApi } from './workspaceApi'
import { demoWorkspace, emptyWorkspace, maintenanceFor, mergeWorkspace, withRemoteWorkspace } from './workspaceModel'

type Actions = Pick<WorkspaceContextValue, 'refresh' | 'saveCar' | 'saveProfile' | 'saveCompany' | 'saveMaintenance' | 'addWishlist' | 'completeWishlist' | 'markNotificationRead' | 'reviewRequest' | 'saveClientNote' | 'saveVisitDraft' | 'saveSupport'>
type Capture = { key: string; generation: number }
type View = { key: string; state: WorkspaceStored | null; ready: boolean; error: string | null }
const Context = createContext<WorkspaceContextValue | null>(null)
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}`
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Не удалось сохранить данные на устройстве.'
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T
function required(value: string, label: string, max = 255): string {
  const result = value.trim()
  if (!result || result.length > max) throw new Error(`${label}: укажите от 1 до ${max} символов.`)
  return result
}
function integer(value: number, label: string, min = 0, max = 100000000): number {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${label}: укажите число от ${min} до ${max}.`)
  return value
}

/** Local feature state is a durable overlay, not an implicit server mutation queue. */
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const core = useCarpas()
  const scope = core.session && core.mode ? accountScope(core.mode === 'demo' ? DEMO_ENVIRONMENT : API_BASE_URL, core.session.role, core.session.accountId) : ''
  const coreRef = useRef(core); coreRef.current = core
  const identity = useRef<Capture>({ key: '', generation: 0 })
  const stored = useRef<WorkspaceStored | null>(null)
  if (identity.current.key !== scope) {
    identity.current = { key: scope, generation: identity.current.generation + 1 }
    stored.current = null
  }
  const [view, setView] = useState<View>({ key: '', state: null, ready: false, error: null })
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const alive = useRef(true)
  const readGeneration = useRef(0)
  const pending = useRef<{ key: string; generation: number; read: number; promise: Promise<void> } | null>(null)
  const controllers = useRef(new Set<AbortController>())
  const implementations = useRef<Actions | null>(null)

  function current(captured: Capture) { return alive.current && captured.key === identity.current.key && captured.generation === identity.current.generation }
  function assertCurrent(captured: Capture) { if (!current(captured)) throw new Error('Аккаунт изменился. Действие отменено.') }
  function capture(): Capture {
    if (!identity.current.key || !stored.current) throw new Error('Дождитесь загрузки гаража.')
    return { ...identity.current }
  }
  function serialize<T>(work: () => Promise<T>): Promise<T> {
    const result = queue.current.then(work, work)
    queue.current = result.catch(() => {})
    return result
  }
  async function update(captured: Capture, transform: (state: WorkspaceStored) => WorkspaceStored): Promise<void> {
    try {
      await serialize(async () => {
        assertCurrent(captured)
        if (!stored.current) throw new Error('Локальные данные ещё не загружены.')
        const next = transform(clone(stored.current))
        const store = await openAccountStore(captured.key)
        assertCurrent(captured)
        await store.writeWorkspace(next)
        assertCurrent(captured)
        stored.current = next
        setView({ key: captured.key, state: next, ready: true, error: null })
      })
    } catch (error) {
      if (current(captured)) setView(previous => ({ ...previous, error: errorMessage(error) }))
      throw error
    }
  }
  function changed(state: WorkspaceStored, kind: string, entityId: string, title: string) {
    const change: LocalChange = { id: uid('change'), kind, entityId, title, createdAt: new Date().toISOString(), status: 'local-only' }
    state.localChanges.push(change)
    return state
  }
  function cars(): CarRecord[] {
    const values = new Map(coreRef.current.cars.map(car => [car.id, car]))
    for (const car of stored.current?.overlay.localCars || []) values.set(car.id, car)
    return [...values.values()]
  }
  function carById(id: string): CarRecord {
    const car = cars().find(item => item.id === id)
    if (!car) throw new Error('Автомобиль недоступен в этом аккаунте.')
    return car
  }

  async function refresh(): Promise<void> {
    if (coreRef.current.mode !== 'live' || !coreRef.current.session || coreRef.current.offlineSimulation || coreRef.current.syncStatus === 'offline' || !stored.current) return
    const captured = capture()
    if (pending.current?.key === captured.key && pending.current.generation === captured.generation) return pending.current.promise
    const read = ++readGeneration.current
    const controller = new AbortController()
    controllers.current.add(controller)
    const session = { ...coreRef.current.session }
    const remoteCars = [...coreRef.current.cars]
    const promise = (async () => {
      try {
        const saved = await readSavedIdentity()
        assertCurrent(captured)
        if (!saved || saved.mode !== 'live' || saved.scope !== captured.key) throw new Error('Для обновления войдите снова. Локальные изменения сохранены.')
        const remote = await createWorkspaceApi(saved.apiBaseUrl).read(saved.token, session, remoteCars, controller.signal)
        if (read !== readGeneration.current || controller.signal.aborted) return
        assertCurrent(captured)
        await update(captured, state => read === readGeneration.current ? withRemoteWorkspace(state, remote) : state)
      } catch (error) {
        if (current(captured) && read === readGeneration.current && !controller.signal.aborted) setView(previous => ({ ...previous, error: errorMessage(error) }))
      } finally {
        controllers.current.delete(controller)
        if (pending.current?.read === read) pending.current = null
      }
    })()
    pending.current = { ...captured, read, promise }
    return promise
  }

  async function saveCar(input: Partial<CarRecord> & { id?: string }): Promise<CarRecord> {
    const captured = capture()
    const previous = input.id ? carById(input.id) : null
    const make = required(input.make ?? previous?.make ?? '', 'Марка', 80)
    const model = required(input.model ?? previous?.model ?? '', 'Модель', 100)
    const year = input.year === undefined ? previous?.year ?? null : input.year
    if (year !== null) integer(year, 'Год выпуска', 1900, new Date().getFullYear() + 1)
    const result: CarRecord = {
      id: previous?.id || uid('local-car'), make, model, year,
      mileageKm: integer(input.mileageKm ?? previous?.mileageKm ?? 0, 'Пробег'),
      plate: (input.plate ?? previous?.plate ?? '').trim().toUpperCase(), plateRegion: (input.plateRegion ?? previous?.plateRegion ?? '').trim(),
      color: (input.color ?? previous?.color ?? '').trim(), hero: input.hero ?? previous?.hero ?? '', vin: (input.vin ?? previous?.vin ?? '').trim().toUpperCase(),
      ...(previous?.remoteHero ? { remoteHero: previous.remoteHero } : {}), ...(previous?.heroCacheKey ? { heroCacheKey: previous.heroCacheKey } : {}),
      ...(previous?.localHeroKey ? { localHeroKey: previous.localHeroKey } : {}),
    }
    if (input.hero?.startsWith('file://') && input.hero !== previous?.hero) {
      Object.assign(result, await persistLocalCarPhoto(input.hero, captured.key))
      assertCurrent(captured)
    }
    await update(captured, state => { state.overlay.localCars = [result, ...state.overlay.localCars.filter(car => car.id !== result.id)]; return changed(state, 'car.save', result.id, `${make} ${model}`) })
    return result
  }
  async function saveProfile(patch: Partial<WorkspaceProfile>): Promise<void> {
    const captured = capture()
    if (patch.name !== undefined) required(patch.name, 'Имя', 120)
    await update(captured, state => { state.overlay.profile = { ...state.overlay.profile, ...patch }; return changed(state, 'profile.save', 'profile', 'Изменения профиля') })
  }
  async function saveCompany(patch: Partial<WorkspaceCompany>): Promise<void> {
    const captured = capture()
    if (coreRef.current.session?.role !== 'partner') throw new Error('Настройки компании доступны партнёру.')
    if (patch.name !== undefined) required(patch.name, 'Название компании', 120)
    await update(captured, state => { state.overlay.company = { ...state.overlay.company, ...patch }; return changed(state, 'company.save', 'company', 'Изменения компании') })
  }
  async function saveMaintenance(carId: string, category: string, patch: Partial<MaintenanceItem>): Promise<void> {
    const captured = capture(), car = carById(carId)
    if (!['oil', 'inspection', 'wash'].includes(category)) throw new Error('Выберите категорию обслуживания.')
    const previous = mergeWorkspace(stored.current!).maintenanceByCar[carId]?.find(item => item.category === category)
    const values = { ...previous, ...patch }
    if (values.completedAt && !Number.isFinite(Date.parse(values.completedAt))) throw new Error('Укажите корректную дату обслуживания.')
    if (values.completedMileageKm !== undefined) integer(values.completedMileageKm, 'Пробег обслуживания')
    if (values.intervalKm !== undefined && values.intervalKm !== null) integer(values.intervalKm, 'Интервал', 100, 100000)
    const item = maintenanceFor(category, car, values)
    await update(captured, state => { state.overlay.maintenanceByCar[carId] = [item, ...(state.overlay.maintenanceByCar[carId] || []).filter(existing => existing.category !== category)]; return changed(state, 'maintenance.save', `${carId}:${category}`, item.title) })
  }
  async function addWishlist(input: { carId: string; title: string; zone: string; note: string }): Promise<void> {
    const captured = capture(); carById(input.carId)
    const title = required(input.title, 'Название плана', 120)
    if (input.note.length > 500) throw new Error('Сократите комментарий до 500 символов.')
    if (!['engine', 'front', 'rear', 'left', 'right', 'roof', 'cabin', 'wheels', 'whole', 'other'].includes(input.zone)) throw new Error('Выберите зону автомобиля.')
    const item = { ...input, title, note: input.note.trim(), id: uid('local-wishlist'), completed: false }
    await update(captured, state => { state.overlay.wishlistItems.unshift(item); return changed(state, 'wishlist.add', item.id, title) })
  }
  async function completeWishlist(id: string): Promise<void> {
    const captured = capture()
    const item = Object.values(mergeWorkspace(stored.current!).wishlistByCar).flat().find(value => value.id === id)
    if (!item) throw new Error('План не найден.')
    if (item.completed) return
    await update(captured, state => { state.overlay.completedWishlistIds.push(id); return changed(state, 'wishlist.complete', id, item.title) })
  }
  async function markNotificationRead(id: string): Promise<void> {
    const captured = capture()
    const item = mergeWorkspace(stored.current!).notifications.find(value => value.id === id)
    if (!item) throw new Error('Уведомление не найдено.')
    if (item.readAt) return
    await update(captured, state => { state.overlay.readNoticeIds.push(id); return changed(state, 'notice.read', id, item.title) })
  }
  async function reviewRequest(id: string, status: Request['status']): Promise<void> {
    const captured = capture()
    const item = mergeWorkspace(stored.current!).requests.find(value => value.id === id)
    if (!item || item.direction !== 'incoming') throw new Error('Входящая заявка не найдена.')
    if (!['accepted', 'rejected'].includes(status)) throw new Error('Выберите решение по заявке.')
    await update(captured, state => { state.overlay.requestReviews[id] = status; return changed(state, 'request.review', id, item.title) })
  }
  async function saveClientNote(id: string, note: string, discountPercent: number): Promise<void> {
    const captured = capture()
    if (coreRef.current.session?.role !== 'partner') throw new Error('Клиенты доступны в кабинете партнёра.')
    if (!mergeWorkspace(stored.current!).clients.some(client => client.id === id)) throw new Error('Клиент не найден.')
    if (note.length > 10000) throw new Error('Сократите заметку.')
    integer(discountPercent, 'Скидка', 0, 100)
    await update(captured, state => { state.overlay.clientNotes[id] = { note: note.trim(), discountPercent }; return changed(state, 'client.note', id, 'Заметка о клиенте') })
  }
  async function saveVisitDraft(input: WorkspaceVisitInput): Promise<WorkspaceVisit> {
    const captured = capture(), car = carById(input.carId)
    const title = required(input.title, 'Название визита')
    if (input.note.length > 10000) throw new Error('Сократите комментарий.')
    const at = input.at || new Date().toISOString()
    if (!Number.isFinite(Date.parse(at))) throw new Error('Укажите корректную дату визита.')
    const workItems = input.workItems || [], partsItems = input.partsItems || []
    for (const item of [...workItems, ...partsItems]) if (!item.title.trim() || !Number.isFinite(item.qty) || item.qty < 0 || !Number.isFinite(item.price) || item.price < 0) throw new Error('Проверьте название, количество и цену работ и материалов.')
    const draft: WorkspaceVisit = { id: uid('local-visit'), carId: car.id, title, note: input.note.trim(), at: new Date(at).toISOString(), mileageKm: integer(input.mileageKm ?? car.mileageKm, 'Пробег'), services: clone(input.services || []), maintenanceServices: [], isDraft: true, source: coreRef.current.session?.role === 'partner' ? 'service' : 'owner', type: 'visit', localOnly: true, createdAt: new Date().toISOString(), workItems: clone(workItems), partsItems: clone(partsItems), warrantyText: input.warrantyText || '' }
    await update(captured, state => { state.overlay.localVisits.unshift(draft); return changed(state, 'visit.draft', draft.id, title) })
    return draft
  }
  async function saveSupport(input: { subject: string; body: string }): Promise<void> {
    const captured = capture()
    const draft = { id: uid('local-support'), subject: required(input.subject, 'Тема', 160), body: required(input.body, 'Сообщение', 10000), createdAt: new Date().toISOString() }
    await update(captured, state => { state.overlay.supportDrafts.unshift(draft); return changed(state, 'support.draft', draft.id, draft.subject) })
  }

  implementations.current = { refresh, saveCar, saveProfile, saveCompany, saveMaintenance, addWishlist, completeWishlist, markNotificationRead, reviewRequest, saveClientNote, saveVisitDraft, saveSupport }
  const actions = useMemo<Actions>(() => ({
    refresh: () => implementations.current!.refresh(), saveCar: input => implementations.current!.saveCar(input), saveProfile: patch => implementations.current!.saveProfile(patch), saveCompany: patch => implementations.current!.saveCompany(patch),
    saveMaintenance: (carId, category, patch) => implementations.current!.saveMaintenance(carId, category, patch), addWishlist: input => implementations.current!.addWishlist(input), completeWishlist: id => implementations.current!.completeWishlist(id), markNotificationRead: id => implementations.current!.markNotificationRead(id), reviewRequest: (id, status) => implementations.current!.reviewRequest(id, status), saveClientNote: (id, note, discount) => implementations.current!.saveClientNote(id, note, discount), saveVisitDraft: input => implementations.current!.saveVisitDraft(input), saveSupport: input => implementations.current!.saveSupport(input),
  }), [])

  useEffect(() => {
    alive.current = true
    const captured = { ...identity.current }
    for (const controller of controllers.current) controller.abort()
    controllers.current.clear(); pending.current = null; readGeneration.current += 1
    if (!scope || !coreRef.current.session) { setView({ key: scope, state: null, ready: true, error: null }); return }
    setView({ key: scope, state: null, ready: false, error: null })
    void serialize(async () => {
      try {
        const store = await openAccountStore(scope)
        assertCurrent(captured)
        let next = await store.readWorkspace()
        if (!next) {
          next = coreRef.current.mode === 'demo' ? demoWorkspace(coreRef.current.session!, coreRef.current.cars) : emptyWorkspace(coreRef.current.session)
          await store.writeWorkspace(next)
        }
        next = { ...next, overlay: { ...next.overlay, localCars: await restoreLocalCarPhotos(next.overlay.localCars, scope) } }
        assertCurrent(captured)
        stored.current = next
        setView({ key: scope, state: next, ready: true, error: null })
        if (coreRef.current.mode === 'live') void actions.refresh()
      } catch (error) {
        if (current(captured)) setView({ key: scope, state: null, ready: true, error: errorMessage(error) })
      }
    })
    return () => { for (const controller of controllers.current) controller.abort(); controllers.current.clear(); readGeneration.current += 1 }
  }, [scope, actions])

  useEffect(() => {
    if (core.offlineSimulation || core.syncStatus === 'offline') {
      for (const controller of controllers.current) controller.abort()
      controllers.current.clear(); pending.current = null; readGeneration.current += 1
    } else if (core.syncStatus === 'synced') void actions.refresh()
  }, [scope, core.syncStatus, core.lastSyncedAt, core.offlineSimulation, actions])
  useEffect(() => () => { alive.current = false; identity.current.generation += 1; for (const controller of controllers.current) controller.abort() }, [])

  const visible = view.key === scope && view.state ? view.state : emptyWorkspace(core.session)
  const merged = mergeWorkspace(visible)
  return <Context.Provider value={{ ...merged, ...actions, ready: core.ready && (!scope || view.key === scope && view.ready), supportDrafts: visible.overlay.supportDrafts, localCars: visible.overlay.localCars, localVisits: visible.overlay.localVisits, localChanges: visible.localChanges, error: view.key === scope ? view.error : null }}>{children}</Context.Provider>
}

export function useWorkspace(): WorkspaceContextValue {
  const value = useContext(Context)
  if (!value) throw new Error('useWorkspace requires WorkspaceProvider')
  return value
}
