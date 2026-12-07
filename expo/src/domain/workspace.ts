import type { CarRecord, DraftRecord, SaveDraftInput, ServiceItem } from './types'

export interface WorkspaceProfile { name: string; email: string; phone: string; city: string; garagePrivate: boolean }
export interface WorkspaceCompany {
  name: string; businessType: string; contactName: string; phone: string; email: string; city: string; address: string
  description: string; inn: string; legalName: string; workingHours: string; website: string; workOrderEnabled: boolean
  warrantyText: string; services: string[]
}
export interface MaintenanceItem {
  category: string; title: string; completedAt: string; completedMileageKm: number; intervalKm: number | null
  remainingKm: number | null; remainingDays: number | null; progress: number; status: 'ok' | 'soon' | 'overdue'
}
export interface WishlistItem { id: string; carId: string; title: string; zone: string; note: string; completed: boolean }
export interface Notice { id: string; title: string; body: string; createdAt: string; readAt: string | null; kind: string }
export interface Request {
  id: string; title: string; description: string; carName: string; createdAt: string
  status: 'pending' | 'accepted' | 'rejected'; direction: 'incoming' | 'outgoing'
}
export interface CrmClient {
  id: string; carId: string; name: string; phone: string; carName: string; lastVisitAt: string; mileageKm: number
  visitsCount: number; totalRub: number | null; note: string; discountPercent: number
}
export interface LocalChange { id: string; kind: string; entityId: string; title: string; createdAt: string; status: 'local-only' }
export interface SupportDraft { id: string; subject: string; body: string; createdAt: string }
export interface WorkItem { title: string; qty: number; price: number; [key: string]: unknown }
export interface PartItem { title: string; qty: number; price: number; discount?: number; number?: string; [key: string]: unknown }
export interface WorkspaceVisitInput extends SaveDraftInput {
  services?: ServiceItem[]; workItems?: WorkItem[]; partsItems?: PartItem[]; warrantyText?: string
}
export interface WorkspaceVisit extends DraftRecord {
  workItems?: WorkItem[]; partsItems?: PartItem[]; warrantyText?: string
}
export interface WorkspaceRemote {
  profile: WorkspaceProfile; company: WorkspaceCompany
  maintenanceByCar: Record<string, MaintenanceItem[]>; wishlistByCar: Record<string, WishlistItem[]>
  notifications: Notice[]; requests: Request[]; clients: CrmClient[]
}
export interface WorkspaceOverlay {
  profile: Partial<WorkspaceProfile>; company: Partial<WorkspaceCompany>
  maintenanceByCar: Record<string, MaintenanceItem[]>; wishlistItems: WishlistItem[]; completedWishlistIds: string[]
  readNoticeIds: string[]; requestReviews: Record<string, Request['status']>
  clientNotes: Record<string, { note: string; discountPercent: number }>
  localCars: CarRecord[]; localVisits: WorkspaceVisit[]; supportDrafts: SupportDraft[]
}
export interface WorkspaceStored { schemaVersion: 1; remote: WorkspaceRemote; overlay: WorkspaceOverlay; localChanges: LocalChange[] }
export interface WorkspaceContextValue extends WorkspaceRemote {
  ready: boolean; supportDrafts: SupportDraft[]; localCars: CarRecord[]; localVisits: WorkspaceVisit[]; localChanges: LocalChange[]; error: string | null
  refresh(): Promise<void>
  saveCar(input: Partial<CarRecord> & { id?: string }): Promise<CarRecord>
  saveProfile(patch: Partial<WorkspaceProfile>): Promise<void>
  saveCompany(patch: Partial<WorkspaceCompany>): Promise<void>
  saveMaintenance(carId: string, category: string, patch: Partial<MaintenanceItem>): Promise<void>
  addWishlist(input: { carId: string; title: string; zone: string; note: string }): Promise<void>
  completeWishlist(id: string): Promise<void>
  markNotificationRead(id: string): Promise<void>
  reviewRequest(id: string, status: Request['status']): Promise<void>
  saveClientNote(id: string, note: string, discountPercent: number): Promise<void>
  saveVisitDraft(input: WorkspaceVisitInput): Promise<WorkspaceVisit>
  saveSupport(input: { subject: string; body: string }): Promise<void>
}
