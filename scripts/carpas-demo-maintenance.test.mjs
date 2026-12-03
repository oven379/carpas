import test from 'node:test'
import assert from 'node:assert/strict'
import { createDemoApi } from './carpas-demo-api.mjs'
import { initialMaintenance, maintenanceProgress } from './carpas-demo-maintenance.mjs'

test('reminder percentage controls both time and mileage thresholds', () => {
  const start = new Date('2026-01-01T12:00:00Z')
  const oil = initialMaintenance(10000, start)[0]
  assert.equal(maintenanceProgress(oil, 13750, start).reminderDue, false)
  assert.equal(maintenanceProgress({ ...oil, reminderPercent: 60 }, 13750, start).reminderDue, true)
  const wash = { ...initialMaintenance(10000, start)[2], reminderPercent: 60 }
  const progress = maintenanceProgress(wash, 10000, new Date('2026-01-08T12:00:00Z'))
  assert.equal(progress.remainingPercent, 50)
  assert.equal(progress.reminderDue, true)
  assert.equal(progress.reminderAt, '2026-01-07T02:24:00.000Z')
})

test('API saves threshold without resetting baseline or repeating reminders', async () => {
  const server = createDemoApi()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${server.address().port}/api`
  try {
    const login = await fetch(`${origin}/owners/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'owner@demo.car', password: '1111' }) }).then(r => r.json())
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${login.token}` }
    const setupUrl = `${origin}/owners/cars/demo/maintenance`
    const pending = await fetch(setupUrl, { headers }).then(r => r.json())
    for (const item of pending.items) await fetch(`${setupUrl}/${item.key}`, { method: 'PATCH', headers, body: JSON.stringify({ cycleId: item.cycleId, completedAt: new Date().toISOString(), completedMileageKm: 48620 }) })
    const url = `${origin}/owners/cars/demo/maintenance`
    const read = () => fetch(url, { headers }).then(r => r.json())
    const initial = (await read()).items[0]
    const patch = body => fetch(`${url}/oil`, { method: 'PATCH', headers, body: JSON.stringify({ cycleId: initial.cycleId, ...body }) })
    assert.equal((await patch({ reminderPercent: 100 })).status, 200)
    let saved = (await read()).items[0]
    assert.equal(saved.reminderPercent, 100)
    assert.equal(saved.completedAt, initial.completedAt)
    assert.equal(saved.cycleId, initial.cycleId)
    assert.equal((await read()).items[1].reminderPercent, 20)
    await patch({ reminderPercent: 99 })
    await patch({ reminderPercent: 100 })
    const notifications = await fetch(`${origin}/notifications`, { headers }).then(r => r.json())
    assert.equal(notifications.items.length, 1)
    for (const reminderPercent of [0, 101, 2.5]) assert.equal((await patch({ reminderPercent })).status, 422)
    const done = await fetch(`${url}/oil/complete`, { method: 'POST', headers, body: JSON.stringify({ cycleId: initial.cycleId, reminderPercent: 35 }) }).then(r => r.json())
    saved = done.items[0]
    assert.equal(saved.reminderPercent, 35)
    assert.notEqual(saved.cycleId, initial.cycleId)
    assert.equal((await patch({ reminderPercent: 25 })).status, 409)
    await fetch(`${url}/oil/complete`, { method: 'POST', headers, body: JSON.stringify({ cycleId: initial.cycleId, reminderPercent: 90 }) })
    assert.equal((await read()).items[0].reminderPercent, 35)
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
})

test('oil interval persists, recalculates remaining mileage and survives completion', async () => {
  const server = createDemoApi()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${server.address().port}/api`
  try {
    const login = await fetch(`${origin}/owners/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'owner@demo.car', password: '1111' }) }).then(r => r.json())
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${login.token}` }
    const setupUrl = `${origin}/owners/cars/demo/maintenance`
    const pending = await fetch(setupUrl, { headers }).then(r => r.json())
    for (const item of pending.items) await fetch(`${setupUrl}/${item.key}`, { method: 'PATCH', headers, body: JSON.stringify({ cycleId: item.cycleId, completedAt: new Date().toISOString(), completedMileageKm: 48620 }) })
    const url = `${origin}/owners/cars/demo/maintenance`
    const read = () => fetch(url, { headers }).then(r => r.json())
    let item = (await read()).items[0]
    const completedAt = item.completedAt
    for (const [intervalKm, remainingPercent, remainingKm] of [[5000, 80, 4000], [7500, 86.7, 6500], [10000, 90, 9000]]) {
      const response = await fetch(`${url}/oil`, { method: 'PATCH', headers, body: JSON.stringify({ cycleId: item.cycleId, intervalKm, completedMileageKm: 47620 }) })
      assert.equal(response.status, 200)
      item = (await read()).items[0]
      assert.equal(item.intervalKm, intervalKm)
      assert.equal(item.remainingPercent, remainingPercent)
      assert.equal(item.remainingKm, remainingKm)
      assert.equal(item.completedAt, completedAt)
      assert.equal(item.intervalMonths, null)
    }
    for (const intervalKm of [0, -5000, 100001, 5000.5]) {
      const invalid = await fetch(`${url}/oil`, { method: 'PATCH', headers, body: JSON.stringify({ cycleId: item.cycleId, intervalKm }) })
      assert.equal(invalid.status, 422)
    }
    const response = await fetch(`${url}/oil/complete`, { method: 'POST', headers, body: JSON.stringify({ cycleId: item.cycleId, intervalKm: 5000 }) })
    assert.equal(response.status, 200)
    item = (await read()).items[0]
    assert.equal(item.intervalKm, 5000)
    assert.equal(item.remainingPercent, 100)
    assert.equal(item.remainingKm, 5000)
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
})

