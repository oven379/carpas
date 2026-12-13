import { useState } from 'react'
import { QrCodeImage } from './QrCodeImage.jsx'
import { useRepo } from './useRepo.js'
import { absoluteUrl } from '../lib/siteOrigin.js'

/** В карточке клиента: QR, по которому клиент регистрируется и получает авто в свой гараж. */
export function ServiceClientQr({ carId, carName }) {
  const r = useRepo()
  const [state, setState] = useState({ open: false, loading: false, error: '', token: '' })

  async function show() {
    setState({ open: true, loading: true, error: '', token: '' })
    try {
      const invite = await r.createServiceClientQr(carId)
      setState({ open: true, loading: false, error: '', token: invite.token })
    } catch (e) {
      setState({ open: true, loading: false, error: e?.body?.message || 'Не получилось создать код.', token: '' })
    }
  }

  if (!state.open) {
    return (
      <button type="button" className="btn" data-variant="secondary" onClick={show}>
        QR для клиента{carName ? `: ${carName}` : ''}
      </button>
    )
  }
  return (
    <div className="qrDialog">
      <p className="muted small">
        Клиент сканирует код камерой телефона, регистрируется в КарПас — и {carName || 'авто'} сразу в его гараже.
        Код действует 30 дней и срабатывает один раз.
      </p>
      {state.loading ? <p className="muted small" role="status">Готовим код…</p> : null}
      {state.error ? <p className="muted small" role="alert">{state.error}</p> : null}
      {state.token ? <QrCodeImage value={absoluteUrl(`/qr/${state.token}`)} label={`QR-код для клиента${carName ? `: ${carName}` : ''}`} /> : null}
      <button type="button" className="link" onClick={() => setState((s) => ({ ...s, open: false }))}>Скрыть код</button>
    </div>
  )
}
