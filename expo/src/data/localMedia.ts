import * as FileSystem from 'expo-file-system/legacy'
import type { CarRecord } from '../domain/types'
import { accountDatabaseName } from './sqliteStore'

const MAX_BYTES = 12 * 1024 * 1024
const validKey = (value: string) => /^[a-z0-9-]+\.img$/.test(value)
function directory(scope: string): string {
  if (!FileSystem.documentDirectory) throw new Error('Постоянное хранилище фотографий недоступно.')
  return `${FileSystem.documentDirectory}carpas-local-media-v1/${accountDatabaseName(scope)}/`
}

/** Local, unsent photographs are never evicted with the downloadable image cache. */
export async function persistLocalCarPhoto(uri: string, scope: string): Promise<{ hero: string; localHeroKey: string }> {
  if (!uri.startsWith('file://')) throw new Error('Выберите фотографию из медиатеки устройства.')
  const info = await FileSystem.getInfoAsync(uri)
  if (!info.exists || info.isDirectory || info.size < 1 || info.size > MAX_BYTES) throw new Error('Фотография недоступна или превышает 12 МБ. Выберите другой файл.')
  const base = directory(scope)
  await FileSystem.makeDirectoryAsync(base, { intermediates: true })
  const key = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}.img`
  const target = base + key
  await FileSystem.copyAsync({ from: uri, to: target })
  const copied = await FileSystem.getInfoAsync(target)
  if (!copied.exists || copied.isDirectory || copied.size !== info.size) throw new Error('Не удалось сохранить фотографию. Проверьте свободное место.')
  return { hero: target, localHeroKey: key }
}

export async function restoreLocalCarPhotos(cars: CarRecord[], scope: string): Promise<CarRecord[]> {
  return Promise.all(cars.map(async car => {
    if (!car.localHeroKey || !validKey(car.localHeroKey)) return car
    const uri = directory(scope) + car.localHeroKey
    const info = await FileSystem.getInfoAsync(uri).catch(() => null)
    return { ...car, hero: info?.exists && !info.isDirectory ? uri : car.remoteHero || '' }
  }))
}
