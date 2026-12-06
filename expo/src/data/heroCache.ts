import * as FileSystem from 'expo-file-system/legacy'
import type { AccountSnapshot, CarRecord } from '../domain/types'
import { accountDatabaseName } from './sqliteStore'
import { allowedHeroUrl, heroCacheKey, MAX_HERO_BYTES, MAX_HERO_CACHE_BYTES, MAX_HERO_FILES, validHeroCacheKey } from './mediaPolicy'

function directory(scope: string): string | null {
  return FileSystem.documentDirectory ? `${FileSystem.documentDirectory}carpas-hero-v1/${accountDatabaseName(scope).replace(/\.db$/, '')}/` : null
}

async function existing(uri: string): Promise<boolean> {
  try {
    const info = await FileSystem.getInfoAsync(uri)
    return info.exists && !info.isDirectory && info.size > 0 && info.size <= MAX_HERO_BYTES
  } catch { return false }
}

/** Rebase stored relative keys after iOS changes the app container during an update. */
export async function restoreHeroCache(snapshot: AccountSnapshot, scope: string): Promise<AccountSnapshot> {
  const base = directory(scope)
  const cars = await Promise.all(snapshot.cars.map(async car => {
    if (!base || !validHeroCacheKey(car.heroCacheKey)) return car
    const localUri = base + car.heroCacheKey
    return { ...car, hero: await existing(localUri) ? localUri : car.remoteHero || '' }
  }))
  return { ...snapshot, cars }
}

async function prune(base: string, keep: string): Promise<void> {
  const names = await FileSystem.readDirectoryAsync(base)
  const files: { name: string; size: number; at: number }[] = []
  for (const name of names) {
    if (/^[a-f0-9]{32}\.img\.[a-z0-9]+\.part$/.test(name)) {
      const orphan = await FileSystem.getInfoAsync(base + name)
      if (orphan.exists && !orphan.isDirectory && orphan.modificationTime < Date.now() / 1000 - 300) {
        await FileSystem.deleteAsync(base + name, { idempotent: true })
      }
      continue
    }
    if (!validHeroCacheKey(name)) continue
    const info = await FileSystem.getInfoAsync(base + name)
    if (info.exists && !info.isDirectory) files.push({ name, size: info.size, at: info.modificationTime })
  }
  files.sort((a, b) => a.at - b.at)
  let bytes = files.reduce((total, file) => total + file.size, 0)
  let count = files.length
  for (const file of files) {
    if (bytes <= MAX_HERO_CACHE_BYTES && count <= MAX_HERO_FILES) break
    if (file.name === keep) continue
    await FileSystem.deleteAsync(base + file.name, { idempotent: true })
    bytes -= file.size
    count -= 1
  }
}

/** Optional public-image cache: failure must not prevent a durable domain-data pull. */
export async function cacheCarHeroes(cars: CarRecord[], scope: string, apiBaseUrl: string, signal: AbortSignal): Promise<CarRecord[]> {
  const base = directory(scope)
  if (!base) return cars
  try {
    await FileSystem.makeDirectoryAsync(base, { intermediates: true })
    await prune(base, '')
  } catch { return cars }
  const result: CarRecord[] = []
  const deadline = Date.now() + 12000
  let downloads = 0
  for (const car of cars) {
    if (signal.aborted) return cars
    const remote = allowedHeroUrl(car.remoteHero || car.hero, apiBaseUrl)
    if (!remote) { result.push(car); continue }
    const key = heroCacheKey(car.id, remote)
    const uri = base + key
    if (await existing(uri)) { result.push({ ...car, hero: uri, remoteHero: remote, heroCacheKey: key }); continue }
    if (Date.now() >= deadline || downloads >= 20) { result.push(car); continue }
    downloads += 1
    const staging = `${uri}.${Date.now().toString(36)}.part`
    let rejected = false
    const task = FileSystem.createDownloadResumable(remote, staging,
      { sessionType: FileSystem.FileSystemSessionType.FOREGROUND, headers: { Accept: 'image/*' } },
      progress => {
        if (progress.totalBytesWritten > MAX_HERO_BYTES || progress.totalBytesExpectedToWrite > MAX_HERO_BYTES) {
          rejected = true
          void task.cancelAsync().catch(() => {})
        }
      })
    const cancel = () => { rejected = true; void task.cancelAsync().catch(() => {}) }
    signal.addEventListener('abort', cancel, { once: true })
    const timeout = setTimeout(cancel, Math.max(1, Math.min(6000, deadline - Date.now())))
    try {
      const downloaded = await task.downloadAsync()
      const mime = downloaded?.mimeType?.toLowerCase() || ''
      if (rejected || signal.aborted || !downloaded || downloaded.status !== 200 || !mime.startsWith('image/') || !await existing(staging)) {
        result.push(car)
        continue
      }
      await FileSystem.moveAsync({ from: staging, to: uri })
      await prune(base, key).catch(() => {})
      result.push({ ...car, hero: uri, remoteHero: remote, heroCacheKey: key })
    } catch { result.push(car) }
    finally {
      clearTimeout(timeout)
      signal.removeEventListener('abort', cancel)
      await FileSystem.deleteAsync(staging, { idempotent: true }).catch(() => {})
    }
  }
  return result
}
