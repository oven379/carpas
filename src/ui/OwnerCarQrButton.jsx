import { QrCode } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { AppDialog } from './AppDialog.jsx'
import { QrCodeImage } from './QrCodeImage.jsx'
import { useRepo } from './useRepo.js'
import { absoluteUrl } from '../lib/siteOrigin.js'

/** Кнопка «QR для сервиса» в карточке авто владельца: сервис сканирует код и сразу добавляет авто к себе. */
export function OwnerCarQrButton({ carId }) {
  const r = useRepo()
  const dialog = useRef(null)
  const [state, setState] = useState({ loading: false, error: false, invite: null })
  const [now, setNow] = useState(() => Date.now())

  async function load() {
    setState({ loading: true, error: false, invite: null })
    try {
      setState({ loading: false, error: false, invite: await r.createOwnerCarQr(carId) })
    } catch {
      setState({ loading: false, error: true, invite: null })
    }
  }

  const open = () => {
    dialog.current?.showModal()
    void load()
  }

  const { loading, error, invite } = state
  const expired = invite ? Date.parse(invite.expiresAt) <= now : false
  useEffect(() => {
    if (!invite) return undefined
    const t = window.setInterval(() => setNow(Date.now()), 15_000)
    return () => window.clearInterval(t)
  }, [invite])

  return (
    <>
      <button type="button" className="btn carPage__shareBtn" data-variant="ghost" aria-label="QR-код для сервиса" aria-haspopup="dialog" title="QR для сервиса" onClick={open}>
        <QrCode size={20} aria-hidden="true" />
      </button>
      <AppDialog ref={dialog} title="QR-код для сервиса">
        {loading ? <p className="muted small" role="status">Готовим код…</p> : error ? (
          <div className="row gap wrap" role="status">
            <span className="muted small">Не получилось создать код.</span>
            <button type="button" className="link" onClick={load}>Попробовать снова</button>
          </div>
        ) : invite ? (
          <div className="qrDialog">
            <p className="muted small">
              Покажите код сервису: он отсканирует его и сразу добавит авто к себе, а вы станете его клиентом.
              Код действует 15 минут.
            </p>
            {expired ? (
              <div className="qrDialog__expired">
                <p className="muted small">Код устарел.</p>
                <button type="button" className="btn" data-variant="primary" onClick={load}>Показать новый</button>
              </div>
            ) : (
              <QrCodeImage value={absoluteUrl(`/qr/${invite.token}`)} label="QR-код авто для сервиса" />
            )}
          </div>
        ) : null}
      </AppDialog>
    </>
  )
}
