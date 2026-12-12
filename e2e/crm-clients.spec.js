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
  await expect(clientRow(service, accounts.client.name)).toContainText('Раньше: BMW X5')
  await expect(clientRow(service, accounts.client.name)).toContainText('Полировка кузова')
  await service.goto(`/car/${serviceCar.id}/history`)
  await expect(service.getByText('Полировка кузова').first()).toBeVisible()
  await expect(service.getByText('Моя личная запись')).toHaveCount(0)
})

test('клиент без визитов остаётся в CRM после удаления авто владельцем', async ({ openAs, accounts, serviceCar }) => {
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

test('клиент без визитов виден, пока авто у владельца, а доступ можно запросить', async ({ openAs, accounts, serviceCar }) => {
  await attachCarByVin(await openAs('client'), serviceCar.vin)
  const service = await openAs('service')
  await service.goto('/detailing/clients')
  await expect(clientRow(service, accounts.client.name)).toContainText('BMW X5')
  await service.getByRole('button', { name: 'Запросить доступ к авто' }).click()
  await service.getByRole('button', { name: 'Проверить VIN и продолжить' }).click()
  await service.getByRole('button', { name: 'Запросить добавление' }).click()
  await expect(service.getByRole('status')).toContainText('Запрос отправлен')
})

test('заметка и скидка остаются после того, как клиент завёл аккаунт', async ({ openAs, accounts, serviceCar }) => {
  await addVisit(accounts.service, serviceCar)
  const service = await openAs('service')
  await service.goto('/detailing/clients')
  await service.getByRole('button', { name: 'Добавить', exact: true }).click()
  await service.getByLabel('Скидка в процентах').fill('10')
  await service.getByLabel('Заметка о клиенте').fill('Звонить после 18:00')
  await service.getByRole('button', { name: 'Сохранить' }).click()
  await expect(service.getByRole('button', { name: 'Изменить' })).toBeVisible()

  await attachCarByVin(await openAs('client'), serviceCar.vin)
  await service.reload()
  await expect(clientRow(service, accounts.client.name)).toBeVisible()
  await expect(service.getByText('Звонить после 18:00')).toBeVisible()
  await expect(service.getByText('−10%')).toBeVisible()
})

test('авто завёл другой человек — клиент прежний, чужих контактов сервис не видит', async ({ openAs, accounts, serviceCar }) => {
  await addVisit(accounts.service, serviceCar)
  await attachCarByVin(await openAs('buyer'), serviceCar.vin)

  const service = await openAs('service')
  for (const path of ['/detailing/clients', `/car/${serviceCar.id}`]) {
    await service.goto(path)
    await expect(service.getByText(accounts.client.name).first()).toBeVisible()
    const html = await service.content()
    expect(html).not.toContain(accounts.buyer.email)
    expect(html).not.toContain(accounts.buyer.name)
  }
})

test('клиенту без авто можно добавить новое или удалить его', async ({ openAs, accounts, serviceCar }) => {
  const service = await openAs('service')
  await deleteCar(service, serviceCar.id)
  await service.goto('/detailing/clients')
  await expect(clientRow(service, accounts.client.name)).toContainText('Раньше: BMW X5')

  await service.getByRole('button', { name: 'Добавить авто', exact: true }).click()
  await service.getByLabel('VIN', { exact: true }).fill(randomVin())
  await service.getByRole('button', { name: 'Проверить VIN и продолжить' }).click()
  await expect(service.getByLabel('Имя', { exact: true })).toHaveValue(accounts.client.name)
  await service.getByLabel('Марка', { exact: true }).fill('Kia')
  await service.getByLabel('Модель', { exact: true }).fill('K5')
  await service.getByRole('checkbox').check()
  await service.getByRole('button', { name: 'Добавить автомобиль' }).click()
  await expect(service).toHaveURL(/\/car\/\d+/)
  await service.goto('/detailing/clients')
  await expect(clientRow(service, accounts.client.name)).toHaveCount(1)
  await expect(clientRow(service, accounts.client.name)).toContainText('Kia K5')

  service.once('dialog', (dialog) => void dialog.accept())
  await service.getByRole('button', { name: 'Удалить клиента' }).click()
  await expect(clientRow(service, accounts.client.name)).toHaveCount(0)
  await expect(clientRow(service, 'Kia K5')).toContainText('Контакт не указан')
})

test('два авто клиента — одна строка', async ({ openAs, accounts, serviceCar }) => {
  await api(accounts.service, 'POST', 'cars', {
    vin: randomVin(), make: 'Kia', model: 'K5', year: 2021,
    clientName: accounts.client.name, clientPhone: accounts.client.phone, legalConsentAccepted: true,
  })
  const service = await openAs('service')
  await service.goto('/detailing/clients')
  await expect(clientRow(service, accounts.client.name)).toHaveCount(1)
  await expect(clientRow(service, accounts.client.name)).toContainText('и ещё 1')
  await service.getByRole('tab', { name: /Без авто/ }).click()
  await expect(clientRow(service, accounts.client.name)).toHaveCount(0)
})

for (const [answer, expected] of [['Да', 'BMW X5'], ['Нет', 'Раньше: BMW X5']]) {
  test(`авто завёл другой человек — сервис отвечает «${answer}»`, async ({ openAs, accounts, serviceCar }) => {
    await addVisit(accounts.service, serviceCar)
    await attachCarByVin(await openAs('buyer'), serviceCar.vin)

    const service = await openAs('service')
    await service.goto('/detailing/clients')
    await expect(clientRow(service, accounts.client.name)).toContainText('Нужен ответ')
    await expect(service.getByText(`Это ваш клиент ${accounts.client.name}?`)).toBeVisible()
    await service.getByRole('group', { name: 'Вопрос о владельце' }).getByRole('button', { name: answer }).click()

    await expect(service.getByRole('group', { name: 'Вопрос о владельце' })).toHaveCount(0)
    await expect(clientRow(service, accounts.client.name)).not.toContainText('Нужен ответ')
    await expect(clientRow(service, accounts.client.name)).toContainText(expected)
    await expect(service.locator('body')).not.toContainText(accounts.buyer.email)
  })
}
