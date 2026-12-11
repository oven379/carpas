import { addVisit, api, attachCarByVin, deleteCar, expect, phoneDigits, randomVin, test } from './helpers.js'

/** Клиент сервиса не должен теряться из-за действий владельца авто. Правила — docs/CRM_CLIENTS.md. */

const clientRow = (page, name) => page.getByRole('tabpanel').getByRole('button').filter({ hasText: name })

test('сервис добавляет авто с контактами — клиент появляется в CRM', async ({ openAs }) => {
  const page = await openAs('service')
  await page.goto('/create')
  await page.getByLabel('VIN', { exact: true }).fill(randomVin())
  await page.getByRole('button', { name: 'Проверить VIN и продолжить' }).click()
  await page.getByLabel('Марка', { exact: true }).fill('BMW')
  await page.getByLabel('Модель', { exact: true }).fill('X5')
  await page.getByLabel('Имя', { exact: true }).fill('Анна')
  await page.getByLabel('Телефон', { exact: true }).fill('+7 999 123-45-67')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Добавить автомобиль' }).click()
  await expect(page).toHaveURL(/\/car\/\d+/)

  await page.goto('/detailing/clients')
  await expect(clientRow(page, 'Анна')).toContainText('BMW X5')
})

test('владелец удалил авто — визит и клиент остались у сервиса, личная запись стёрта', async ({ openAs, accounts, serviceCar }) => {
  await addVisit(accounts.service, serviceCar)

  const owner = await openAs('client')
  await attachCarByVin(owner, serviceCar.vin)
  await api(accounts.client, 'POST', `owners/cars/${serviceCar.id}/events`, {
    title: 'Моя личная запись', at: new Date().toISOString(), mileageKm: 52000,
  })
  expect(await deleteCar(owner, serviceCar.id)).toContain('Визиты, которые добавили сервисы, останутся')

  const service = await openAs('service')
  await service.goto('/detailing/clients')
  await expect(clientRow(service, accounts.client.name)).toContainText('Полировка кузова')
  await service.goto(`/car/${serviceCar.id}/history`)
  await expect(service.getByText('Полировка кузова').first()).toBeVisible()
  await expect(service.getByText('Моя личная запись')).toHaveCount(0)
})

test('клиент без визитов возвращается в CRM после удаления авто владельцем', async ({ openAs, accounts, serviceCar }) => {
  const owner = await openAs('client')
  await attachCarByVin(owner, serviceCar.vin)
  await deleteCar(owner, serviceCar.id)

  const service = await openAs('service')
  await service.goto('/detailing/clients')
  await expect(clientRow(service, accounts.client.name)).toBeVisible()
  await expect(service.locator(`a[href*="${phoneDigits(accounts.client.phone)}"]`)).toBeVisible()
})

test('новый владелец не получает контакты прежнего клиента', async ({ openAs, accounts, serviceCar }) => {
  await addVisit(accounts.service, serviceCar)
  const page = await openAs('buyer')
  const leaks = []
  const checks = []
  page.on('response', (response) => {
    if (!response.url().includes('/api/')) return
    checks.push(response.text().then((body) => {
      if (body.includes(phoneDigits(accounts.client.phone)) || body.includes(accounts.client.email)) leaks.push(response.url())
    }, () => {}))
  })

  await attachCarByVin(page, serviceCar.vin)
  await page.goto(`/car/${serviceCar.id}`)
  await expect(page.getByText('BMW X5').first()).toBeVisible()
  await page.goto(`/car/${serviceCar.id}/history`)
  await expect(page.getByText('Полировка кузова').first()).toBeVisible()
  await Promise.all(checks)

  expect(checks.length).toBeGreaterThan(0)
  expect(leaks).toEqual([])
})

test('сервису при удалении авто не обещают сохранить визиты', async ({ openAs, serviceCar }) => {
  const message = await deleteCar(await openAs('service'), serviceCar.id)
  expect(message).toContain('из вашего кабинета')
  expect(message).not.toContain('останутся в истории')
})

/** Известные дыры: test.fail ждёт падения и стоит прямо перед проверкой,
 * чтобы сбой подготовки не сошёл за дыру. Когда дыру исправят, тест «покраснеет» — уберите test.fail. */
test.describe('этап 2', () => {
  test('клиент без визитов виден в CRM, пока авто у владельца', async ({ openAs, accounts, serviceCar }) => {
    await attachCarByVin(await openAs('client'), serviceCar.vin)
    const service = await openAs('service')
    await service.goto('/detailing/clients')
    test.fail()
    await expect(clientRow(service, accounts.client.name)).toBeVisible()
  })

  test('заметка о клиенте видна после того, как он завёл аккаунт', async ({ openAs, accounts, serviceCar }) => {
    await addVisit(accounts.service, serviceCar)
    await api(accounts.service, 'PATCH', `detailings/crm/clients/${serviceCar.id}/note`, { note: 'Звонить после 18:00', discountPercent: 10 })
    await attachCarByVin(await openAs('client'), serviceCar.vin)
    const service = await openAs('service')
    await service.goto('/detailing/clients')
    await expect(clientRow(service, accounts.client.name)).toBeVisible()
    test.fail()
    await expect(service.getByText('Звонить после 18:00')).toBeVisible()
  })
})
