import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Card, PageLoadSpinner } from '../components.jsx'
import { useRepo, invalidateRepo } from '../useRepo.js'
import { hasDetailingSession, hasOwnerSession } from '../auth.js'
import { Seo } from '../../seo/Seo.jsx'

function carTitle(car) {
  return [car?.make, car?.model].filter(Boolean).join(' ') || 'Автомобиль'
}

/**
 * Страница, куда ведёт QR-код.
 * owner_car — код владельца: сервис в своей сессии сразу получает авто.
 * service_client — код сервиса: владелец (после входа или регистрации) получает авто в гараж.
 */
export default function QrInvitePage() {
  const { token = '' } = useParams()
  const r = useRepo()
  const nav = useNavigate()
  const [info, setInfo] = useState(null)
  const [error, setError] = useState('')
  const started = useRef(false)
  const back = { from: `/qr/${token}` }
  const isOwner = hasOwnerSession()
  const isDetailing = hasDetailingSession()

  useEffect(() => {
    let alive = true
    r.getQrInvite(token)
      .then((x) => { if (alive) setInfo(x) })
      .catch(() => { if (alive) setError('Код не найден. Попросите показать его ещё раз.') })
    return () => { alive = false }
  }, [r, token])

  useEffect(() => {
    if (!info || info.status !== 'active' || started.current) return
    const accept = info.kind === 'owner_car' && isDetailing
      ? () => r.acceptQrAsDetailing(token).then((x) => x.carId)
      : info.kind === 'service_client' && isOwner
        ? () => r.acceptQrAsOwner(token).then((x) => x.id)
        : null
    if (!accept) return
    started.current = true
    accept()
      .then((carId) => {
        invalidateRepo()
        nav(`/car/${carId}`, { replace: true })
      })
      .catch((e) => setError(e?.body?.message || 'Не получилось добавить авто. Попробуйте ещё раз.'))
  }, [info, isDetailing, isOwner, nav, r, token])

  let body
  if (error) {
    body = <p role="alert">{error}</p>
  } else if (!info) {
    body = <PageLoadSpinner />
  } else if (info.status !== 'active') {
    body = <p>{info.status === 'used' ? 'Этот код уже использован.' : 'Код устарел.'} Попросите показать новый.</p>
  } else if (info.kind === 'owner_car') {
    body = isDetailing ? <PageLoadSpinner /> : (
      <>
        <p>Это код владельца {carTitle(info.car)}. Отсканируйте его в кабинете сервиса — авто сразу появится у вас.</p>
        <Link className="btn" data-variant="primary" to="/auth/partner" state={back}>Войти как сервис</Link>
      </>
    )
  } else {
    body = isOwner ? <PageLoadSpinner /> : isDetailing ? (
      <p>Этот код для клиента: откройте его на телефоне владельца авто.</p>
    ) : (
      <>
        <p>
          {info.detailingName ? `${info.detailingName} приглашает` : 'Сервис приглашает'} вас в КарПас.
          Зарегистрируйтесь — {carTitle(info.car)} и история визитов сразу будут в вашем гараже.
        </p>
        <div className="row gap wrap">
          <Link className="btn" data-variant="primary" to="/auth/owner?register=1" state={back}>Зарегистрироваться</Link>
          <Link className="btn" data-variant="secondary" to="/auth/owner" state={back}>Войти</Link>
        </div>
      </>
    )
  }

  return (
    <div className="container">
      <Seo title="QR-код КарПас" description="Добавление автомобиля по QR-коду" noindex />
      <Card className="qrInvite">
        <h1 className="h1">{info?.car ? carTitle(info.car) : 'QR-код'}</h1>
        {body}
      </Card>
    </div>
  )
}
