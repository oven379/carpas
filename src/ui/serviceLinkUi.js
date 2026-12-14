/** Чистая логика подписей «сервис / владелец» для карточки авто и списка детейлинга. */

function normEmail(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
}

/** Карточка ведётся только у детейлинга (владелец в приложении не привязан). Плашку в UI кабинета не показываем — авто и так в списке сервиса. */

/** Владелец привязал аккаунт к машине (email на карточке). */
export function detailingCarHasLinkedOwner(car) {
  return Boolean(normEmail(car?.ownerEmail))
}

/** Сегмент URL публичной страницы детейлинга: транслит slug или fallback на id. */
export function publicDetailingUrlSegment(detOrCar) {
  if (!detOrCar || typeof detOrCar !== 'object') return ''
  const slug = String(detOrCar.publicSlug || detOrCar.detailingPublicSlug || '').trim()
  const id = String(detOrCar.id || detOrCar.detailingId || '').trim()
  return slug || id || ''
}

export function publicDetailingPath(detOrCar) {
  const seg = publicDetailingUrlSegment(detOrCar)
  return seg ? `/d/${encodeURIComponent(seg)}` : '/'
}

/**
 * Куда вести кнопку бренда детейлинга: внешний website или публичная страница /d/:slug.
 * @returns {{ kind: 'external', href: string } | { kind: 'app', to: string } | null}
 */
export function detailingBrandHref(det) {
  if (!det) return null
  const w = String(det.website || '').trim()
  if (w) {
    const href = /^https?:\/\//i.test(w) ? w : `https://${w}`
    return { kind: 'external', href }
  }
  const seg = publicDetailingUrlSegment(det)
  if (seg) return { kind: 'app', to: `/d/${encodeURIComponent(seg)}` }
  return null
}
