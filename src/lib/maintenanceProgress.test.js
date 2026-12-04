import test from 'node:test'
import assert from 'node:assert/strict'
import { maintenanceDisplayPercent, maintenanceDisplayStatus } from './maintenanceProgress.js'

test('oil shows remaining kilometres even when calendar time has expired', () => {
  const oil = { key: 'oil', completedAt: '2026-02-19', remainingKm: 2880, intervalKm: 7500, remainingPercent: 0 }
  assert.equal(maintenanceDisplayPercent(oil), 38.4)
  assert.equal(maintenanceDisplayPercent({ ...oil, remainingKm: -1 }), 0)
  assert.equal(maintenanceDisplayPercent({ ...oil, remainingKm: 9000 }), 100)
  assert.equal(maintenanceDisplayPercent({ ...oil, completedAt: null }), null)
  assert.equal(maintenanceDisplayPercent({ key: 'wash', completedAt: '2026-12-01', remainingPercent: 85.7 }), 85.7)
})

test('maintenance colours switch at 55% and 15%', () => {
  assert.equal(maintenanceDisplayStatus(100), 'green')
  assert.equal(maintenanceDisplayStatus(99.9), 'green')
  assert.equal(maintenanceDisplayStatus(55), 'green')
  assert.equal(maintenanceDisplayStatus(54.9), 'yellow')
  assert.equal(maintenanceDisplayStatus(50), 'yellow')
  assert.equal(maintenanceDisplayStatus(49.9), 'yellow')
  assert.equal(maintenanceDisplayStatus(38.4), 'yellow')
  assert.equal(maintenanceDisplayStatus(15), 'yellow')
  assert.equal(maintenanceDisplayStatus(14.9), 'red')
  assert.equal(maintenanceDisplayStatus(0), 'red')
  assert.equal(maintenanceDisplayStatus(null), 'empty')
})
