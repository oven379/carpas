import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

/** QR-код ссылки картинкой. Рисуется на устройстве, ссылка никуда не отправляется. */
export function QrCodeImage({ value, size = 240, label = 'QR-код' }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let alive = true
    if (!value) return undefined
    QRCode.toDataURL(value, { width: size * 2, margin: 1, errorCorrectionLevel: 'M' })
      .then((url) => { if (alive) setSrc(url) })
      .catch(() => { if (alive) setSrc('') })
    return () => { alive = false }
  }, [value, size])
  if (!value || !src) return <div className="qrCode" style={{ width: size, height: size }} aria-busy="true" />
  return <img className="qrCode" src={src} width={size} height={size} alt={label} />
}