test('all maintenance tiles update history, corrections deduplicate and later service keeps previous visits', async () => {
  const server = createDemoApi()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${server.address().port}/api`
  try {
    const login = await fetch(`${origin}/owners/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'owner@demo.car', password: '1111' }) }).then(r => r.json())
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${login.token}` }
    const setupUrl = `${origin}/owners/cars/demo/maintenance`
    const pending = await fetch(setupUrl, { headers }).then(r => r.json())
    for (const item of pending.items) await fetch(`${setupUrl}/${item.key}`, { method: 'PATCH', headers, body: JSON.stringify({ cycleId: item.cycleId, completedAt: new Date().toISOString(), completedMileageKm: 48620 }) })
    const url = `${origin}/owners/cars/demo/maintenance`
    const read = () => fetch(url, { headers }).then(r => r.json())
    const history = () => fetch(`${origin}/owners/cars/demo/events`, { headers }).then(r => r.json())
    const patch = (item, data) => fetch(`${url}/${item.key}`, { method: 'PATCH', headers, body: JSON.stringify({ cycleId: item.cycleId, ...data }) }).then(async r => { assert.equal(r.status, 200); return (await r.json()).items.find(row => row.key === item.key) })
    const original = await history()
    let oil = (await read()).items[0]
    oil = await patch(oil, { intervalKm: 10000 })
    assert.equal((await history()).length, original.length, 'interval-only setting must not invent a service')
    for (let item of (await read()).items) {
      const earlier = new Date(Date.now() - 3 * 86400000).toISOString()
      item = await patch(item, { completedAt: earlier, completedMileageKm: 48000 })
      const count = (await history()).length
      const visit = (await history()).find(row => row.at === earlier && row.title === ({ oil: 'Замена масла / ТО', inspection: 'Тех. осмотр', wash: 'Мойка / Детейлинг' })[item.key])
      assert.ok(visit)
      assert.equal(visit.mileageKm, 48000)
      assert.equal(visit.source, 'owner')
      item = await patch(item, { completedAt: earlier, completedMileageKm: 48000 })
      assert.equal((await history()).length, count, 'repeat save must not duplicate')
      item = await patch(item, { completedAt: new Date(Date.now() - 4 * 86400000).toISOString(), completedMileageKm: 47500 })
      assert.equal((await history()).length, count, 'correction must update same visit')
      assert.equal((await history()).find(row => row.id === visit.id).mileageKm, 47500)
      item = await patch(item, { completedAt: new Date().toISOString(), completedMileageKm: 48620 })
      assert.equal((await history()).length, count + 1, 'later service must preserve previous visit')
      assert.equal((await history()).find(row => row.id === visit.id).mileageKm, 47500)
    }
    const all = await history()
    assert.equal(all.length, original.length + 3)
    assert.ok(+new Date(all[0].at) >= +new Date(all[1].at))
    const unchanged = await patch((await read()).items[0], { intervalKm: 5000 })
    assert.equal((await history()).length, all.length)
    assert.equal(unchanged.intervalKm, 5000)
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
})

test('new maintenance is empty until explicitly supplied and does not send reminders', async () => {
  const server = createDemoApi()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${server.address().port}/api`
  try {
    const login = await fetch(`${origin}/owners/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'owner@demo.car', password: '1111' }) }).then(r => r.json())
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${login.token}` }
    const url = `${origin}/owners/cars/demo/maintenance`
    const read = () => fetch(url, { headers }).then(r => r.json())
    const initial = await read()
    for (const item of initial.items) {
      assert.equal(item.completedAt, null)
      assert.equal(item.remainingPercent, null)
      assert.equal(item.reminderDue, false)
    }
    let oil = initial.items[0]
    await fetch(`${url}/oil`, { method: 'PATCH', headers, body: JSON.stringify({ cycleId: oil.cycleId, intervalKm: 5000 }) })
    oil = (await read()).items[0]
    assert.equal(oil.remainingPercent, null)
    await fetch(`${url}/oil`, { method: 'PATCH', headers, body: JSON.stringify({ cycleId: oil.cycleId, completedAt: new Date().toISOString(), completedMileageKm: 48620 }) })
    const saved = await read()
    assert.equal(saved.items[0].remainingPercent, 100)
    assert.equal(saved.items[1].remainingPercent, null)
    const notifications = await fetch(`${origin}/notifications`, { headers }).then(r => r.json())
    assert.equal(notifications.items.length, 0)
  } finally { await new Promise(resolve => server.close(resolve)) }
})


test('oil changed before registration uses the supplied odometer and service date', () => {
  const oil = { ...initialMaintenance(48620, new Date('2026-12-03T12:00:00Z'))[0], completedAt: '2026-11-19T12:00:00Z', completedMileageKm: 45000 }
  const recent = maintenanceProgress(oil, 48620, new Date('2026-12-03T12:00:00Z'))
  assert.equal(recent.remainingKm, 3880)
  assert.equal(recent.remainingPercent, 51.7)
  const expired = maintenanceProgress({ ...oil, completedAt: '2026-02-19T12:00:00Z' }, 48620, new Date('2026-12-03T12:00:00Z'))
  assert.equal(expired.remainingKm, 3880)
  assert.equal(expired.remainingPercent, 51.7)
  assert.equal(expired.dueAt, null)
  assert.equal(expired.reminderDue, false)
})
