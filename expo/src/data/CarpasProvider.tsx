import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AppState } from 'react-native'
import NetInfo from '@react-native-community/netinfo'
import { emptySnapshot } from '../domain/types'
import type { AccountRole, AccountSnapshot, RegistrationInput, RegistrationResult, AppMode, CarRecord, DocumentRecord, DraftRecord, SaveDraftInput, Session, SyncStatus, VisitRecord } from '../domain/types'
import { API_BASE_URL, ApiError, createCarpasApi } from './api'
import { openAccountStore } from './database'
import { DEMO_ENVIRONMENT, DEMO_SESSION, demoSnapshot, normalizeDemoSnapshot } from './demo'
import { RequestFence } from './fence'
import { accountScope } from './sqliteStore'
import { consumeLegacyIdentity, forgetIdentity, forgetSavedIdentity, persistIdentity, readLegacyCandidates, readSavedIdentity } from './sessionStore'
import { resolveLegacyCandidate } from './legacySession'
import type { LegacyCandidate } from './legacySession'
import { cacheCarHeroes, restoreHeroCache } from './heroCache'
import type { SavedIdentity } from './sessionStore'

export interface CarpasContextValue {
  ready: boolean
  session: Session | null
  mode: AppMode
  cars: CarRecord[]
  eventsByCar: Record<string, VisitRecord[]>
  documentsByCar: Record<string, DocumentRecord[]>
  drafts: DraftRecord[]
  syncStatus: SyncStatus
  lastSyncedAt: string | null
  error: string | null
  offlineSimulation: boolean
  openDemo(role?: AccountRole): Promise<void>
  login(email: string, password: string, role: AccountRole): Promise<void>
  registerAccount(input: RegistrationInput): Promise<RegistrationResult>
  requestPasswordReset(email: string, role: AccountRole): Promise<{ message: string }>
  logout(): Promise<void>
  refresh(): Promise<void>
  loadCar(carId: string): Promise<void>
  saveDraft(input: SaveDraftInput): Promise<DraftRecord>
  setOfflineSimulation(value: boolean): void
}

