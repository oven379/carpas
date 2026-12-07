import type { VisitRecord } from './types'
import type { LocalChange } from './workspace'

export function visitMatchesFilter(visit: VisitRecord, filter: 'all' | 'owner' | 'service'): boolean {
  return filter === 'all' || (filter === 'owner' ? visit.source === 'owner' : visit.source !== 'owner')
}
export function localChangeCount(coreDrafts: number, localVisits: number, changes: LocalChange[]): number {
  return coreDrafts + localVisits + changes.filter(change => change.kind !== 'visit.draft').length
}
const positive = (value: unknown) => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0
export function orderTotals(visit: VisitRecord): { works: number; parts: number; total: number } {
  const works = (visit.workItems || []).reduce((sum, item) => sum + positive(item.qty) * positive(item.price), 0)
  const parts = (visit.partsItems || []).reduce((sum, item) => sum + Math.max(0, positive(item.qty) * positive(item.price) - positive(item.discount)), 0)
  return { works, parts, total: works + parts }
}
