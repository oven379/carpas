import type { AccountSnapshot, DraftRecord } from '../domain/types'
import type { WorkspaceStored } from '../domain/workspace'

export type SqlValue = string | number | null
export interface SqliteConnection {
  execAsync(sql: string): Promise<void>
  runAsync(sql: string, ...params: SqlValue[]): Promise<unknown>
  getFirstAsync<T>(sql: string, ...params: SqlValue[]): Promise<T | null>
  getAllAsync<T>(sql: string, ...params: SqlValue[]): Promise<T[]>
}

export interface AccountStore {
  readSnapshot(): Promise<AccountSnapshot | null>
  writeSnapshot(snapshot: AccountSnapshot): Promise<void>
  readDrafts(): Promise<DraftRecord[]>
  insertDraft(draft: DraftRecord): Promise<void>
  readWorkspace(): Promise<WorkspaceStored | null>
  writeWorkspace(state: WorkspaceStored): Promise<void>
}

/** One physical database per account. SQL contains no access token or password. */
export async function createAccountStore(db: SqliteConnection, scope: string): Promise<AccountStore> {
  const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version')
  if ((version?.user_version ?? 0) > 1) throw new Error('База создана более новой версией приложения.')
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')
  try { await db.execAsync(`
    BEGIN IMMEDIATE;
    CREATE TABLE IF NOT EXISTS account_metadata (id INTEGER PRIMARY KEY CHECK (id = 1), scope TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS account_snapshot (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS local_visit_drafts (id TEXT PRIMARY KEY NOT NULL, car_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS drafts_by_car ON local_visit_drafts(car_id, created_at);
    CREATE TABLE IF NOT EXISTS workspace_state (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL);
    PRAGMA user_version = 1;
    COMMIT;
  `) } catch (error) {
    await db.execAsync('ROLLBACK').catch(() => {})
    throw error
  }
  const metadata = await db.getFirstAsync<{ scope: string }>('SELECT scope FROM account_metadata WHERE id = 1')
  if (metadata && metadata.scope !== scope) throw new Error('Локальная база относится к другому аккаунту. Открытие остановлено.')
  await db.runAsync('INSERT OR IGNORE INTO account_metadata(id, scope) VALUES (1, ?)', scope)

  return {
    async readWorkspace() {
      const row = await db.getFirstAsync<{ payload: string }>('SELECT payload FROM workspace_state WHERE id = 1')
      if (!row) return null
      const state = JSON.parse(row.payload) as WorkspaceStored
      if (state.schemaVersion !== 1 || !state.remote || !state.overlay || !Array.isArray(state.localChanges) ||
          !Array.isArray(state.overlay.localCars) || !Array.isArray(state.overlay.localVisits) || !Array.isArray(state.overlay.supportDrafts) ||
          !state.remote.profile || !state.remote.company || !Array.isArray(state.remote.notifications) || !Array.isArray(state.remote.requests) || !Array.isArray(state.remote.clients)) {
        throw new Error('Не удалось прочитать локальные изменения. Сохранённые данные не удалены.')
      }
      return state
    },
    async writeWorkspace(state) {
      // Remote data and local overlays share an atomic feature blob, separate from the core snapshot.
      await db.runAsync('INSERT INTO workspace_state(id, payload) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload', JSON.stringify(state))
    },
    async readSnapshot() {
      const row = await db.getFirstAsync<{ payload: string }>('SELECT payload FROM account_snapshot WHERE id = 1')
      if (!row) return null
      const snapshot = JSON.parse(row.payload) as AccountSnapshot
      if (snapshot.schemaVersion !== 1 || !Array.isArray(snapshot.cars) || !snapshot.eventsByCar || !snapshot.documentsByCar) {
        throw new Error('Не удалось прочитать локальный кеш. Черновики не удалены.')
      }
      return snapshot
    },
    async writeSnapshot(snapshot) {
      // Single SQLite statements are atomic; a process kill cannot leave half a JSON snapshot.
      await db.runAsync('INSERT INTO account_snapshot(id, payload) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload', JSON.stringify(snapshot))
    },
    async readDrafts() {
      const rows = await db.getAllAsync<{ payload: string }>('SELECT payload FROM local_visit_drafts ORDER BY created_at DESC, id DESC')
      return rows.map(({ payload }) => JSON.parse(payload) as DraftRecord)
    },
    async insertDraft(draft) {
      // No server mutation/outbox entry is implied by a local-only draft.
      await db.runAsync('INSERT INTO local_visit_drafts(id, car_id, created_at, payload) VALUES (?, ?, ?, ?)', draft.id, draft.carId, draft.createdAt, JSON.stringify(draft))
    },
  }
}

export function accountScope(apiBaseUrl: string, role: string, accountId: string): string {
  return JSON.stringify([apiBaseUrl.replace(/\/+$/, ''), role, accountId])
}

/** Stable filename without PII; metadata additionally rejects a hash collision. */
export function accountDatabaseName(scope: string): string {
  const hashes = [2166136261, 3335557771, 324508639, 610839776]
  for (let i = 0; i < scope.length; i += 1) {
    for (let j = 0; j < hashes.length; j += 1) hashes[j] = Math.imul(hashes[j] ^ (scope.charCodeAt(i) + j), 16777619) >>> 0
  }
  return `carpas-account-v1-${hashes.map(value => value.toString(16).padStart(8, '0')).join('')}.db`
}
