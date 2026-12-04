import { randomUUID } from 'node:crypto'

export const MAINTENANCE_DEFAULTS = {
  oil: { intervalMonths: null, intervalDays: null, intervalKm: 7500 },
  inspection: { intervalMonths: 3, intervalDays: null, intervalKm: null },
  wash: { intervalMonths: null, intervalDays: 14, intervalKm: null },
}

export function maintenanceDueAt(item) {
  if (item.key === 'oil') return null
  const due = new Date(item.completedAt)
  if (item.intervalMonths) {
    const day = due.getUTCDate()
    due.setUTCDate(1)
    due.setUTCMonth(due.getUTCMonth() + item.intervalMonths)
    const lastDay = new Date(Date.UTC(due.getUTCFullYear(), due.getUTCMonth() + 1, 0)).getUTCDate()
    due.setUTCDate(Math.min(day, lastDay))
  } else {
    due.setUTCDate(due.getUTCDate() + item.intervalDays)
  }
  return due
}

export function maintenanceProgress(item, mileage, now = new Date()) {
  if (item.hasData === false) return { ...item, completedAt: null, completedMileageKm: null, remainingPercent: null, remainingKm: null, status: 'empty', dueAt: null, reminderAt: null, reminderDue: false }
  const start = new Date(item.completedAt)
  const due = maintenanceDueAt(item)
  const timeRemaining = due ? (due - now) / (due - start) * 100 : 100
  const remainingKm = item.intervalKm == null ? null : item.completedMileageKm + item.intervalKm - mileage
  const kmRemaining = remainingKm == null ? 100 : remainingKm / item.intervalKm * 100
  const raw = Math.max(0, Math.min(100, timeRemaining, kmRemaining))
  const remainingPercent = Math.round(raw * 10) / 10
  return {
    ...item,
    editable: true,
    serviceName: null,
    remainingPercent,
    remainingKm,
    status: remainingPercent >= 55 ? 'green' : remainingPercent >= 15 ? 'yellow' : 'red',
    reminderPercent: item.reminderPercent ?? 20,
    reminderDue: remainingPercent <= (item.reminderPercent ?? 20),
    intervalMonths: item.key === 'oil' ? null : item.intervalMonths,
    dueAt: due?.toISOString() ?? null,
    reminderAt: due ? new Date(+start + (+due - start) * (1 - (item.reminderPercent ?? 20) / 100)).toISOString() : null,
  }
}

export function initialMaintenance(mileage, now = new Date()) {
  return Object.entries(MAINTENANCE_DEFAULTS).map(([key, interval]) => ({
    key, ...interval, reminderPercent: 20, completedAt: now.toISOString(), completedMileageKm: mileage, cycleId: randomUUID(),
  }))
}
