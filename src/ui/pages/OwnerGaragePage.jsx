import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import { useRepo } from '../useRepo.js'
import { Card, PageLoadSpinner } from '../components.jsx'
import { SupportButton } from '../support/SupportHub.jsx'
import { hasOwnerSession } from '../auth.js'
import { useDetailing } from '../useDetailing.js'
import { OwnerGarageCarList } from '../OwnerGarageCarList.jsx'
import OwnerGarageAddCarHint from '../OwnerGarageAddCarHint.jsx'
import GarageWelcomeBanner from '../GarageWelcomeBanner.jsx'
import { displayRuPhone } from '../../lib/format.js'
import { resolvePublicMediaUrl } from '../../lib/mediaUrl.js'
import DefaultAvatar from '../DefaultAvatar.jsx'
import { dedupeCarsById, ownerGarageLimits } from '../../lib/garageLimits.js'
import { PREMIUM_GARAGE_MODAL_OPTIONS } from '../../lib/supportTicketPresets.js'
import { useVisibleAutoRefresh } from '../useVisibleAutoRefresh.js'

function GarageDashPinIcon() {
  return (
    <svg className="garageDash__glyph" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"
      />
    </svg>
  )
}

function GarageDashPhoneIcon() {
  return (
    <svg className="garageDash__glyph" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        fill="currentColor"
        d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"
      />
    </svg>
  )
}

