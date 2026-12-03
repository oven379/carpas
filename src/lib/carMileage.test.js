import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveEffectiveMileageKm, resolveMinMileageKmForVisitForm } from './carMileage.js'

test('current mileage uses maximum card or finalized owner and service visit, excluding drafts', () => {
  const events = [{ id: 'a', source: 'owner', mileageKm: 12000 }, { id: 'b', source: 'service', mileageKm: 15000 }, { id: 'draft', isDraft: true, mileageKm: 90000 }]
  assert.equal(resolveEffectiveMileageKm({ mileageKm: 10000 }, events), 15000)
  assert.equal(resolveEffectiveMileageKm({ mileageKm: 18000 }, events), 18000)
  assert.equal(resolveMinMileageKmForVisitForm({ mileageKm: 10000 }, events, 'b'), 15000)
  assert.equal(resolveEffectiveMileageKm({ mileageKm: 18000 }, []), 18000)
})
