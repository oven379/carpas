/** Oil is measured by distance; inspection and washing use their time interval. */
export function maintenanceDisplayPercent(item) {
  if (!item?.completedAt) return null
  if (item.key === 'oil' && item.remainingKm != null && Number(item.intervalKm) > 0) {
    return Math.round(Math.max(0, Math.min(100, Number(item.remainingKm) / Number(item.intervalKm) * 100)) * 10) / 10
  }
  return item.remainingPercent
}

export function maintenanceDisplayStatus(percent) {
  if (percent == null) return 'empty'
  if (percent >= 100) return 'green'
  return percent >= 15 ? 'yellow' : 'red'
}
