export type AccountRole = 'owner' | 'partner'
export type SyncStatus = 'offline' | 'syncing' | 'synced' | 'error'
export type AppMode = 'demo' | 'live' | null

export interface Session {
  role: AccountRole
  email: string
  name: string
  accountId: string
}

export interface CarRecord {
  id: string
  make: string
  model: string
  year: number | null
  mileageKm: number
  plate: string
  plateRegion: string
  color: string
  hero: string
  localHeroKey?: string
  remoteHero?: string
  heroCacheKey?: string
  vin: string
}

export type ServiceItem = string | { name?: string; title?: string; price?: number; [key: string]: unknown }

export interface OrderLine { title: string; qty: number; price: number; discount?: number; number?: string }

export interface VisitRecord {
  id: string
  title: string
  type: string
  at: string
  mileageKm: number
  services: ServiceItem[]
  maintenanceServices: ServiceItem[]
  note: string
  isDraft: boolean
  source: string
  workItems?: OrderLine[]
  partsItems?: OrderLine[]
  warrantyText?: string
}

export interface DocumentRecord {
  id: string
  title: string
  kind: string
  url: string
}

export interface DraftRecord extends VisitRecord {
  carId: string
  createdAt: string
  localOnly: true
}

export interface SaveDraftInput {
  carId: string
  title: string
  note: string
  mileageKm?: number
  at?: string
}

export interface AccountSnapshot {
  schemaVersion: 1
  cars: CarRecord[]
  eventsByCar: Record<string, VisitRecord[]>
  documentsByCar: Record<string, DocumentRecord[]>
  lastSyncedAt: string | null
}

export function emptySnapshot(): AccountSnapshot {
  return { schemaVersion: 1, cars: [], eventsByCar: {}, documentsByCar: {}, lastSyncedAt: null }
}

export interface RegistrationInput {
  role: AccountRole
  email: string
  password?: string
  name: string
  phone?: string
  contactName?: string
  businessType?: string
  city?: string
  address?: string
}
export interface RegistrationResult { pendingVerification?: boolean; message: string }
