import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matchesCrmQuery } from './crmSearch.js'

const row = {
  client: { name: 'Иван Петров', phone: '+7 (999) 333-22-11', email: 'ivan@example.test' },
  car: { make: 'BMW', model: 'i3', plate: 'H021OM', plateRegion: '797', vin: 'WBA12345678901234' },
  cars: [{ make: 'Kia', model: 'Rio', plate: 'А123ВС', plateRegion: '77', vin: '', clientPhone: '8 912 000 11 22' }],
}

test('имя, почта, марка — подстрокой без учёта регистра', () => {
  assert.ok(matchesCrmQuery(row, 'иван'))
  assert.ok(matchesCrmQuery(row, 'EXAMPLE'))
  assert.ok(matchesCrmQuery(row, 'kia'))
  assert.ok(!matchesCrmQuery(row, 'тойота'))
})

test('госномер кириллицей и латиницей, с пробелами и частью', () => {
  for (const q of ['н021ом797', 'H021OM797', 'h021om', 'Н 021 ОМ 797', '021ом', 'а123вс77', 'A123BC', '797']) {
    assert.ok(matchesCrmQuery(row, q), q)
  }
  assert.ok(!matchesCrmQuery(row, 'н999ом'))
})

test('телефон в любом виде и частью', () => {
  for (const q of ['999333', '9993332211', '89993332211', '+7 999 333', '8 (999) 333-22', '7999333', '912000', '8912']) {
    assert.ok(matchesCrmQuery(row, q), q)
  }
  assert.ok(!matchesCrmQuery(row, '555444'))
})

test('буквы без цифр не ищутся как госномер', () => {
  assert.ok(!matchesCrmQuery({ client: { name: 'Олег' }, car: { plate: 'M123EP', plateRegion: '77' } }, 'мер'))
})

test('VIN частью', () => {
  assert.ok(matchesCrmQuery(row, 'wba1234'))
})
