/**
 * Справочник марок и моделей для приложения из того же пакета, что у сайта (`@al-bani/car-brands`).
 * На сайте модели грузятся по файлу на марку (import.meta.glob); в React Native так нельзя —
 * собираем один компактный JSON: { makes: [...], models: { [марка]: [...] } }.
 * Российские марки и свои списки (BMW, Mercedes-Benz) добавляет `src/lib/carModels.js` уже в приложении.
 *
 * Запуск из expo/: node scripts/build-car-catalog.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { extractModelLabels, uniqSorted } from '../../src/lib/carModels.js'

const here = dirname(fileURLToPath(import.meta.url))
const pkg = join(here, '../../node_modules/@al-bani/car-brands/assets')
const brands = JSON.parse(readFileSync(join(pkg, 'brands.json'), 'utf8'))

const makes = []
const models = {}
for (const b of brands) {
  const label = String(b?.label || '').trim()
  if (!label || b?.value == null) continue
  makes.push(label)
  try {
    const data = JSON.parse(readFileSync(join(pkg, 'model', `${b.value}.json`), 'utf8'))?.data
    const list = uniqSorted(extractModelLabels(data))
    if (list.length) models[label] = list
  } catch {
    // у марки нет файла моделей — останутся российский справочник и ввод вручную
  }
}

const out = join(here, '../src/data/car-catalog.json')
writeFileSync(out, JSON.stringify({ makes, models }))
console.log(`${makes.length} марок, ${Object.keys(models).length} со списком моделей → ${out}`)
