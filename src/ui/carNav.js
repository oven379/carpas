/**
 * Подпись крошки «назад к списку» для владельца.
 */
export function ownerGarageListCrumbLabel(listReturnPath) {
  const p = String(listReturnPath || '')
  if (p === '/garage' || p.startsWith('/garage?') || p === '/cars' || p.startsWith('/cars?')) return 'Гараж'
  return 'Гараж'
}

/**
 * Куда возвращаться из карточки авто: учитываем ?from= из кабинета/гаража (только безопасные пути).
 */
export function resolveCarListReturnPath(mode, fromParam) {
  const garage = mode === 'owner' ? '/garage' : '/detailing'
  const raw = String(fromParam || '').trim()
  if (!raw) return garage
  let decoded = raw
  if (!raw.startsWith('/')) {
    try {
      decoded = decodeURIComponent(raw)
    } catch {
      return garage
    }
  }

  const pathname = decoded.split('?')[0]
  if (mode === 'detailing') {
    if (['/detailing', '/detailing/clients', '/requests'].includes(pathname)) return decoded
    return garage
  }
  if (pathname === '/garage') return decoded
  if (pathname === '/cars') return '/garage'
  return garage
}

/** Суффикс ?from=… для ссылок с карточки на историю / документы / редактирование. */
export function buildCarFromQuery(fromParam) {
  const v = String(fromParam || '').trim()
  if (!v) return ''
  try {
    return `?from=${encodeURIComponent(v)}`
  } catch {
    return ''
  }
}

/** Путь /car/:id/<sub> с сохранением from и доп. query (например new=1). */
export function buildCarSubRoutePath(carId, sub, fromParam, extra = {}) {
  const p = new URLSearchParams()
  const v = String(fromParam || '').trim()
  if (v) p.set('from', v)
  for (const [k, val] of Object.entries(extra)) {
    if (val != null && String(val) !== '') p.set(k, String(val))
  }
  const q = p.toString()
  return q ? `/car/${carId}/${sub}?${q}` : `/car/${carId}/${sub}`
}
