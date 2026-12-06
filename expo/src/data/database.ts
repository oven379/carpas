import { openDatabaseAsync } from 'expo-sqlite'
import { accountDatabaseName, createAccountStore } from './sqliteStore'
import type { AccountStore } from './sqliteStore'

const stores = new Map<string, Promise<AccountStore>>()

export function openAccountStore(scope: string): Promise<AccountStore> {
  let pending = stores.get(scope)
  if (!pending) {
    pending = openDatabaseAsync(accountDatabaseName(scope))
      .then(database => createAccountStore(database, scope))
      .catch(error => { stores.delete(scope); throw error })
    stores.set(scope, pending)
  }
  return pending
}
