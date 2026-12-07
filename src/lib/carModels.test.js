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