export default function OwnerGaragePage() {
  const r = useRepo()
  const loc = useLocation()
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const showSetupBanner = sp.get('from') === 'setup'
  const { owner, mode, loading } = useDetailing()

  const [cars, setCars] = useState([])
  const [ownerClaims, setOwnerClaims] = useState([])
  const [enrichedRows, setEnrichedRows] = useState(null)
  const [refreshTick, setRefreshTick] = useState(0)

  const ownerEmail = String(owner?.email || '').trim()

  useVisibleAutoRefresh(() => setRefreshTick((t) => t + 1), {
    enabled: mode === 'owner' && Boolean(ownerEmail),
    intervalMs: 30_000,
  })

  useEffect(() => {
    if (loc.hash !== '#garage-vin-claim') return
    const t = window.setTimeout(() => {
      document.getElementById('garage-vin-claim')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 50)
    return () => window.clearTimeout(t)
  }, [loc.hash, loc.pathname])


  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!hasOwnerSession() || !ownerEmail) {
        setCars([])
        setOwnerClaims([])
        setEnrichedRows([])
        return
      }
      try {
        const [cl, claims] = await Promise.all([r.listCars(), r.listClaimsForOwner()])
        if (cancelled) return
        setCars(dedupeCarsById(Array.isArray(cl) ? cl : []))
        setOwnerClaims(Array.isArray(claims) ? claims : [])
      } catch {
        if (!cancelled) {
          setCars([])
          setOwnerClaims([])
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [ownerEmail, r, refreshTick])

  useEffect(() => {
    let cancelled = false
    if (!ownerEmail) {
      setEnrichedRows(null)
      return () => {
        cancelled = true
      }
    }
    if (!cars.length) {
      setEnrichedRows([])
      return () => {
        cancelled = true
      }
    }
    setEnrichedRows(null)
    ;(async () => {
      try {
        const enriched = await Promise.all(
          cars.map(async (car) => {
            try {
              const evtsRaw = await r.listEvents(car.id, { scope: 'owner' })
              const evts = Array.isArray(evtsRaw) ? evtsRaw : []
              return { car, evts }
            } catch {
              return { car, evts: [] }
            }
          }),
        )
        if (!cancelled) setEnrichedRows(enriched)
      } catch {
        if (!cancelled) setEnrichedRows([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [ownerEmail, cars, r, refreshTick])

  const pendingClaimsCount = useMemo(
    () => (Array.isArray(ownerClaims) ? ownerClaims : []).filter((x) => x?.status === 'pending').length,
    [ownerClaims],
  )

  if (mode === 'detailing') return <Navigate to="/detailing" replace />
  if (!hasOwnerSession()) return <Navigate to="/auth/owner" replace />
  if (mode === 'owner' && loading) {
    return (
      <div className="container muted pageLoadSpinner--centerBlock" style={{ padding: '24px 0' }}>
        <PageLoadSpinner />
      </div>
    )
  }
  if (!ownerEmail) return <Navigate to="/auth/owner" replace />

  const limits = ownerGarageLimits(cars, {
    isPremium: Boolean(owner?.isPremium),
    carLimit: owner?.garageCarLimit,
  })
  const createFromGarageHref = '/create?from=%2Fgarage'
  const ownerKey = ownerEmail.toLowerCase()
  const displayName = String(owner?.name || '').trim() || 'Владелец'
  const ownerEmailTrim = String(owner?.email || '').trim()
  const cityLine = String(owner?.garageCity || '').trim()
  const addCarPremiumBtnLabel = 'Лимит гаража: увеличить лимит авто (заявка в поддержку)'
  const { display: phoneDisplay } = displayRuPhone(owner?.phone)

  return (
    <div
      className={`container garagePage${cars.length ? '' : ' garagePage--emptyOnboarding'}`}
      data-carpas-garage-ui={__APP_VERSION__}
    >
      <GarageWelcomeBanner key={ownerKey} ownerKey={ownerKey} />
      {showSetupBanner ? (
        <Card className="card pad detPublicSetupBanner">
          <div className="row spread gap wrap" style={{ alignItems: 'center' }}>
            <div style={{ minWidth: 0 }}>
              <div className="cardTitle" style={{ margin: 0 }}>
                Настройки гаража сохранены
              </div>
              <p className="muted small" style={{ margin: '8px 0 0', maxWidth: '58ch', lineHeight: 1.5 }}>
                Профиль гаража обновлён. Гараж остаётся личным кабинетом владельца; публично можно открыть только отдельную
                историю авто по ссылке, которую вы создаёте вручную.
              </p>
            </div>
            <div className="row gap wrap detPublicSetupBanner__actions">
              {limits.canAddManual ? (
                <Link className="btn" data-variant="primary" to={createFromGarageHref}>
                  Добавить автомобиль
                </Link>
              ) : (
                <SupportButton className="btn" data-variant="primary" openOptions={PREMIUM_GARAGE_MODAL_OPTIONS}>
                  Добавить автомобиль
                </SupportButton>
              )}
              <Link className="btn" data-variant="outline" to="/garage/settings">
                Изменить кабинет
              </Link>
              <button
                type="button"
                className="btn"
                data-variant="ghost"
                onClick={() => nav('/garage', { replace: true })}
              >
                Скрыть
              </button>
            </div>
          </div>
        </Card>
      ) : null}
      {cars.length > 0 ? (
        <>
          <Card className="pad garageDash__hero row wrap">
            <div className="garageDash__owner row gap wrap align-start">
              <Link
                className="garageDash__avatarLink"
                to="/garage/settings"
                aria-label="Настройки гаража: аватар и контакты"
                title="Настройки гаража"
              >
                <div className="garageDash__avatar">
                  {owner?.garageAvatar ? (
                    <img alt="" src={resolvePublicMediaUrl(owner.garageAvatar)} />
                  ) : (
                    <DefaultAvatar email={ownerEmailTrim} fallback={displayName} alt="" />
                  )}
                </div>
              </Link>
              <div className="garageDash__ownerText">
                <div
                  className="row gap wrap align-center">
                  <p className="garageDash__name">
                    {displayName}
                  </p>
                </div>
                <div className="garageDash__line garageDash__line--muted">
                  <GarageDashPinIcon />
                  <span>{cityLine || 'Город не указан'}</span>
                </div>
                {phoneDisplay ? (
                  <div className="garageDash__line">
                    <GarageDashPhoneIcon />
                    <span className="garageDash__phoneValue">{phoneDisplay}</span>
                  </div>
                ) : (
                  <p className="muted small garageDash__line" style={{ marginTop: 4 }}>
                    <Link className="link garageDash__phoneSettingsLink" to="/garage/settings">
                      Укажите номер телефона
                    </Link>
                  </p>
                )}
              </div>
            </div>
            <div className="garageDash__heroActions row gap wrap align-center">
              {limits.canAddManual ? (
                <Link className="btn" data-variant="primary" to={createFromGarageHref}>
                  + Добавить авто
                </Link>
              ) : (
                <SupportButton
                  type="button"
                  className="btn"
                  data-variant="primary"
                  title={addCarPremiumBtnLabel}
                  aria-label={addCarPremiumBtnLabel}
                  openOptions={PREMIUM_GARAGE_MODAL_OPTIONS}
                >
                  + Добавить авто
                </SupportButton>
              )}
            </div>
          </Card>

          <Card
            className="card pad garageDash"
            style={{ marginBottom: 16 }}
          >
            <div className="garageDashMobile">
              <div className="garageDashMobile__top">
                <div className="garageDashMobile__titleRow">
                  <h1 className="garageDashMobile__title">Гараж</h1>
                </div>
                <div className="garageDashMobile__actions">
                  {limits.canAddManual ? (
                    <Link className="btn garageDashMobile__addBtn" data-variant="primary" to={createFromGarageHref}>
                      + Добавить авто
                    </Link>
                  ) : (
                    <SupportButton
                      type="button"
                      className="btn garageDashMobile__addBtn"
                      data-variant="primary"
                      title={addCarPremiumBtnLabel}
                      aria-label={addCarPremiumBtnLabel}
                      openOptions={PREMIUM_GARAGE_MODAL_OPTIONS}
                    >
                      + Добавить авто
                    </SupportButton>
                  )}
                </div>
              </div>
            </div>

            <h1 className="garageDash__garageTitle h2">Гараж</h1>
            <OwnerGarageCarList
              ownerEmail={ownerEmail}
              fromPath="/garage"
              cars={cars}
              enrichedRows={enrichedRows}
              layout="grid"
            />
          </Card>
        </>
      ) : null}

      {!cars.length ? (
        <div className="garagePage__onboarding">
          <>
            <OwnerGarageAddCarHint
              canAddManual={limits.canAddManual}
              fromPath="/garage"
              pendingClaimsCount={pendingClaimsCount}
              sectionId="garage-vin-claim"
            />
            <div className="garagePage__emptyCta">
              <p className="garagePage__emptyCtaText">
                Добавьте свой автомобиль в гараж, чтобы начать историю вашего автомобиля
              </p>
            </div>
          </>
        </div>
      ) : null}
    </div>
  )
}
