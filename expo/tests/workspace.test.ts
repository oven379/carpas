import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { accountScope, createAccountStore } from '../src/data/sqliteStore'
import type { SqliteConnection, SqlValue } from '../src/data/sqliteStore'
import { demoSnapshot, DEMO_SESSION } from '../src/data/demo'
import { demoWorkspace, mergeWorkspace, withRemoteWorkspace } from '../src/data/workspaceModel'
import { createWorkspaceApi, workspaceClients, workspaceMaintenance } from '../src/data/workspaceApi'
import { createCarpasApi, normalizeVisit } from '../src/data/api'
import { localChangeCount, orderTotals, visitMatchesFilter } from '../src/domain/history'
import type { LocalChange } from '../src/domain/workspace'

function connection(db: DatabaseSync): SqliteConnection {
  return {
    async execAsync(sql) { db.exec(sql) },
    async runAsync(sql, ...params: SqlValue[]) { return db.prepare(sql).run(...params) },
    async getFirstAsync<T>(sql: string, ...params: SqlValue[]) { return (db.prepare(sql).get(...params) as T | undefined) ?? null },
    async getAllAsync<T>(sql: string, ...params: SqlValue[]) { return db.prepare(sql).all(...params) as T[] },
  }
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

test('workspace: old native SQLite gains feature storage without losing core data, and local edits survive pull/restart', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'carpas-workspace-'))
  const scope = accountScope('https://api.example.test/api', 'owner', '17')
  const path = join(dir, 'account.db')
  let db = new DatabaseSync(path)
  try {
    // Schema of the first native preview, before workspace_state was introduced.
    db.exec('CREATE TABLE account_metadata(id INTEGER PRIMARY KEY, scope TEXT NOT NULL); CREATE TABLE account_snapshot(id INTEGER PRIMARY KEY, payload TEXT NOT NULL); PRAGMA user_version=1;')
    db.prepare('INSERT INTO account_metadata VALUES(1, ?)').run(scope)
    db.prepare('INSERT INTO account_snapshot VALUES(1, ?)').run(JSON.stringify(demoSnapshot()))
    let store = await createAccountStore(connection(db), scope)
    const state = demoWorkspace(DEMO_SESSION, demoSnapshot().cars)
    state.overlay.profile.name = 'Локальное имя'
    state.overlay.localCars.push({ ...demoSnapshot().cars[0], id: 'local-car-test', model: 'Локальная машина' })
    state.overlay.supportDrafts.push({ id: 'ticket-local', subject: 'Помощь', body: 'Текст без сети', createdAt: '2026-12-07T09:00:00Z' })
    await store.writeWorkspace(state)
    const remote = { ...state.remote, profile: { ...state.remote.profile, name: 'Новое имя на сервере' }, notifications: [] }
    await store.writeWorkspace(withRemoteWorkspace(state, remote))
    db.close(); db = new DatabaseSync(path)
    store = await createAccountStore(connection(db), scope)
    const restored = await store.readWorkspace()
    assert.ok(restored)
    assert.equal(mergeWorkspace(restored).profile.name, 'Локальное имя')
    assert.equal(restored.overlay.localCars[0].model, 'Локальная машина')
    assert.equal(restored.overlay.supportDrafts[0].body, 'Текст без сети')
    assert.equal((await store.readSnapshot())?.cars[0].model, 'RX 350')
    await assert.rejects(createAccountStore(connection(db), accountScope('https://api.example.test/api', 'partner', '17')), /другому аккаунту/)
  } finally { db.close(); rmSync(dir, { recursive: true, force: true }) }
})

test('workspace: completing a plan, reading a notice and reviewing a request are local overlays, not destructive remote edits', () => {
  const state = demoWorkspace(DEMO_SESSION, demoSnapshot().cars)
  const plan = state.remote.wishlistByCar['demo-lexus'][0]
  state.overlay.completedWishlistIds.push(plan.id)
  state.overlay.readNoticeIds.push(state.remote.notifications[0].id)
  state.overlay.requestReviews[state.remote.requests[0].id] = 'accepted'
  const merged = mergeWorkspace(state)
  assert.equal(merged.wishlistByCar['demo-lexus'][0].completed, true)
  assert.ok(merged.notifications[0].readAt)
  assert.equal(merged.requests[0].status, 'accepted')
  assert.equal(state.remote.wishlistByCar['demo-lexus'][0].completed, false)
  assert.equal(state.remote.notifications[0].readAt, null)
  assert.notEqual(state.remote.requests[0].status, 'accepted')
})

