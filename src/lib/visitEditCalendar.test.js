import test from 'node:test'
import assert from 'node:assert/strict'
import { isSameCalendarDayAsVisit, serviceVisitMinDate } from './visitEditCalendar.js'

test('сервис ставит дату визита не раньше чем месяц назад', () => {
  assert.equal(serviceVisitMinDate(Date.parse('2026-12-12T10:00:00Z')), '2026-11-12')
  assert.equal(serviceVisitMinDate(Date.parse('2026-01-15T10:00:00Z')), '2025-12-15')
  assert.equal(serviceVisitMinDate(Date.parse('2026-03-31T10:00:00Z')), '2026-02-28')
})

test('день по Москве: поздний вечер UTC — уже следующий день', () => {
  assert.equal(isSameCalendarDayAsVisit('2026-12-12T22:30:00Z', Date.parse('2026-12-13T08:00:00Z')), true)
  assert.equal(isSameCalendarDayAsVisit('2026-12-11T10:00:00Z', Date.parse('2026-12-12T10:00:00Z')), false)
})
