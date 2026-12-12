import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveEffectiveMileageKm, resolveMaxVisitMileageKm, resolveMinMileageKmForVisitForm, resolveVisitMileageRange, visitMileageError } from './carMileage.js'

test('current mileage uses maximum card or finalized owner and service visit, excluding drafts', () => {
  const events = [{ id: 'a', source: 'owner', mileageKm: 12000 }, { id: 'b', source: 'service', mileageKm: 15000 }, { id: 'draft', isDraft: true, mileageKm: 90000 }]
  assert.equal(resolveEffectiveMileageKm({ mileageKm: 10000 }, events), 15000)
  assert.equal(resolveEffectiveMileageKm({ mileageKm: 18000 }, events), 18000)
  assert.equal(resolveMinMileageKmForVisitForm({ mileageKm: 10000 }, events, 'b'), 15000)
  assert.equal(resolveEffectiveMileageKm({ mileageKm: 18000 }, []), 18000)
})

test('visit mileage must fit between earlier and later records by date', () => {
  const events = [
    { id: 'a', at: '2026-01-10T10:00:00Z', mileageKm: 40000 },
    { id: 'b', at: '2026-11-10T10:00:00Z', mileageKm: 60000 },
    { id: 'd', at: '2026-12-01T10:00:00Z', mileageKm: 99000, isDraft: true },
  ]
  assert.deepEqual(resolveVisitMileageRange(events, '2025-06-01T12:00:00Z', null), { min: 0, max: 40000 })
  assert.deepEqual(resolveVisitMileageRange(events, '2026-06-01T12:00:00Z', null), { min: 40000, max: 60000 })
  assert.deepEqual(resolveVisitMileageRange(events, '2026-12-12T12:00:00Z', null), { min: 60000, max: null })
  assert.deepEqual(resolveVisitMileageRange(events, '2026-11-10T10:00:00Z', 'b'), { min: 40000, max: null })
  assert.equal(visitMileageError(50000, { min: 40000, max: 60000 }), '')
  assert.match(visitMileageError(70000, { min: 40000, max: 60000 }), /от 40\s000 до 60\s000 км/)
  assert.equal(resolveMaxVisitMileageKm(events), 60000)
})
