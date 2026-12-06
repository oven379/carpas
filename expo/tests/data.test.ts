import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { accountDatabaseName, accountScope, createAccountStore } from '../src/data/sqliteStore'
import type { SqliteConnection, SqlValue } from '../src/data/sqliteStore'
import { RequestFence } from '../src/data/fence'
import { ApiError, createCarpasApi } from '../src/data/api'
import { demoSnapshot } from '../src/data/demo'
import type { DraftRecord } from '../src/domain/types'

function connection(db: DatabaseSync): SqliteConnection {
  return {
    async execAsync(sql) { db.exec(sql) },
    async runAsync(sql, ...params: SqlValue[]) { return db.prepare(sql).run(...params) },
    async getFirstAsync<T>(sql: string, ...params: SqlValue[]) { return (db.prepare(sql).get(...params) as T | undefined) ?? null },
    async getAllAsync<T>(sql: string, ...params: SqlValue[]) { return db.prepare(sql).all(...params) as T[] },
  }
}
const draft: DraftRecord = {
  id: 'local-durable-1', carId: 'demo-lexus', title: 'Проверить тормоза', note: 'Сохранено в самолёте',
  at: '2026-12-06T09:00:00.000Z', createdAt: '2026-12-06T09:00:00.000Z', mileageKm: 85000,
  services: [], maintenanceServices: [], isDraft: true, source: 'owner', type: 'visit', localOnly: true,
}

test('real SQLite: snapshot and local draft survive closing and reopening the database', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'carpas-sqlite-'))
  const scope = accountScope('https://api.example.test/api', 'owner', '17')
  const filename = join(directory, accountDatabaseName(scope))
  let db = new DatabaseSync(filename)
  try {
    const store = await createAccountStore(connection(db), scope)
    assert.equal(await store.readSnapshot(), null)
    await store.writeSnapshot(demoSnapshot())
    await store.insertDraft(draft)
    db.close()
    db = new DatabaseSync(filename)
    const reopened = await createAccountStore(connection(db), scope)
    assert.equal((await reopened.readSnapshot())?.cars[0].model, 'RX 350')
    assert.deepEqual(await reopened.readDrafts(), [draft])
    // A later remote snapshot cannot replace independently saved local drafts.
    await reopened.writeSnapshot({ ...demoSnapshot(), cars: [], eventsByCar: {}, documentsByCar: {} })
    assert.deepEqual(await reopened.readDrafts(), [draft])
  } finally { db.close(); rmSync(directory, { recursive: true, force: true }) }
})

test('real SQLite: account, role, environment and collision metadata isolate cached data', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'carpas-scope-'))
  const scopes = [
    accountScope('https://api.example.test/api', 'owner', '1'),
    accountScope('https://api.example.test/api', 'owner', '2'),
    accountScope('https://api.example.test/api', 'partner', '1'),
    accountScope('https://other.example.test/api', 'owner', '1'),
  ]
  const connections: DatabaseSync[] = []
  try {
    assert.equal(new Set(scopes.map(accountDatabaseName)).size, scopes.length)
    for (const [index, scope] of scopes.entries()) {
      const db = new DatabaseSync(join(directory, accountDatabaseName(scope)))
      connections.push(db)
      const store = await createAccountStore(connection(db), scope)
      if (index === 0) { await store.writeSnapshot(demoSnapshot()); await store.insertDraft(draft) }
      else { assert.equal(await store.readSnapshot(), null); assert.deepEqual(await store.readDrafts(), []) }
    }
    await assert.rejects(createAccountStore(connection(connections[0]), scopes[1]), /другому аккаунту/)
    assert.equal(accountScope('https://api.example.test/api/', 'owner', '1'), scopes[0])
  } finally { for (const db of connections) db.close(); rmSync(directory, { recursive: true, force: true }) }
})

