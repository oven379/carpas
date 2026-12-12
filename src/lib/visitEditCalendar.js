/**
 * Должен совпадать с backend config `app.visit_edit_timezone` (по умолчанию Europe/Moscow).
 */
export const VISIT_EDIT_CALENDAR_TZ = 'Europe/Moscow'

function calendarYmdInTz(isoOrMs, timeZone) {
  const d = typeof isoOrMs === 'number' ? new Date(isoOrMs) : new Date(isoOrMs)
  if (Number.isNaN(d.getTime())) return null
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}

/** Сервис правит подтверждённый визит только в день, когда его внёс (передаётся createdAt). */
export function isSameCalendarDayAsVisit(visitIsoAt, nowMs = Date.now()) {
  if (!visitIsoAt) return false
  const visitDay = calendarYmdInTz(visitIsoAt, VISIT_EDIT_CALENDAR_TZ)
  const today = calendarYmdInTz(nowMs, VISIT_EDIT_CALENDAR_TZ)
  return Boolean(visitDay && today && visitDay === today)
}

/** Подсказка под заголовком формы, когда визит открыт только на просмотр. */
export function visitReadonlyFormNotice(mode, event) {
  if (!event) return ''
  if (mode === 'owner') {
    if (event.source === 'service') {
      return 'Запись добавлена сервисом. Редактирование недоступно — только просмотр.'
    }
    return 'Редактирование доступно в течение 3 часов с момента последнего сохранения записи.'
  }
  if (mode === 'detailing' && event.source === 'service') {
    return 'Визит можно править только в день, когда его внесли (по московскому времени). Сейчас открыт просмотр.'
  }
  return ''
}

/** Самая ранняя дата визита, которую может поставить сервис: месяц назад (YYYY-MM-DD, по Москве). */
export function serviceVisitMinDate(nowMs = Date.now()) {
  const today = calendarYmdInTz(nowMs, VISIT_EDIT_CALENDAR_TZ)
  const [y, m, d] = today.split('-').map(Number)
  const lastDay = new Date(Date.UTC(y, m - 1, 0)).getUTCDate()
  const pm = m === 1 ? 12 : m - 1
  const py = m === 1 ? y - 1 : y
  return `${py}-${String(pm).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`
}
