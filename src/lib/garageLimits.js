/** Утилиты списка авто в гараже владельца (лимита на число автомобилей нет). */

/** Убирает повторы по `id` в ответе API (защита от дублей в списке при сбоях клиента). */
export function dedupeCarsById(cars) {
  const seen = new Set()
  const out = []
  for (const c of Array.isArray(cars) ? cars : []) {
    const id = c?.id
    if (id == null || id === '') continue
    const k = String(id)
    if (seen.has(k)) continue
    seen.add(k)
    out.push(c)
  }
  return out
}
