import { RU_CAR_CATALOG, RU_MODEL_OVERRIDES } from './carCatalogRu.js'

function normKey(s) {
  return String(s || '').trim().toLowerCase()
}

const ruModelsByMakeKey = new Map(Object.entries(RU_CAR_CATALOG).map(([make, models]) => [normKey(make), models]))

/** Уникальные непустые строки без учёта регистра (побеждает первое написание), по алфавиту. */
export function uniqSorted(list) {
  const byKey = new Map()
  for (const raw of list) {
    const v = String(raw || '').trim()
    if (v && !byKey.has(normKey(v))) byKey.set(normKey(v), v)
  }
  return Array.from(byKey.values()).sort((a, b) => a.localeCompare(b, 'ru'))
}

/**
 * Список марок: пакет + российский справочник + введённые пользователем.
 * Написание из пакета приоритетнее (марка «BMW» не задвоится как «Bmw»).
 */
export function mergeMakes(packageLabels, customMakes = []) {
  return uniqSorted([...(packageLabels || []), ...Object.keys(RU_CAR_CATALOG), ...(customMakes || [])])
}

const overridesByMakeKey = new Map(
  Object.entries(RU_MODEL_OVERRIDES).map(([make, models]) => [normKey(make), models]),
)

/** Если для марки задан свой список моделей, список из пакета не используется (иначе null). */
export function overrideModelsForMake(make) {
  return overridesByMakeKey.get(normKey(make)) || null
}

/** Модели марки из российского справочника (без учёта регистра марки). */
export function ruModelsForMake(make) {
  return ruModelsByMakeKey.get(normKey(make)) || []
}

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