test('real SQLite: failed schema transaction rolls back and newer versions are never downgraded', async () => {
  const db = new DatabaseSync(':memory:')
  try {
    const adapter = connection(db)
    let injected = false
    await assert.rejects(createAccountStore({ ...adapter, async execAsync(sql) {
      if (!injected && sql.includes('BEGIN IMMEDIATE')) {
        injected = true
        db.exec('BEGIN IMMEDIATE; CREATE TABLE partial_schema(id INTEGER);')
        throw new Error('injected disk write failure')
      }
      return adapter.execAsync(sql)
    } }, 'scope-a'), /disk write failure/)
    assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE name = 'partial_schema'").get(), undefined)
    await createAccountStore(adapter, 'scope-a')
    db.exec('PRAGMA user_version = 9')
    await assert.rejects(createAccountStore(adapter, 'scope-a'), /новой версией/)
    assert.equal((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, 9)
  } finally { db.close() }
})

test('late responses cannot enter a newer account or replace a newer read of the same car', async () => {
  const fence = new RequestFence()
  const previousAccount = fence.current()
  const firstRead = fence.ticket('car:4')
  const otherCar = fence.ticket('car:5')
  const secondRead = fence.ticket('car:4')
  assert.equal(firstRead.current(), false)
  assert.equal(secondRead.current(), true)
  assert.equal(otherCar.current(), true)
  fence.reset()
  assert.equal(fence.isCurrent(previousAccount), false)
  assert.equal(secondRead.current(), false)
  assert.equal(otherCar.current(), false)
  assert.equal(fence.ticket('car:4').current(), true)
})

test('owner login confirms role, extracts stable id from /user, and exposes no raw user secrets', async () => {
  const calls: { url: string; method: string; authorization: string | null; body: unknown }[] = []
  const responses = [
    { ok: true, token: 'test-bearer-only', owner: { email: 'owner@example.test' } },
    { owner: { email: 'owner@example.test', name: 'Ирина' } },
    { id: 32, email: 'owner@example.test', password: 'must-not-copy', garage_banner: 'raw-data' },
  ]
  const fetcher: typeof fetch = async (input, init) => {
    calls.push({ url: String(input), method: init?.method ?? 'GET', authorization: new Headers(init?.headers).get('Authorization'), body: init?.body ? JSON.parse(String(init.body)) : null })
    return new Response(JSON.stringify(responses.shift()), { status: 200 })
  }
  const api = createCarpasApi('https://api.example.test/api', fetcher)
  const result = await api.login(' OWNER@example.test ', 'actual password with spaces ', 'owner')
  assert.deepEqual(calls.map(call => call.url), ['https://api.example.test/api/owners/login', 'https://api.example.test/api/owners/me', 'https://api.example.test/api/user'])
  assert.deepEqual(calls.map(call => call.method), ['POST', 'GET', 'GET'])
  assert.equal(calls[0].authorization, null)
  assert.deepEqual(calls[0].body, { email: 'owner@example.test', password: 'actual password with spaces ' })
  assert.equal(calls[1].authorization, 'Bearer test-bearer-only')
  assert.deepEqual(result.session, { accountId: '32', email: 'owner@example.test', name: 'Ирина', role: 'owner' })
  assert.equal('password' in result.session, false)
})

test('partner endpoints stay separate; pending verification and HTTP failures are actionable', async () => {
  const paths: string[] = []
  const api = createCarpasApi('https://api.example.test/api', async input => {
    paths.push(String(input))
    return new Response(JSON.stringify({ ok: false, reason: 'pending_verification' }), { status: 422 })
  })
  await assert.rejects(api.login('partner@example.test', 'password', 'partner'), (error: unknown) => error instanceof ApiError && error.status === 422 && error.reason === 'pending_verification')
  assert.deepEqual(paths, ['https://api.example.test/api/detailings/login'])
})

test('read adapters never turn malformed or partial list payloads into a destructive empty snapshot', async () => {
  const paths: string[] = []
  const api = createCarpasApi('https://api.example.test/api', async (input, init) => {
    paths.push(String(input))
    assert.equal(init?.method, 'GET')
    return new Response(JSON.stringify({ items: [], truncated: true }), { status: 200 })
  })
  await assert.rejects(api.cars('token', 'owner'), /неполный список/)
  await assert.rejects(api.events('token', 'partner', '1/2'), /неполный список/)
  assert.deepEqual(paths, ['https://api.example.test/api/owners/cars', 'https://api.example.test/api/cars/1%2F2/events'])
})

test('a failed connection is an offline error, not an authentication failure', async () => {
  const api = createCarpasApi('https://api.example.test/api', async () => { throw new TypeError('network down') })
  await assert.rejects(api.cars('token', 'owner'), (error: unknown) => error instanceof ApiError && error.status === 0 && error.message.includes('сохранены'))
})

test('legacy migration retains both roles, ignores build version, and consumes only the imported credential', async () => {
  const { legacyCandidates, consumeLegacyCandidate } = await import('../src/data/legacySession')
  const legacy = { appBootVersion: '1.0.0-previous', ownerToken: 'owner-saved', owner: { email: 'owner@example.test' }, detailingToken: 'partner-saved', detailingId: '44', customMetadata: 'keep' }
  assert.deepEqual(legacyCandidates(legacy), [{ token: 'owner-saved', role: 'owner' }, { token: 'partner-saved', role: 'partner' }])
  const afterOwner = consumeLegacyCandidate(legacy, { token: 'owner-saved', role: 'owner' })
  assert.deepEqual(legacyCandidates(afterOwner), [{ token: 'partner-saved', role: 'partner' }])
  assert.equal(afterOwner?.customMetadata, 'keep')
  assert.equal(afterOwner?.detailingId, '44')
  assert.equal(afterOwner?.owner, undefined)
  // An old completion must not delete a newer token stored during another migration.
  assert.deepEqual(consumeLegacyCandidate(legacy, { token: 'old-token', role: 'owner' }), legacy)
  assert.equal(consumeLegacyCandidate(afterOwner, { token: 'partner-saved', role: 'partner' }), null)
  assert.deepEqual(legacyCandidates(null), [])
  assert.deepEqual(legacyCandidates({ ownerToken: 5, detailingToken: '' }), [])
})

test('legacy owner 401 falls back to the saved partner, while connection failures preserve the candidate list', async () => {
  const { resolveLegacyCandidate } = await import('../src/data/legacySession')
  const candidates = [{ token: 'revoked-owner', role: 'owner' as const }, { token: 'valid-partner', role: 'partner' as const }]
  const tried: string[] = []
  const unauthorized = (error: unknown) => error instanceof ApiError && error.status === 401
  const resolved = await resolveLegacyCandidate(candidates, async candidate => {
    tried.push(candidate.role)
    if (candidate.role === 'owner') throw new ApiError('revoked', 401)
    return { accountId: '44' }
  }, unauthorized)
  assert.deepEqual(tried, ['owner', 'partner'])
  assert.equal(resolved.candidate.token, 'valid-partner')
  assert.deepEqual(resolved.identity, { accountId: '44' })
  assert.equal(candidates.length, 2)
  let requests = 0
  await assert.rejects(resolveLegacyCandidate(candidates, async () => {
    requests += 1
    throw new ApiError('network failure', 0)
  }, unauthorized), /network failure/)
  assert.equal(requests, 1)
  assert.equal(candidates.length, 2)
})

test('public hero cache accepts only own HTTPS hosts and isolates relative file keys by car and media version', async () => {
  const { allowedHeroUrl, heroCacheKey, validHeroCacheKey } = await import('../src/data/mediaPolicy')
  const base = 'https://back.carpasss.ru/api'
  assert.equal(allowedHeroUrl('https://back.carpasss.ru/storage/media/car.jpg?v=2#fragment', base), 'https://back.carpasss.ru/storage/media/car.jpg?v=2')
  assert.equal(allowedHeroUrl('https://carpasss.ru/assets/car.webp', base), 'https://carpasss.ru/assets/car.webp')
  for (const raw of ['http://back.carpasss.ru/car.jpg', 'https://back.carpasss.ru.evil.test/car.jpg', 'https://user:password@back.carpasss.ru/car.jpg', 'https://back.carpasss.ru:8443/car.jpg', 'file:///private/secret', 'data:image/png;base64,abc']) {
    assert.equal(allowedHeroUrl(raw, base), null)
  }
  const key = heroCacheKey('car-1', 'https://back.carpasss.ru/car.jpg?v=1')
  assert.equal(validHeroCacheKey(key), true)
  assert.notEqual(key, heroCacheKey('car-2', 'https://back.carpasss.ru/car.jpg?v=1'))
  assert.notEqual(key, heroCacheKey('car-1', 'https://back.carpasss.ru/car.jpg?v=2'))
  assert.equal(validHeroCacheKey('../'+key), false)
  assert.equal(validHeroCacheKey('/'+key), false)
})
