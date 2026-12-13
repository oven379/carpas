import { api, expect, randomVin, test } from './helpers.js'

/** QR-коды: владелец показывает сервису, сервис показывает клиенту. */

test('сервис сканирует QR владельца и сразу получает авто', async ({ openAs, accounts }) => {
  const owner = await openAs('client')
  const car = await api(accounts.client, 'POST', 'owners/cars', { vin: randomVin(), make: 'Lada', model: 'Vesta', year: 2020, mileageKm: 1000, legalConsentAccepted: true })
  await owner.goto(`/car/${car.id}`)
  await owner.getByRole('button', { name: 'QR-код для сервиса' }).click()
  await expect(owner.getByRole('img', { name: 'QR-код авто для сервиса' })).toBeVisible()

  const { token } = await api(accounts.client, 'POST', `owners/cars/${car.id}/qr`)
  const service = await openAs('service')
  await service.goto(`/qr/${token}`)
  await expect(service).toHaveURL(new RegExp(`/car/${car.id}$`))
  await service.goto('/detailing/clients')
  await expect(service.getByText('Lada Vesta').first()).toBeVisible()
})

test('клиент сканирует QR сервиса и авто оказывается в его гараже', async ({ openAs, accounts, browser, baseURL }) => {
  const car = await api(accounts.service, 'POST', 'cars', {
    vin: randomVin(), make: 'Kia', model: 'Rio', year: 2018, mileageKm: 20000, clientName: 'Ольга', clientPhone: '+7 900 111-22-33', legalConsentAccepted: true,
  })
  const service = await openAs('service')
  await service.goto('/detailing/clients')
  await service.locator('.detCrmRow').filter({ hasText: 'Ольга' }).getByLabel(/^Профиль клиента:/).click()
  await service.getByRole('button', { name: 'QR для клиента' }).click()
  await expect(service.getByRole('dialog', { name: 'QR-код для клиента' }).getByRole('img', { name: 'QR-код для клиента' })).toBeVisible()

  const { token } = await api(accounts.service, 'POST', `detailings/crm/cars/${car.id}/qr`)
  const guestContext = await browser.newContext({ baseURL })
  const guest = await guestContext.newPage()
  await guest.goto(`/qr/${token}`)
  await expect(guest.getByRole('link', { name: 'Зарегистрироваться' })).toBeVisible()
  await guestContext.close()

  const buyer = await openAs('buyer')
  await buyer.goto(`/qr/${token}`)
  await expect(buyer).toHaveURL(new RegExp(`/car/${car.id}$`))
  await buyer.goto('/garage')
  await expect(buyer.getByText('Kia Rio').first()).toBeVisible()
})