const CarpasContext = createContext<CarpasContextValue | null>(null)
const api = createCarpasApi()
class CancelledAction extends Error { constructor() { super('Действие отменено после смены аккаунта.') } }
function message(error: unknown): string { return error instanceof Error ? error.message : 'Не удалось прочитать или сохранить данные.' }
function draftId(): string {
  const crypto = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
  return `local-${crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`}`
}
function identityFor(mode: 'demo' | 'live', session: Session, token: string): SavedIdentity {
  const apiBaseUrl = mode === 'demo' ? DEMO_ENVIRONMENT : API_BASE_URL
  return { version: 2, mode, session, token, apiBaseUrl, scope: accountScope(apiBaseUrl, session.role, session.accountId) }
}

export function CarpasProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [mode, setMode] = useState<AppMode>(null)
  const [snapshot, setSnapshot] = useState<AccountSnapshot>(emptySnapshot)
  const [drafts, setDrafts] = useState<DraftRecord[]>([])
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('offline')
  const [error, setError] = useState<string | null>(null)
  const [offlineSimulation, setOfflineState] = useState(false)
  const fence = useRef(new RequestFence()).current
  const readFence = useRef(new RequestFence()).current
  const alive = useRef(true)
  const active = useRef<SavedIdentity | null>(null)
  const cache = useRef<AccountSnapshot>(emptySnapshot())
  const network = useRef(true)
  const simulatedOffline = useRef(false)
  const authBlocked = useRef(false)
  const controllers = useRef(new Set<AbortController>())
  const storageQueue = useRef<Promise<unknown>>(Promise.resolve())
  const refreshPending = useRef<{ generation: number; cycle: number; promise: Promise<void> } | null>(null)
  const carPending = useRef(new Map<string, { generation: number; cycle: number; promise: Promise<void> }>())
  const pendingCount = useRef(0)
  const pullError = useRef<string | null>(null)
  const pendingLegacy = useRef<LegacyCandidate[]>([])
  const migrationPending = useRef<{ cycle: number; promise: Promise<void> } | null>(null)
  const autoPull = useRef<() => void>(() => {})

  function current(generation: number): boolean { return alive.current && fence.isCurrent(generation) }
  function connected(): boolean { return network.current && !simulatedOffline.current }
  function assertCurrent(generation: number) { if (!current(generation)) throw new CancelledAction() }

  function serialize<T>(work: () => Promise<T>): Promise<T> {
    const result = storageQueue.current.then(work, work)
    storageQueue.current = result.catch(() => {})
    return result
  }

  function cancelRequests() {
    readFence.reset()
    for (const controller of controllers.current) controller.abort()
    controllers.current.clear()
    refreshPending.current = null
    carPending.current.clear()
    pendingCount.current = 0
  }

  function beginIdentityChange(): number {
    const generation = fence.reset()
    cancelRequests()
    active.current = null
    pendingLegacy.current = []
    authBlocked.current = false
    pullError.current = null
    cache.current = emptySnapshot()
    setSnapshot(cache.current)
    setSession(null)
    setMode(null)
    setDrafts([])
    setError(null)
    setSyncStatus(connected() ? 'synced' : 'offline')
    return generation
  }

  async function enter(identity: SavedIdentity, generation: number, save: boolean) {
    await serialize(async () => {
      assertCurrent(generation)
      const store = await openAccountStore(identity.scope)
      let restored = await store.readSnapshot()
      if (!restored && identity.mode === 'demo') {
        restored = demoSnapshot()
        await store.writeSnapshot(restored)
      }
      if (restored && identity.mode === 'demo') {
        const normalized = normalizeDemoSnapshot(restored)
        if (normalized !== restored) { restored = normalized; await store.writeSnapshot(restored) }
      }
      if (restored) restored = await restoreHeroCache(restored, identity.scope)
      const savedDrafts = await store.readDrafts()
      assertCurrent(generation)
      if (save) await persistIdentity(identity)
      assertCurrent(generation)
      active.current = identity
      cache.current = restored ?? emptySnapshot()
      setSnapshot(cache.current)
      setDrafts(savedDrafts)
      setSession({ ...identity.session })
      setMode(identity.mode)
      setError(null)
      setSyncStatus(connected() ? 'synced' : 'offline')
      setReady(true)
    })
  }

  async function commit(generation: number, identity: SavedIdentity, update: (previous: AccountSnapshot) => AccountSnapshot) {
    await serialize(async () => {
      assertCurrent(generation)
      if (active.current?.scope !== identity.scope) throw new CancelledAction()
      const next = update(cache.current)
      const store = await openAccountStore(identity.scope)
      assertCurrent(generation)
      await store.writeSnapshot(next)
      assertCurrent(generation)
      cache.current = next
      setSnapshot(next)
    })
  }

  function startPull() {
    pendingCount.current += 1
    if (pendingCount.current === 1) { pullError.current = null; setError(null) }
    setSyncStatus('syncing')
  }

  function failPull(caught: unknown, generation: number) {
    if (!current(generation) || caught instanceof CancelledAction) return
    if (!connected()) { setSyncStatus('offline'); return }
    if (caught instanceof ApiError && caught.status === 401) authBlocked.current = true
    pullError.current = message(caught)
    setError(pullError.current)
  }

  function finishPull(generation: number, cycle: number) {
    if (!current(generation) || !readFence.isCurrent(cycle)) return
    pendingCount.current = Math.max(0, pendingCount.current - 1)
    if (!pendingCount.current) setSyncStatus(!connected() ? 'offline' : pullError.current ? 'error' : 'synced')
  }

  async function refresh(): Promise<void> {
    const identity = active.current
    if (!identity) return
    const generation = fence.current()
    const cycle = readFence.current()
    if (identity.mode === 'demo') { setSyncStatus(connected() ? 'synced' : 'offline'); return }
    if (!connected()) { setSyncStatus('offline'); return }
    if (authBlocked.current) return
    if (refreshPending.current?.generation === generation && refreshPending.current.cycle === cycle) return refreshPending.current.promise
    const controller = new AbortController()
    controllers.current.add(controller)
    const carsTicket = readFence.ticket('cars')
    startPull()
    const promise = (async () => {
      try {
        const cars = await api.cars(identity.token, identity.session.role, controller.signal)
        assertCurrent(generation)
        const loaded: { carId: string; events: VisitRecord[]; documents: DocumentRecord[]; current: () => boolean }[] = []
        // Bound concurrency to two HTTP requests. Do not mark a partial snapshot as synced.
        for (const car of cars) {
          const ticket = readFence.ticket(`car:${car.id}`)
          const [events, documents] = await Promise.all([
            api.events(identity.token, identity.session.role, car.id, controller.signal),
            api.documents(identity.token, identity.session.role, car.id, controller.signal),
          ])
          assertCurrent(generation)
          loaded.push({ carId: car.id, events, documents, current: ticket.current })
        }
        if (!carsTicket.current()) return
        const cachedCars = await cacheCarHeroes(cars, identity.scope, identity.apiBaseUrl, controller.signal)
        assertCurrent(generation)
        if (!carsTicket.current()) return
        await commit(generation, identity, previous => {
          if (!carsTicket.current()) return previous
          const ids = new Set(cars.map(car => car.id))
          const eventsByCar = Object.fromEntries(Object.entries(previous.eventsByCar).filter(([id]) => ids.has(id)))
          const documentsByCar = Object.fromEntries(Object.entries(previous.documentsByCar).filter(([id]) => ids.has(id)))
          for (const item of loaded) {
            if (item.current()) { eventsByCar[item.carId] = item.events; documentsByCar[item.carId] = item.documents }
          }
          return { schemaVersion: 1, cars: cachedCars, eventsByCar, documentsByCar, lastSyncedAt: new Date().toISOString() }
        })
      } catch (caught) { if (carsTicket.current()) failPull(caught, generation) }
      finally {
        controllers.current.delete(controller)
        if (refreshPending.current?.generation === generation && refreshPending.current.cycle === cycle) refreshPending.current = null
        finishPull(generation, cycle)
      }
    })()
    refreshPending.current = { generation, cycle, promise }
    return promise
  }

  async function loadCar(carId: string): Promise<void> {
    const identity = active.current
    if (!identity || identity.mode === 'demo' || !connected() || authBlocked.current) return
    if (!cache.current.cars.some(car => car.id === carId)) return
    const generation = fence.current()
    const cycle = readFence.current()
    const existing = carPending.current.get(carId)
    if (existing?.generation === generation && existing.cycle === cycle) return existing.promise
    const ticket = readFence.ticket(`car:${carId}`)
    const controller = new AbortController()
    controllers.current.add(controller)
    startPull()
    const promise = (async () => {
      try {
        const [events, documents] = await Promise.all([
          api.events(identity.token, identity.session.role, carId, controller.signal),
          api.documents(identity.token, identity.session.role, carId, controller.signal),
        ])
        assertCurrent(generation)
        if (!ticket.current()) return
        await commit(generation, identity, previous => {
          if (!previous.cars.some(car => car.id === carId) || !ticket.current()) return previous
          return { ...previous, eventsByCar: { ...previous.eventsByCar, [carId]: events }, documentsByCar: { ...previous.documentsByCar, [carId]: documents } }
        })
      } catch (caught) { if (ticket.current()) failPull(caught, generation) }
      finally {
        controllers.current.delete(controller)
        if (carPending.current.get(carId)?.generation === generation && carPending.current.get(carId)?.cycle === cycle) carPending.current.delete(carId)
        finishPull(generation, cycle)
      }
    })()
    carPending.current.set(carId, { generation, cycle, promise })
    return promise
  }

  async function login(email: string, password: string, role: AccountRole): Promise<void> {
    if (!email.trim() || !password) throw new Error('Укажите почту и пароль.')
    if (!connected()) throw new Error('Для первого входа требуется интернет. Офлайн-демо доступно без входа.')
    const generation = beginIdentityChange()
    const controller = new AbortController()
    controllers.current.add(controller)
    try {
      await serialize(async () => { assertCurrent(generation); await forgetSavedIdentity() })
      assertCurrent(generation)
      const result = await api.login(email, password, role, controller.signal)
      assertCurrent(generation)
      await enter(identityFor('live', result.session, result.token), generation, true)
      if (current(generation)) void refresh()
    } catch (caught) {
      if (current(generation)) { setError(message(caught)); setSyncStatus('error') }
      throw caught
    } finally { controllers.current.delete(controller) }
  }

  async function registerAccount(input: RegistrationInput): Promise<RegistrationResult> {
    if (!connected()) throw new Error('Для регистрации требуется интернет.')
    const generation = beginIdentityChange()
    const controller = new AbortController()
    controllers.current.add(controller)
    try {
      const result = await api.registerAccount(input, controller.signal)
      assertCurrent(generation)
      if (result.session && result.token) {
        await enter(identityFor('live', result.session, result.token), generation, true)
        if (current(generation)) void refresh()
      }
      return { ...(result.pendingVerification ? { pendingVerification: true } : {}), message: result.message }
    } catch (caught) {
      if (current(generation)) { setError(message(caught)); setSyncStatus('error') }
      throw caught
    } finally { controllers.current.delete(controller) }
  }

  async function requestPasswordReset(email: string, role: AccountRole): Promise<{ message: string }> {
    if (!connected()) throw new Error('Для восстановления пароля требуется интернет.')
    const generation = fence.current()
    const controller = new AbortController()
    controllers.current.add(controller)
    try {
      const result = await api.requestPasswordReset(email, role, controller.signal)
      assertCurrent(generation)
      return result
    } finally { controllers.current.delete(controller) }
  }

  async function openDemo(role: AccountRole = 'owner'): Promise<void> {
    const generation = beginIdentityChange()
    try {
      const demoSession = role === 'owner' ? DEMO_SESSION : { ...DEMO_SESSION, role, name: 'Бережно', email: 'partner-demo@carpas.local' }
      await enter(identityFor('demo', demoSession, ''), generation, true)
    } catch (caught) {
      if (current(generation)) { setReady(true); setError(message(caught)); setSyncStatus('error') }
      throw caught
    }
  }

  async function logout(): Promise<void> {
    const generation = beginIdentityChange()
    setReady(true)
    try {
      // Retain account-scoped SQLite drafts; forget only the credential binding.
      await serialize(async () => { assertCurrent(generation); await forgetIdentity() })
    } catch (caught) {
      if (current(generation)) { setError('Не удалось удалить сохранённый вход. Повторите выход.'); setSyncStatus('error') }
      throw caught
    }
  }

  async function saveDraft(input: SaveDraftInput): Promise<DraftRecord> {
    const identity = active.current
    if (!identity) throw new Error('Сначала откройте гараж.')
    const generation = fence.current()
    const car = cache.current.cars.find(item => item.id === input.carId)
    if (!car) throw new Error('Этот автомобиль недоступен в текущем гараже.')
    const title = input.title.trim()
    if (!title) throw new Error('Укажите название визита.')
    if (title.length > 255 || input.note.length > 10000) throw new Error('Сократите название или описание визита.')
    const mileageKm = input.mileageKm ?? car.mileageKm
    if (!Number.isInteger(mileageKm) || mileageKm < 0 || mileageKm > 100000000) throw new Error('Укажите корректный пробег.')
    const date = input.at ? new Date(input.at) : new Date()
    if (!Number.isFinite(date.getTime())) throw new Error('Укажите корректную дату.')
    const draft: DraftRecord = {
      id: draftId(), carId: car.id, title, note: input.note.trim(), mileageKm, at: date.toISOString(),
      type: 'visit', services: [], maintenanceServices: [], isDraft: true,
      source: identity.session.role === 'owner' ? 'owner' : 'service',
      localOnly: true, createdAt: new Date().toISOString(),
    }
    try {
      await serialize(async () => {
        assertCurrent(generation)
        if (active.current?.scope !== identity.scope) throw new CancelledAction()
        const store = await openAccountStore(identity.scope)
        assertCurrent(generation)
        await store.insertDraft(draft)
        const stored = await store.readDrafts()
        assertCurrent(generation)
        setDrafts(stored)
      })
      return draft
    } catch (caught) {
      if (current(generation)) setError('Не удалось сохранить черновик на устройстве. Проверьте свободное место.')
      throw caught
    }
  }

  function setOfflineSimulation(value: boolean) {
    simulatedOffline.current = value
    setOfflineState(value)
    // Fence network reads independently: changing connectivity must not cancel a local draft save.
    cancelRequests()
    pullError.current = null
    setError(null)
    setSyncStatus(connected() ? 'synced' : 'offline')
    if (connected()) autoPull.current()
  }

  async function migrateLegacy(): Promise<void> {
    if (!pendingLegacy.current.length || !connected() || authBlocked.current) return
    const cycle = readFence.current()
    if (migrationPending.current?.cycle === cycle) return migrationPending.current.promise
    const generation = fence.current()
    const candidates = [...pendingLegacy.current]
    const controller = new AbortController()
    controllers.current.add(controller)
    const promise = (async () => {
      try {
        const resolved = await resolveLegacyCandidate(candidates,
          candidate => api.identify(candidate.token, candidate.role, controller.signal),
          caught => caught instanceof ApiError && caught.status === 401)
        assertCurrent(generation)
        await enter(identityFor('live', resolved.identity, resolved.candidate.token), generation, true)
        await serialize(async () => { assertCurrent(generation); await consumeLegacyIdentity(resolved.candidate) })
        pendingLegacy.current = []
        if (current(generation)) void refresh()
      } catch (caught) {
        if (current(generation)) {
          if (caught instanceof ApiError && caught.status === 401) authBlocked.current = true
          setError(message(caught))
          setSyncStatus(connected() ? 'error' : 'offline')
        }
      } finally {
        controllers.current.delete(controller)
        if (migrationPending.current?.cycle === cycle) migrationPending.current = null
        if (current(generation)) setReady(true)
      }
    })()
    migrationPending.current = { cycle, promise }
    return promise
  }

  autoPull.current = () => {
    if (!alive.current || !connected()) return
    if (pendingLegacy.current.length) void migrateLegacy()
    else void refresh()
  }

  useEffect(() => {
    alive.current = true
    const generation = fence.current()
    void (async () => {
      try {
        const connection = await NetInfo.fetch().catch(() => null)
        if (connection) network.current = connection.isConnected !== false && connection.isInternetReachable !== false
        const saved = await readSavedIdentity()
        assertCurrent(generation)
        if (saved) {
          if (saved.mode === 'live' && saved.apiBaseUrl !== API_BASE_URL) throw new Error('Сохранённый аккаунт относится к другому API-окружению. Войдите снова.')
          await enter(saved, generation, false)
          if (current(generation)) autoPull.current()
          return
        }
        pendingLegacy.current = await readLegacyCandidates()
        assertCurrent(generation)
        if (pendingLegacy.current.length) {
          if (connected()) await migrateLegacy()
          else setError('Сохранённый вход найден. Для безопасного переноса аккаунта подключитесь к интернету.')
        }
      } catch (caught) {
        if (current(generation)) { setError(message(caught)); setSyncStatus('error') }
      } finally { if (current(generation)) setReady(true) }
    })()
    const unsubscribe = NetInfo.addEventListener(connection => {
      const wasConnected = network.current
      network.current = connection.isConnected !== false && connection.isInternetReachable !== false
      if (!connected()) { cancelRequests(); setSyncStatus('offline') }
      else if (!wasConnected) autoPull.current()
    })
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') autoPull.current() })
    return () => {
      alive.current = false
      fence.reset()
      cancelRequests()
      unsubscribe()
      subscription.remove()
    }
    // Lifecycle listeners dispatch through refs, so old renders cannot select a previous account.
  }, [])

  return (
    <CarpasContext.Provider value={{
      ready, session, mode, cars: snapshot.cars, eventsByCar: snapshot.eventsByCar,
      documentsByCar: snapshot.documentsByCar, drafts, syncStatus, lastSyncedAt: snapshot.lastSyncedAt,
      error, offlineSimulation, openDemo, login, registerAccount, requestPasswordReset, logout, refresh, loadCar, saveDraft, setOfflineSimulation,
    }}>
      {children}
    </CarpasContext.Provider>
  )
}

export function useCarpas(): CarpasContextValue {
  const context = useContext(CarpasContext)
  if (!context) throw new Error('useCarpas requires CarpasProvider')
  return context
}
