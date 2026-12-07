import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { extractModelLabels } from './carModels.js'

const require = createRequire(import.meta.url)

test('раскрывает группы серий и пропускает пункты «вся серия»', () => {
  const data = [
    {
      optgroupLabel: '3er Reihe',
      items: [
        { value: 21, label: '3er Reihe (All)', isGroup: true },
        { value: 9, label: '318' },
        { value: 10, label: '320' },
      ],
    },
    { value: 71, label: '2002' },
  ]
  assert.deepEqual(extractModelLabels(data), ['318', '320', '2002'])
})

test('убирает «Andere» и пустые значения, не падает на мусоре', () => {
  assert.deepEqual(extractModelLabels([{ label: 'Andere' }, { label: '  ' }, null, { label: ' X5 ' }]), ['X5'])
  assert.deepEqual(extractModelLabels(undefined), [])
})

test('BMW из пакета содержит модели серий', () => {
  const bmw = require('@al-bani/car-brands/assets/model/3500.json')
  const labels = extractModelLabels(bmw.data)
  for (const m of ['320', '520', 'X5', 'M3']) assert.ok(labels.includes(m), m)
  assert.ok(!labels.includes('Andere'))
  assert.ok(!labels.some((l) => l.endsWith('(All)')))
})

test('в списке марок есть китайские и отечественные марки, без дублей с пакетом', async () => {
  const { mergeMakes } = await import('./carModels.js')
  const brands = require('@al-bani/car-brands/assets/brands.json').map((b) => b.label)
  const makes = mergeMakes(brands, ['bmw', 'Моя марка'])
  for (const m of ['Chery', 'Geely', 'Haval', 'Changan', 'Tank', 'УАЗ', 'ГАЗ', 'Москвич', 'BMW', 'Моя марка']) {
    assert.ok(makes.includes(m), m)
  }
  const keys = makes.map((m) => m.toLowerCase())
  assert.equal(new Set(keys).size, keys.length)
  assert.ok(!makes.includes('bmw'))
})

test('российские модели находятся без учёта регистра марки', async () => {
  const { ruModelsForMake } = await import('./carModels.js')
  assert.ok(ruModelsForMake('hyundai').includes('Solaris'))
  assert.ok(ruModelsForMake('HAVAL').includes('Jolion'))
  assert.deepEqual(ruModelsForMake('Нет такой'), [])
})

test('справочник: у каждой марки есть модели и нет дублей', async () => {
  const { RU_CAR_CATALOG } = await import('./carCatalogRu.js')
  for (const [make, models] of Object.entries(RU_CAR_CATALOG)) {
    assert.ok(models.length > 0, make)
    const keys = models.map((m) => m.trim().toLowerCase())
    assert.equal(new Set(keys).size, keys.length, make)
  }
})

test('BMW и Mercedes-Benz: свой список серий и классов вместо моторных индексов', async () => {
  const { overrideModelsForMake } = await import('./carModels.js')
  const bmw = overrideModelsForMake('bmw')
  for (const m of ['3 серии', '5 серии', 'X5', 'M5', 'i5', 'XM']) assert.ok(bmw.includes(m), m)
  assert.ok(!bmw.includes('320'))
  const mb = overrideModelsForMake('Mercedes-Benz')
  for (const m of ['C-Класс', 'E-Класс', 'GLE', 'G-Класс', 'Sprinter']) assert.ok(mb.includes(m), m)
  assert.equal(overrideModelsForMake('Audi'), null)
})

test('свои списки моделей без дублей', async () => {
  const { RU_MODEL_OVERRIDES } = await import('./carCatalogRu.js')
  for (const [make, models] of Object.entries(RU_MODEL_OVERRIDES)) {
    const keys = models.map((m) => m.trim().toLowerCase())
    assert.equal(new Set(keys).size, keys.length, make)
  }
})
