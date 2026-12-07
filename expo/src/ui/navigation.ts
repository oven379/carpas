export type AppRoute =
  | { name: 'garage' | 'settings' | 'notifications' | 'requests' | 'support' | 'profile' | 'security' | 'car-create' | 'crm' | 'company' | 'tech-cards' | 'partner-home' }
  | { name: 'car' | 'history' | 'docs' | 'draft' | 'maintenance' | 'wishlist' | 'car-edit' | 'work-order'; carId: string }
  | { name: 'client'; clientId: string }
  | { name: 'tech-card'; slug: string }
export type LeaveGuard = (leave: () => void) => void
export interface Navigation {
  push(route: AppRoute): void
  back(): void
  replace(route: AppRoute): void
  setGuard?(guard: LeaveGuard | null): void
}
