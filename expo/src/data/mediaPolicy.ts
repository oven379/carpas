import { accountDatabaseName } from './sqliteStore'

export const MAX_HERO_BYTES = 12 * 1024 * 1024
export const MAX_HERO_CACHE_BYTES = 64 * 1024 * 1024
export const MAX_HERO_FILES = 40

/** Never attach authentication headers to public media or follow arbitrary API-provided hosts. */
export function allowedHeroUrl(raw: string, apiBaseUrl: string): string | null {
  try {
    const url = new URL(raw)
    const api = new URL(apiBaseUrl)
    const allowed = new Set([api.hostname, 'carpasss.ru', 'www.carpasss.ru'])
    if (url.protocol !== 'https:' || !allowed.has(url.hostname) || url.username || url.password || (url.port && url.port !== '443')) return null
    url.hash = ''
    return url.toString()
  } catch { return null }
}

export function heroCacheKey(carId: string, source: string): string {
  return accountDatabaseName(JSON.stringify([carId, source])).replace('carpas-account-v1-', '').replace(/\.db$/, '.img')
}

export function validHeroCacheKey(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{32}\.img$/.test(value)
}
