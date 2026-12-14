import { addVisit, api, expect, randomVin, test } from './helpers.js'

/** Пробег и публичная ссылка: docs/FLOWS.md, № 6, 9, 10; ссылка доступна сразу. */

test('владелец вносит старую запись с меньшим пробегом, а пробег, который падает со временем, не проходит', async ({ openAs, accounts }) => {
  const owner = await openAs('client')
  const car = await api(accounts.client, 'POST', 'owners/cars', { vin: randomVin(), make: 'Lada', model: 'Vesta', year: 2020, mileageKm: 60000, legalConsentAccepted: true })
  await api(accounts.client, 'POST', `owners/cars/${car.id}/events`, { title: 'Шиномонтаж', at: '2026-11-01T12:00:00Z', mileageKm: 60000, services: ['Шиномонтаж'] })

  await owner.goto(`/car/${car.id}/history?new=1`)
  await owner.getByLabel('Дата записи').fill('2025-05-01')
  await expect(owner.getByText('От 0 до 60 000 км')).toBeVisible()
  await owner.getByLabel('Дата записи').fill('2026-12-01')
  await expect(owner.getByText('Минимум 60 000 км')).toBeVisible()

  await expect(api(accounts.client, 'POST', `owners/cars/${car.id}/events`, { title: 'Мойка', at: '2026-12-01T12:00:00Z', mileageKm: 50000, services: ['Мойка'] })).rejects.toThrow(/422/)
  await api(accounts.client, 'POST', `owners/cars/${car.id}/events`, { title: 'Замена масла', at: '2025-05-01T12:00:00Z', mileageKm: 40000, services: ['Замена масла'] })
  await owner.goto(`/car/${car.id}/history`)
  await expect(owner.getByText('Замена масла').first()).toBeVisible()
})

test('ошибку в пробеге карточки владелец исправляет вниз до пробега визитов', async ({ accounts, serviceCar }) => {
  await addVisit(accounts.service, serviceCar)
  const car = await api(accounts.client, 'POST', 'owners/cars/attach-existing', { carId: Number(serviceCar.id) })
  await api(accounts.client, 'PATCH', `owners/cars/${car.id}`, { mileageKm: 900000 })
  await expect(api(accounts.client, 'PATCH', `owners/cars/${car.id}`, { mileageKm: 50000 })).rejects.toThrow(/422/)
  const fixed = await api(accounts.client, 'PATCH', `owners/cars/${car.id}`, { mileageKm: 51000 })
  expect(fixed.mileageKm).toBe(51000)
})

test('владелец делится историей сразу, без условий по числу записей', async ({ openAs, accounts }) => {
  const owner = await openAs('client')
  const car = await api(accounts.client, 'POST', 'owners/cars', { vin: randomVin(), make: 'Lada', model: 'Vesta', year: 2020, mileageKm: 1000, legalConsentAccepted: true })
  owner.on('dialog', (dialog) => void dialog.dismiss())
  await owner.goto(`/car/${car.id}`)
  await owner.getByRole('button', { name: 'Поделиться историей автомобиля' }).click()
  const dialog = owner.getByRole('dialog', { name: 'Поделиться историей' })
  await dialog.getByRole('button', { name: 'Создать и скопировать ссылку' }).click()
  await expect(dialog.getByText('/share/')).toBeVisible()
  const shares = await api(accounts.client, 'GET', `owners/cars/${car.id}/shares`)
  expect(shares).toHaveLength(1)
})

test('форма визита сервиса: дата за последний месяц, без совета, напоминание клиенту', async ({ openAs, serviceCar }) => {
  const service = await openAs('service')
  await service.goto(`/car/${serviceCar.id}/history?new=1`)
  const date = service.getByLabel('Дата записи')
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Moscow' })
  await expect(date).toHaveAttribute('max', today)
  const min = await date.getAttribute('min')
  const days = (Date.parse(today) - Date.parse(min)) / 86400000
  expect(days).toBeGreaterThanOrEqual(28)
  expect(days).toBeLessThanOrEqual(31)
  await expect(service.getByText('Совет от сервиса')).toHaveCount(0)
  await expect(service.getByText('Напомнить клиенту через')).toBeVisible()
  await expect(service.locator('.visitFormSvc__summary').first().locator('.visitFormSvc__chevron')).toBeVisible()
  await expect(service.locator('.svcdd__count')).toHaveCount(0)
})

test('у владельца в форме записи нет совета к визиту', async ({ openAs, accounts }) => {
  const owner = await openAs('client')
  const car = await api(accounts.client, 'POST', 'owners/cars', { vin: randomVin(), make: 'Lada', model: 'Vesta', year: 2020, mileageKm: 1000, legalConsentAccepted: true })
  await owner.goto(`/car/${car.id}/history?new=1`)
  await expect(owner.getByLabel('Дата записи')).toBeVisible()
  await expect(owner.getByText('Совет к этому визиту')).toHaveCount(0)
})

/** 1×1 PNG: фото для формы визита. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

test('новая запись создаётся только по «Сохранить», фото загружаются после неё', async ({ openAs, accounts }) => {
  const owner = await openAs('client')
  const car = await api(accounts.client, 'POST', 'owners/cars', { vin: randomVin(), make: 'Lada', model: 'Vesta', year: 2020, mileageKm: 1000, legalConsentAccepted: true })
  await owner.goto(`/car/${car.id}/history?new=1`)
  await owner.getByLabel('Заголовок').fill('Замена фильтров')
  await owner.getByLabel('Пробег (км)').fill('1200')
  await owner.locator('input[type="file"][accept="image/*"]').setInputFiles([
    { name: 'a.png', mimeType: 'image/png', buffer: PNG },
    { name: 'b.png', mimeType: 'image/png', buffer: PNG },
  ])
  await expect(owner.getByText('Фото загрузятся после сохранения визита')).toBeVisible()
  // Пока не нажали «Сохранить», записи нет — ни черновика, ни визита.
  expect(await api(accounts.client, 'GET', `owners/cars/${car.id}/events`)).toHaveLength(0)

  await owner.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect.poll(async () => (await api(accounts.client, 'GET', `owners/cars/${car.id}/events`)).length).toBe(1)
  const [visit] = await api(accounts.client, 'GET', `owners/cars/${car.id}/events`)
  expect(visit.isDraft).toBe(false)
  await expect
    .poll(async () => (await api(accounts.client, 'GET', `owners/cars/${car.id}/docs`)).filter((d) => String(d.eventId) === String(visit.id)).length)
    .toBe(2)
})
