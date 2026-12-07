/** Служебный пункт mobile.de «Другое» — пользователь и так может ввести свою модель вручную. */
const SKIP_LABELS = new Set(['andere'])

/**
 * Плоский список названий моделей из файла `@al-bani/car-brands/assets/model/<id>.json`.
 * У части марок (BMW, Mercedes-Benz, Audi…) модели сгруппированы по сериям:
 * `{ optgroupLabel, items: [{ label: '3er Reihe (All)', isGroup: true }, { label: '320' }, …] }` —
 * группы раскрываем, а пункты «вся серия» (`isGroup`) пропускаем.
 */
export function extractModelLabels(data) {
  const out = []
  for (const entry of Array.isArray(data) ? data : []) {
    const items = Array.isArray(entry?.items) ? entry.items : [entry]
    for (const item of items) {
      if (!item || item.isGroup) continue
      const label = String(item.label || '').trim()
      if (label && !SKIP_LABELS.has(label.toLowerCase())) out.push(label)
    }
  }
  return out
}