test('workspace GET contract preserves server maintenance categories and does not invent CRM revenue', () => {
  const maintenance = workspaceMaintenance({ items: [{ key: 'oil', completedAt: '2026-12-01T10:00:00Z', completedMileageKm: 80000, intervalKm: 7500, remainingKm: 1500, remainingPercent: 20, status: 'yellow', dueAt: null }] })
  assert.equal(maintenance[0].category, 'oil')
  assert.equal(maintenance[0].progress, .2)
  assert.equal(maintenance[0].status, 'soon')
  const clients = workspaceClients({ items: [{ id: '1', car: { id: '1', make: 'Lexus', model: 'RX', mileageKm: 84000 }, client: { name: 'Клиент', phone: '', note: '', discountPercent: null }, stats: { visitsCount: 2, docsCount: 1 }, lastVisit: null }] })
  assert.equal(clients[0].totalRub, null)
  assert.equal(clients[0].visitsCount, 2)
})

test('workspace API refuses a malformed feature list instead of replacing saved state with an empty result', async () => {
  const fetcher: typeof fetch = async input => {
    const path = String(input).split('/api/')[1]
    if (path === 'owners/me') return json({ owner: { name: 'Owner', email: 'owner@example.test' } })
    if (path === 'notifications') return json({ items: 'not-an-array' })
    if (path === 'owners/claims') return json([])
    throw new Error(`Unexpected request: ${path}`)
  }
  await assert.rejects(createWorkspaceApi('https://api.example.test/api', fetcher).read('test-token', DEMO_SESSION, []), /неполный список/)
})

test('native partner registration is an explicit single POST and pending verification never becomes an authenticated session', async () => {
  const calls: { path: string; method: string; body: Record<string, unknown> }[] = []
  const fetcher: typeof fetch = async (input, init) => {
    calls.push({ path: String(input), method: String(init?.method), body: JSON.parse(String(init?.body)) })
    return json({ pendingVerification: true, token: null, message: 'Проверяем заявку', detailing: { id: '42' } })
  }
  const result = await createCarpasApi('https://api.example.test/api', fetcher).registerAccount({ role: 'partner', name: 'Сервис', email: 'service@example.test', contactName: 'Имя', phone: '+79990000000', city: 'Москва', address: 'Тестовый адрес', businessType: 'wash' })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].path, 'https://api.example.test/api/detailings')
  assert.equal(calls[0].method, 'POST')
  assert.equal(calls[0].body.businessType, 'wash')
  assert.equal(result.pendingVerification, true)
  assert.equal(result.session, undefined)
})

test('password recovery uses the selected role endpoint once and never silently retries an uncertain mutation', async () => {
  let calls = 0
  const fetcher: typeof fetch = async (input, init) => {
    calls += 1
    assert.equal(String(input), 'https://api.example.test/api/detailings/forgot-password')
    assert.equal(init?.method, 'POST')
    throw new Error('response lost after server action')
  }
  await assert.rejects(createCarpasApi('https://api.example.test/api', fetcher).requestPasswordReset('service@example.test', 'partner'))
  assert.equal(calls, 1)
})


test('partner local order stays in service history and is counted once, with works/materials available after serialization', () => {
  const visit = normalizeVisit({ id: 'local-visit', title: 'Order', source: 'service', isDraft: true,
    workItems: [{ title: 'Labour', qty: 2, price: 1500 }],
    partsItems: [{ title: 'Material', qty: 2, price: 1000, discount: 300 }], warrantyText: '30 days' })
  const restored = JSON.parse(JSON.stringify({ ...visit, localOnly: true }))
  assert.equal(visitMatchesFilter(restored, 'service'), true)
  assert.equal(visitMatchesFilter(restored, 'owner'), false)
  assert.equal(visitMatchesFilter({ ...restored, source: 'owner' }, 'owner'), true)
  assert.deepEqual(orderTotals(restored), { works: 3000, parts: 1700, total: 4700 })
  assert.equal(restored.warrantyText, '30 days')
  const change: LocalChange = { id: 'change', kind: 'visit.draft', entityId: 'local-visit', title: 'Order', createdAt: '', status: 'local-only' }
  assert.equal(localChangeCount(0, 1, [change]), 1)
  assert.equal(localChangeCount(1, 1, [change, { ...change, id: 'plan', kind: 'wishlist.add' }]), 3)
})
