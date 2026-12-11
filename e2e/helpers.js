import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { test as base, expect } from '@playwright/test'

export const API = 'http://127.0.0.1:8088/api'
export { expect }

const VIN_CHARS = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789'
export function randomVin() {
  return Array.from({ length: 17 }, () => VIN_CHARS[Math.floor(Math.random() * VIN_CHARS.length)]).join('')
}

/** Последние 10 цифр: по ним ищем телефон в ответах и на странице в любом формате. */
export function phoneDigits(value) {
  return String(value || '').replace(/\D/g, '').slice(-10)
}

/** Запрос к API от имени аккаунта — чтобы подготовить данные, не прокликивая лишние экраны. */
export async function api(account, method, path, body) {
  const res = await fetch(`${API}/${path}`, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${account.token}` },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${text.slice(0, 500)}`)
  return JSON.parse(text)
}

function storageFor(role, account) {
  const session = role === 'service'
    ? { 'auth.detailingId': String(account.id), 'auth.detailingToken': account.token }
    : { 'auth.owner': { email: account.email, name: account.name }, 'auth.ownerToken': account.token }
  return Object.entries(session).map(([key, value]) => ({ name: `cp.mvp.v1.${key}`, value: JSON.stringify(value) }))
}

export const test = base.extend({
  /** Новый сервис и два владельца: client — клиент сервиса, buyer — посторонний человек. */
  accounts: async ({}, use) => {
    const out = execFileSync('docker', ['compose', 'exec', '-T', 'backend', 'php'], {
      input: readFileSync(new URL('./create-accounts.php', import.meta.url)),
      encoding: 'utf8',
    })
    await use(JSON.parse(out))
  },

  /** openAs('service' | 'client' | 'buyer') — отдельное окно, уже вошедшее в аккаунт. */
  openAs: async ({ browser, baseURL, accounts }, use) => {
    const contexts = []
    await use(async (who) => {
      const context = await browser.newContext({
        baseURL,
        storageState: { cookies: [], origins: [{ origin: baseURL, localStorage: storageFor(who, accounts[who]) }] },
      })
      contexts.push(context)
      // Метрика, шрифты и прочее внешнее тестам не нужны.
      await context.route((url) => url.origin !== baseURL && url.protocol.startsWith('http'), (route) => route.abort())
      return context.newPage()
    })
    await Promise.all(contexts.map((context) => context.close()))
  },

  /** Авто, которое сервис завёл на клиента Ивана (телефон и почта — как в аккаунте client). */
  serviceCar: async ({ accounts }, use) => {
    const { service, client } = accounts
    await use(await api(service, 'POST', 'cars', {
      vin: randomVin(), make: 'BMW', model: 'X5', year: 2019, mileageKm: 50000,
      clientName: client.name, clientPhone: client.phone, clientEmail: client.email, legalConsentAccepted: true,
    }))
  },
})

export async function addVisit(service, car, title = 'Полировка кузова') {
  return api(service, 'POST', `cars/${car.id}/events`, {
    title, at: new Date().toISOString(), mileageKm: 51000, services: ['Полировка'],
  })
}

/** Владелец вводит VIN, система находит карточку сервиса, владелец добавляет её в гараж. */
export async function attachCarByVin(page, vin) {
  await page.goto('/create')
  await page.getByLabel('VIN', { exact: true }).fill(vin)
  await page.getByRole('button', { name: 'Проверить VIN и продолжить' }).click()
  const dialog = page.getByRole('dialog', { name: 'Автомобиль уже в системе' })
  await dialog.getByRole('button', { name: 'Добавить в гараж' }).click()
  await expect(dialog).toBeHidden()
}

/** Удаляет авто через форму и возвращает текст окна подтверждения. */
export async function deleteCar(page, carId) {
  let message = ''
  page.once('dialog', (dialog) => {
    message = dialog.message()
    void dialog.accept()
  })
  await page.goto(`/car/${carId}/edit`)
  await page.getByRole('button', { name: 'Удалить авто' }).click()
  await expect(page).not.toHaveURL(/\/edit/)
  return message
}
