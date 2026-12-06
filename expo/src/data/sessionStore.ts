import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'
import type { Session } from '../domain/types'
import { accountScope } from './sqliteStore'
import { consumeLegacyCandidate, legacyCandidates } from './legacySession'
import type { LegacyCandidate } from './legacySession'

const SESSION_KEY = 'carpas-native-session-v2'
const LEGACY_KEY = 'carpas-native-session-v1'
// SecureStore has no browser implementation. Web preview credentials are memory-only.
let webSession: string | null = null

export interface SavedIdentity {
  version: 2
  mode: 'demo' | 'live'
  session: Session
  apiBaseUrl: string
  scope: string
  token: string
}

async function readKey(key: string): Promise<string | null> {
  if (Platform.OS === 'web') return key === SESSION_KEY ? webSession : null
  return SecureStore.getItemAsync(key)
}

export async function readSavedIdentity(): Promise<SavedIdentity | null> {
  const raw = await readKey(SESSION_KEY)
  if (!raw) return null
  const value = JSON.parse(raw) as SavedIdentity
  if (value.version !== 2 || !['demo', 'live'].includes(value.mode) || !value.session ||
      !['owner', 'partner'].includes(value.session.role) || !value.session.accountId ||
      typeof value.session.email !== 'string' || typeof value.session.name !== 'string' ||
      typeof value.apiBaseUrl !== 'string' || typeof value.token !== 'string' ||
      value.scope !== accountScope(value.apiBaseUrl, value.session.role, value.session.accountId) ||
      (value.mode === 'live' && !value.token)) {
    throw new Error('Сохранённый вход не удалось прочитать. Войдите снова; локальные черновики не удалены.')
  }
  return value
}

export async function persistIdentity(identity: SavedIdentity): Promise<void> {
  const raw = JSON.stringify(identity)
  if (Platform.OS === 'web') { webSession = raw; return }
  await SecureStore.setItemAsync(SESSION_KEY, raw)
}

export async function readLegacyCandidates(): Promise<LegacyCandidate[]> {
  const raw = await readKey(LEGACY_KEY)
  return raw ? legacyCandidates(JSON.parse(raw)) : []
}

export async function consumeLegacyIdentity(consumed: LegacyCandidate): Promise<void> {
  if (Platform.OS === 'web') return
  const raw = await readKey(LEGACY_KEY)
  if (!raw) return
  const remaining = consumeLegacyCandidate(JSON.parse(raw), consumed)
  if (remaining) await SecureStore.setItemAsync(LEGACY_KEY, JSON.stringify(remaining))
  else await SecureStore.deleteItemAsync(LEGACY_KEY)
}

export async function forgetSavedIdentity(): Promise<void> {
  if (Platform.OS === 'web') { webSession = null; return }
  await SecureStore.deleteItemAsync(SESSION_KEY)
}

export async function forgetIdentity(): Promise<void> {
  if (Platform.OS === 'web') { webSession = null; return }
  await SecureStore.deleteItemAsync(SESSION_KEY)
  await SecureStore.deleteItemAsync(LEGACY_KEY)
}
