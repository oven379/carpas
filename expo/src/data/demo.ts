import type { AccountSnapshot, Session } from '../domain/types'

export const DEMO_SESSION: Session = { role: 'owner', email: 'demo@carpas.local', name: 'Александр', accountId: 'native-preview-v1' }
export const DEMO_ENVIRONMENT = 'carpas-local-demo://v1'

/** Bundled data: opening this garage never requires a request to an external server. */
export function demoSnapshot(): AccountSnapshot {
  return {
    schemaVersion: 1,
    lastSyncedAt: null,
    cars: [
      { id: 'demo-lexus', make: 'Lexus', model: 'RX 350', year: 2019, mileageKm: 84750, plate: 'А777АА', plateRegion: '777', color: 'Белый', hero: '', vin: 'JTJBZMCA0K2012345' },
      { id: 'demo-porsche', make: 'Porsche', model: 'Macan', year: 2020, mileageKm: 42600, plate: 'М911ММ', plateRegion: '197', color: 'Серый', hero: '', vin: 'WP1ZZZ95ZLLB12345' },
    ],
    eventsByCar: {
      'demo-lexus': [
        { id: 'demo-lexus-visit-1', title: 'Плановое техническое обслуживание', type: 'visit', at: '2026-11-28T10:00:00.000Z', mileageKm: 84750, services: [], maintenanceServices: ['Замена масла и фильтра', 'Диагностика ходовой'], note: 'Заменены масло двигателя и масляный фильтр. Следующее ТО через 10 000 км.', isDraft: false, source: 'service' },
        { id: 'demo-lexus-visit-2', title: 'Детейлинг и защита кузова', type: 'visit', at: '2026-10-12T09:00:00.000Z', mileageKm: 82100, services: ['Полировка кузова', 'Керамическое покрытие'], maintenanceServices: [], note: 'Восстановительная полировка и защитное покрытие кузова.', isDraft: false, source: 'service' },
        { id: 'demo-lexus-visit-3', title: 'Сезонная замена колёс', type: 'visit', at: '2026-09-30T12:00:00.000Z', mileageKm: 81200, services: [], maintenanceServices: ['Шиномонтаж', 'Балансировка колёс'], note: 'Проверено давление в шинах.', isDraft: false, source: 'owner' },
      ],
      'demo-porsche': [
        { id: 'demo-porsche-visit-1', title: 'Техническое обслуживание', type: 'visit', at: '2026-11-15T11:00:00.000Z', mileageKm: 42600, services: [], maintenanceServices: ['Замена масла и фильтров'], note: 'Плановое обслуживание по регламенту.', isDraft: false, source: 'service' },
        { id: 'demo-porsche-visit-2', title: 'Комплексная мойка', type: 'visit', at: '2026-11-02T09:00:00.000Z', mileageKm: 41900, services: ['Мойка кузова', 'Уборка салона'], maintenanceServices: [], note: 'Бережная мойка и уход за салоном.', isDraft: false, source: 'service' },
      ],
    },
    documentsByCar: {
      'demo-lexus': [
        { id: 'demo-lexus-doc-1', title: 'Заказ-наряд · ТО 28 ноября', kind: 'pdf', url: '' },
        { id: 'demo-lexus-doc-2', title: 'Гарантия на защитное покрытие', kind: 'pdf', url: '' },
      ],
      'demo-porsche': [{ id: 'demo-porsche-doc-1', title: 'Заказ-наряд · ТО 15 ноября', kind: 'pdf', url: '' }],
    },
  }
}

/** Repair only the original bundled placeholders, never a real or user-edited VIN. */
export function normalizeDemoSnapshot(snapshot: AccountSnapshot): AccountSnapshot {
  let changed = false
  const cars = snapshot.cars.map(car => {
    const vin = car.id === 'demo-lexus' && car.vin === 'DEMOLEXUS00000001' ? 'JTJBZMCA0K2012345'
      : car.id === 'demo-porsche' && car.vin === 'DEMOPORSCHE000001' ? 'WP1ZZZ95ZLLB12345' : car.vin
    if (vin === car.vin) return car
    changed = true
    return { ...car, vin }
  })
  return changed ? { ...snapshot, cars } : snapshot
}
