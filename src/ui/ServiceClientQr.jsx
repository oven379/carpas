import { useRef, useState } from 'react'
import { AppDialog } from './AppDialog.jsx'
import { QrCodeImage } from './QrCodeImage.jsx'
import { useRepo } from './useRepo.js'
import { absoluteUrl } from '../lib/siteOrigin.js'

/** В карточке клиента: QR во всплывающем окне — клиент регистрируется и получает авто в свой гараж. */
export function ServiceClientQr({ carId, carName }) {
  const r = useRepo()
  const dialog = useRef(null)
  const [state, setState] = useState({ loading: false, error: '', token: '' })

  async function open() {
    dialog.current?.showModal()
    setState({ loading: true, error: '', token: '' })
    try {
      const invite = await r.createServiceClientQr(carId)
      setState({ loading: false, error: '', token: invite.token })
    } catch (e) {
      setState({ loading: false, error: e?.body?.message || 'Не получилось создать код.', token: '' })
    }
  }

  return (
    <>
      <button type="button" className="btn serviceClientQr__btn" data-variant="secondary" aria-haspopup="dialog" onClick={open}>
        QR для клиента{carName ? `: ${carName}` : ''}
      </button>
      <AppDialog ref={dialog} title="QR-код для клиента">
        <div className="qrDialog">
          <p className="muted small">
            Клиент сканирует код камерой телефона, регистрируется в КарПас - и {carName || 'авто'} сразу в его гараже.
            Код действует 30 дней и срабатывает один раз.
          </p>
          {state.loading ? <p className="muted small" role="status">Готовим код…</p> : null}
          {state.error ? <p className="muted small" role="alert">{state.error}</p> : null}
          {state.token ? <QrCodeImage value={absoluteUrl(`/qr/${state.token}`)} label={`QR-код для клиента${carName ? `: ${carName}` : ''}`} /> : null}
        </div>
      </AppDialog>
    </>
  )
}
