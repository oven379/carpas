import type { AccountRole } from '../domain/types'

export interface LegacyCandidate { token: string; role: AccountRole }
type LegacyRecord = Record<string, unknown>

/** appBootVersion is intentionally ignored: updates must not discard saved credentials. */
export function legacyCandidates(value: unknown): LegacyCandidate[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return []
  const record = value as LegacyRecord
  const candidates: LegacyCandidate[] = []
  if (typeof record.ownerToken === 'string' && record.ownerToken) candidates.push({ token: record.ownerToken, role: 'owner' })
  if (typeof record.detailingToken === 'string' && record.detailingToken) candidates.push({ token: record.detailingToken, role: 'partner' })
  return candidates
}

/** Consume only the exact credential that was durably imported, preserving the other role. */
export function consumeLegacyCandidate(value: unknown, consumed: LegacyCandidate): LegacyRecord | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const next = { ...value } as LegacyRecord
  const tokenKey = consumed.role === 'owner' ? 'ownerToken' : 'detailingToken'
  if (next[tokenKey] === consumed.token) {
    delete next[tokenKey]
    if (consumed.role === 'owner') delete next.owner
    else delete next.detailingId
  }
  return legacyCandidates(next).length ? next : null
}

/** An invalid token may fall back to another saved role; a network failure must not. */
export async function resolveLegacyCandidate<T>(
  candidates: LegacyCandidate[],
  identify: (candidate: LegacyCandidate) => Promise<T>,
  isUnauthorized: (error: unknown) => boolean,
): Promise<{ candidate: LegacyCandidate; identity: T }> {
  let rejected: unknown = new Error('Сохранённый вход не найден.')
  for (const candidate of candidates) {
    try { return { candidate, identity: await identify(candidate) } }
    catch (error) {
      if (!isUnauthorized(error)) throw error
      rejected = error
    }
  }
  throw rejected
}
