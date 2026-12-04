import test from 'node:test'
import assert from 'node:assert/strict'
import { dedupeCarsById } from './garageLimits.js'

test('dedupeCarsById убирает повторы и записи без id, не мутируя вход', () => {
  const input = [{ id: 1 }, { id: '1' }, { id: 2 }, { id: null }, { id: '' }, {}]
  const out = dedupeCarsById(input)
  assert.deepEqual(out.map((c) => String(c.id)), ['1', '2'])
  assert.equal(input.length, 6)
  assert.deepEqual(dedupeCarsById(undefined), [])
})
