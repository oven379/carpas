import { API } from './helpers.js'

export default async function globalSetup() {
  const ok = await fetch(`${API}/health`).then((r) => r.ok, () => false)
  if (!ok) throw new Error('Локальный API не отвечает. Запустите: docker compose up -d && npm run docker:migrate')
}
