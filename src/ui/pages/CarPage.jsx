import { DetailingClientNote } from '../DetailingClientNote.jsx'
import { CarDocumentCards } from '../CarDocumentCards.jsx'
import CarWishlist from '../CarWishlist.jsx'
import { CarHistoryTable } from '../CarHistoryTable.jsx'
import { CarMaintenance } from '../CarMaintenance.jsx'
import { OwnerShareButton } from '../OwnerShareButton.jsx'
import { OwnerCarQrButton } from '../OwnerCarQrButton.jsx'
import { ServiceClientQr } from '../ServiceClientQr.jsx'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { CarFront, ChevronLeft, ChevronRight, Copy, Gauge, Trash2 } from 'lucide-react'
import { SectionTabs } from '../SectionTabs.jsx'
import { useRepo } from '../useRepo.js'
import { BackNav, Card, DropdownCaretIcon, IconButton, PageLoadSpinner, Pill } from '../components.jsx'
import { displayRuPhone, fmtKm, fmtPlateFull } from '../../lib/format.js'
import { useDetailing } from '../useDetailing.js'
import { normalizeCarEventServices } from '../../lib/serviceCatalogs.js'
import { buildCarFromQuery, buildCarSubRoutePath, ownerGarageListCrumbLabel, resolveCarListReturnPath } from '../carNav.js'
import {
  detailingCarAccessBadge,
  detailingCarHasLinkedOwner,
} from '../serviceLinkUi.js'
import { PhotoLightbox } from '../PhotoLightbox.jsx'
import { docsToPhotoItems } from '../../lib/photoGallery.js'
import { resolvePublicMediaUrl, resolvedBackgroundImageUrl } from '../../lib/mediaUrl.js'
import DefaultAvatar from '../DefaultAvatar.jsx'
import { carDocHasImageThumbnail } from '../../lib/carDocDisplay.js'
import { resolveEffectiveMileageKm } from '../../lib/carMileage.js'
import { useVisibleAutoRefresh } from '../useVisibleAutoRefresh.js'
import { showToast } from '../toast.jsx'
import { AppDialog } from '../AppDialog.jsx'
import { formatHttpErrorMessage } from '../../api/http.js'

function DeleteClientButton({ clientId, returnTo }) {
  const dialog = useRef(null)
  const repo = useRepo()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function deleteClient() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await repo.deleteDetailingClient(clientId)
      navigate(returnTo, { replace: true })
      showToast('Клиент удалён', 'success')
    } catch (e) {
      setError(formatHttpErrorMessage(e))
      setBusy(false)
    }
  }

  return (
    <>
      <IconButton label="Удалить клиента" variant="danger" onClick={() => dialog.current.showModal()}>
        <Trash2 size={18} aria-hidden="true" />
      </IconButton>
      <AppDialog
        ref={dialog}
        title="Вы действительно хотите удалить этого клиента?"
        dismissDisabled={busy}
        onClose={() => setError('')}
      >
        <p className="muted">Восстановить карточку клиента будет невозможно. Авто, по которым у вас не было визитов, тоже пропадут из списка. Аккаунт владельца и история визитов сохранятся.</p>
        {error ? <p role="alert">{error}</p> : null}
        <div className="row gap wrap">
          <button type="button" className="btn" data-variant="danger" disabled={busy} onClick={deleteClient}>
            {busy ? 'Удаление…' : 'Удалить'}
          </button>
          <button type="button" className="btn" data-variant="secondary" disabled={busy} onClick={() => dialog.current.close()}>
            Отменить
          </button>
        </div>
      </AppDialog>
    </>
  )
}

export default function CarPage({ vehicleSwitch }) {
  const { id: targetId } = useParams()
  const [sp] = useSearchParams()
  const navigate = useNavigate()
  const { state: navigationState } = useLocation()
  const vehicleSwitcherRef = useRef(null)
  const r = useRepo()
  const [activeTab, setActiveTab] = useState('history')
  const tabsId = useId()
  const [photoLb, setPhotoLb] = useState(null)
  const { detailingId, detailing, owner, mode, loading } = useDetailing()
  const ownerEmailResolved = String(owner?.email || '').trim()
  const [car, setCar] = useState(null)
  const [docs, setDocs] = useState([])
  const [allEvents, setAllEvents] = useState([])
  const [inboxClaims, setInboxClaims] = useState([])
  const [readyCarId, setReadyCarId] = useState(null)
  const [crm, setCrm] = useState(null)
  const [refreshTick, setRefreshTick] = useState(0)

  const vehicleDirection = vehicleSwitch ? navigationState?.vehicleDirection : null
  const isVehicleSwitchPending =
    mode === 'detailing' && readyCarId !== targetId && Boolean(readyCarId) &&
    navigationState?.vehicleFromId === readyCarId && [-1, 1].includes(vehicleDirection)
  const id = isVehicleSwitchPending ? readyCarId : targetId

  useVisibleAutoRefresh(() => setRefreshTick((t) => t + 1), {
    enabled: Boolean(id) && (mode === 'owner' || mode === 'detailing'),
    intervalMs: 30_000,
  })

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!targetId) return
      try {
        const claimsP = mode === 'detailing' && detailingId ? r.listClaimsForDetailing() : Promise.resolve([])
        const [[nextCar, nextDocs, nextEvents], claimsRaw] = await Promise.all([
          Promise.all([
            r.getCar(targetId),
            r.listDocs(targetId),
            r.listEvents(targetId, mode === 'owner' ? { scope: 'owner' } : {}),
          ]),
          claimsP,
        ])
        if (cancelled) return

        const applyVehicle = () => {
          if (cancelled) return
          setCar(nextCar)
          setDocs(Array.isArray(nextDocs) ? nextDocs.filter(doc => !doc.eventId) : [])
          setAllEvents(Array.isArray(nextEvents) ? nextEvents.map(normalizeCarEventServices) : [])
          setInboxClaims(Array.isArray(claimsRaw) ? claimsRaw : [])
          setReadyCarId(targetId)
          if (isVehicleSwitchPending) setPhotoLb(null)
        }
        if (
          isVehicleSwitchPending && nextCar && document.startViewTransition &&
          CSS.supports('selector(:active-view-transition-type(car-next))') &&
          !window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ) {
          document.startViewTransition({
            update: () => flushSync(applyVehicle),
            types: [vehicleDirection === 1 ? 'car-next' : 'car-previous'],
          })
        } else {
          applyVehicle()
        }
      } catch {
        if (!cancelled) {
          setCar(null)
          setDocs([])
          setAllEvents([])
          setInboxClaims([])
          setReadyCarId(targetId)
        }
      }
    })()
    return () => {
      cancelled = true
    }
    // Read the transition only when loading a route or refreshing its data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetId, r, refreshTick, mode, ownerEmailResolved, detailingId])

  useEffect(() => {
    if (mode !== 'detailing' || !detailingId) return
    let cancelled = false
    r.detailingCrmClients().then(result => {
      if (!cancelled) setCrm({ detailingId, rows: Array.isArray(result?.items) ? result.items : [] })
    }).catch(() => {
      // Переключатель необязателен: карточка остаётся доступна при сбое списка CRM.
    })
    return () => { cancelled = true }
  }, [mode, detailingId, r, refreshTick])

  const crmRows = mode === 'detailing' && crm?.detailingId === detailingId ? crm.rows : null
  const crmRow = crmRows?.find(row => row.cars?.some(car => car.accessible && String(car.id) === id))
  const clientEmail = String(crmRow?.client?.email ?? car?.clientEmail ?? '').trim()
  const clientEmailRow = clientEmail ? (
    <div className="carPage__detailingOwnerProfileRow">
      <span className="carPage__detailingOwnerProfileKey">Электронная почта:</span>{' '}
      <a className="carPage__detailingOwnerProfilePhone" href={`mailto:${clientEmail}`}>{clientEmail}</a>
    </div>
  ) : null
  const clientCars = useMemo(() => crmRow?.cars.filter(car => car.accessible) ?? [], [crmRow])
  const carIndex = clientCars.findIndex(row => String(row.id) === id)

  function updateClientNote(note) {
    setCrm(current => current?.detailingId === detailingId && current
      ? {
          ...current,
          rows: current.rows.map(row => row.id === crmRow?.id
            ? { ...row, client: { ...row.client, ...note } }
            : row),
        }
      : current)
    setRefreshTick(tick => tick + 1)
  }

  const hasCarSwitcher = carIndex >= 0 && clientCars.length > 1

  useLayoutEffect(() => {
    if (readyCarId !== targetId || !vehicleDirection) return
    if (Number.isFinite(navigationState?.vehicleScrollY)) {
      window.scrollTo({ top: navigationState.vehicleScrollY, behavior: 'instant' })
    }
    if (navigationState?.vehicleFocus) {
      vehicleSwitcherRef.current?.querySelector(`[data-direction="${vehicleDirection}"]`)?.focus({ preventScroll: true })
    }
  }, [targetId, readyCarId, vehicleDirection, navigationState])

  const docGalleryItems = useMemo(
    () => docsToPhotoItems(docs.filter((d) => carDocHasImageThumbnail(d))),
    [docs],
  )

  const detailingAccess = useMemo(() => {
    if (mode !== 'detailing' || !car) return null
    return detailingCarAccessBadge(car, detailingId, inboxClaims)
  }, [mode, car, detailingId, inboxClaims])

  const finalizedEvents = useMemo(() => allEvents.filter((e) => !e?.isDraft), [allEvents])
  const displayMileageKm = useMemo(() => {
    if (!car) return 0
    return resolveEffectiveMileageKm(car, allEvents)
  }, [car, allEvents])

  if (((mode === 'owner' || mode === 'detailing') && loading) || readyCarId !== id) {
    return (
      <div className="container carLight__loading muted pageLoadSpinner--centerBlock">
        <PageLoadSpinner />
      </div>
    )
  }
  if (!car) {
    return <Navigate to={mode === 'detailing' ? '/detailing' : '/cars'} replace />
  }

  const vin = String(car.vin ?? '').trim()

  async function copyVin() {
    try {
      await navigator.clipboard.writeText(vin)
      showToast('VIN скопирован', 'success')
    } catch {
      window.prompt('Скопируйте VIN', vin)
    }
  }

  const fromParam = sp.get('from') || ''

  function switchVehicle(direction, event) {
    if (isVehicleSwitchPending) return
    const next = clientCars[(carIndex + direction + clientCars.length) % clientCars.length]
    navigate(`/car/${encodeURIComponent(String(next.id))}${buildCarFromQuery(fromParam)}`, {
      state: {
        vehicleFromId: id,
        vehicleDirection: direction,
        vehicleScrollY: window.scrollY,
        vehicleFocus: event.detail === 0,
      },
    })
  }

  const listReturn = resolveCarListReturnPath(mode, fromParam)
  const backTitle =
    mode === 'detailing'
      ? 'К кабинету'
      : listReturn === '/garage' || listReturn.startsWith('/garage?')
        ? 'В гараж'
        : 'К автомобилям'

  const newVisitPath = buildCarSubRoutePath(id, 'history', fromParam, { new: '1' })
  const tabs = [
    { key: 'history', label: 'История' },
    { key: 'docs', label: 'Документы' },
    ...(mode === 'owner' ? [{ key: 'wishlist', label: 'Вишлист' }] : []),
  ]
  const selectedTab = tabs.some((tab) => tab.key === activeTab) ? activeTab : 'history'
  const historyEvents = finalizedEvents.filter((event) => event.id != null)

  const detailingOwnerGarageCityLine = String(car.ownerGarageCity || '').trim() || 'Нет данных'
  const detailingOwnerAccountPhoneRaw = String(car.ownerAccountPhone || '').trim()
  const detailingOwnerAccountPhoneUi = displayRuPhone(detailingOwnerAccountPhoneRaw)
  const detailingClientCardName =
    String(car.clientName || '').trim() || String(car.clientPhone || '').trim() || ''
  const detailingClientPhoneRaw = String(car.clientPhone || '').trim()
  const detailingClientPhoneUi = displayRuPhone(detailingClientPhoneRaw)

  return (
    <div className="container carLight">
      <div className="row spread gap carPage__head">
        <div>
          <div className="breadcrumbs">
            <Link to={listReturn}>
              {mode === 'detailing' ? detailing?.name || 'Кабинет' : ownerGarageListCrumbLabel(listReturn)}
            </Link>
            <span> / </span>
            <span>Карточка авто</span>
          </div>
          <div className="row gap wrap carPage__titleRow">
            <BackNav to={listReturn} title={backTitle} />
            <div className="carPage__titleNameRow">
              <h1 className="h1" style={{ margin: 0 }}>
                {mode === 'detailing' ? 'Профиль клиента' : `${car.make} ${car.model}`}
              </h1>
              {mode === 'owner' ? (
                <Link
                  className="btn carPage__titleVisitBtn"
                  data-variant="primary"
                  to={newVisitPath}
                >
                  Запись в бортжурнал
                </Link>
              ) : null}
              {mode === 'owner' ? <OwnerCarQrButton carId={id} /> : null}
              {mode === 'owner' ? <OwnerShareButton carId={id} /> : null}
            </div>
          </div>
        </div>
      </div>

      {mode === 'detailing' && car ? (
        <Card className="card pad carPage__detailingClientCard" style={{ marginBottom: 16 }}>
          {crmRow?.clientId ? (
            <div className="row gap carPage__clientActions">
              <DeleteClientButton key={crmRow.clientId} clientId={crmRow.clientId} returnTo={listReturn.startsWith('/detailing/clients') ? listReturn : '/detailing/clients'} />
            </div>
          ) : null}
          {detailingAccess?.label === 'Заявка владельца' ? (
            <div className="carPage__detailingClientCardHead">
              <Pill tone={detailingAccess.tone}>{detailingAccess.label}</Pill>
            </div>
          ) : null}
          {detailingCarHasLinkedOwner(car) ? (
            <div className="carPage__detailingOwnerProfile">
              <div
                className="carPage__detailingOwnerProfileAvatar"
                aria-hidden={car.ownerGarageAvatar ? undefined : true}
              >
                {car.ownerGarageAvatar ? (
                  <img alt="" src={resolvePublicMediaUrl(String(car.ownerGarageAvatar))} />
                ) : (
                  <DefaultAvatar
                    email={String(car.ownerEmail || '').trim()}
                    fallback={String(car.ownerName || '').trim()}
                    alt=""
                  />
                )}
              </div>
              <div className="carPage__detailingOwnerProfileBody">
                <div className="carPage__detailingOwnerProfileName">
                  {String(car.ownerName || '').trim() || 'Владелец'}
                </div>
                <div className="carPage__detailingOwnerProfileRow">
                  <span className="carPage__detailingOwnerProfileKey">Город:</span>{' '}
                  <span className="carPage__detailingOwnerProfileVal">{detailingOwnerGarageCityLine}</span>
                </div>
                <div className="carPage__detailingOwnerProfileRow">
                  <span className="carPage__detailingOwnerProfileKey">Телефон:</span>{' '}
                  {detailingOwnerAccountPhoneUi.telHref ? (
                    <a className="carPage__detailingOwnerProfilePhone" href={detailingOwnerAccountPhoneUi.telHref}>
                      {detailingOwnerAccountPhoneUi.display}
                    </a>
                  ) : detailingOwnerAccountPhoneRaw ? (
                    <span className="carPage__detailingOwnerProfileVal">
                      {detailingOwnerAccountPhoneUi.display || detailingOwnerAccountPhoneRaw}
                    </span>
                  ) : (
                    <span className="carPage__detailingOwnerProfileVal muted">Нет данных</span>
                  )}
                </div>
                {clientEmailRow}
              </div>
            </div>
          ) : detailingAccess?.label === 'Заявка владельца' ? (
            <>
              <p className="muted small carPage__detailingClientHint">
                Владелец запросил привязку аккаунта к этой машине. Примите заявку (кнопка «Добавить авто») или отмените её в
                разделе «Заявки».
              </p>
              <div className="row gap wrap carPage__detailingClientActions">
                <Link className="btn" data-variant="primary" to="/requests">
                  Перейти к заявкам
                </Link>
              </div>
            </>
          ) : (
            <div className="carPage__detailingOwnerProfile">
              <div className="carPage__detailingOwnerProfileAvatar" aria-hidden="true">
                <DefaultAvatar
                  email={String(car.clientEmail || '').trim()}
                  fallback={detailingClientCardName}
                  alt=""
                />
              </div>
              <div className="carPage__detailingOwnerProfileBody">
                <div className="carPage__detailingOwnerProfileName">
                  {detailingClientCardName || 'Нет данных'}
                </div>
                <div className="carPage__detailingOwnerProfileRow">
                  <span className="carPage__detailingOwnerProfileKey">Телефон:</span>{' '}
                  {detailingClientPhoneUi.telHref ? (
                    <a className="carPage__detailingOwnerProfilePhone" href={detailingClientPhoneUi.telHref}>
                      {detailingClientPhoneUi.display}
                    </a>
                  ) : detailingClientPhoneRaw ? (
                    <span className="carPage__detailingOwnerProfileVal">
                      {detailingClientPhoneUi.display || detailingClientPhoneRaw}
                    </span>
                  ) : (
                    <span className="carPage__detailingOwnerProfileVal muted">Нет данных</span>
                  )}
                </div>
                {clientEmailRow}
              </div>
            </div>
          )}
          {crmRow?.client ? (
            <DetailingClientNote key={crmRow.id} carId={id} clientId={crmRow.clientId} client={crmRow.client} onSaved={updateClientNote} />
          ) : null}
          {crmRow?.cars?.some((c) => String(c.id) === String(id) && c.accessible && c.hasOwner === false) ? (
            <ServiceClientQr carId={id} />
          ) : null}
        </Card>
      ) : null}

      {mode === 'detailing' ? (
        <div className="row gap wrap carLight__vehicleHead">
          <h2 className="h2">{car.make} {car.model}</h2>
          <Link className="btn" data-variant="primary" to={newVisitPath}>
            Новый визит
          </Link>
        </div>
      ) : null}

      <div className="carLight__overview">
        <div className="carLight__photoCard">
        <div
          className={`carHero carLight__cover${car.hero ? '' : ' carLight__cover--empty'}`}
          style={car.hero ? { backgroundImage: resolvedBackgroundImageUrl(car.hero) } : undefined}
        >
          {!car.hero ? <CarFront className="carLight__placeholderIcon" size={56} strokeWidth={1.25} aria-hidden="true" /> : null}
        </div>
        </div>
        <div className="carLight__infoCard">
        <dl className="carLight__specs">
          <div className="carLight__spec carLight__spec--mileage">
            <dt><Gauge size={17} aria-hidden="true" /> Пробег</dt>
            <dd>{fmtKm(displayMileageKm)}</dd>
          </div>
          <div className="carLight__spec">
            <dt>Год</dt>
            <dd>{car.year != null && car.year !== '' ? car.year : '—'}</dd>
          </div>
          <div className="carLight__spec">
            <dt>Цвет</dt>
            <dd>{car.color || '—'}</dd>
          </div>
          <div className="carLight__spec carLight__spec--vin">
            <dt>VIN</dt>
            <dd>
              <span>{vin || '—'}</span>
              {vin ? (
                <button
                  type="button"
                  className="carLight__copyVin"
                  onClick={copyVin}
                  aria-label="Скопировать VIN"
                  title="Скопировать VIN"
                >
                  <Copy size={14} aria-hidden="true" />
                </button>
              ) : null}
            </dd>
          </div>
          <div className="carLight__spec carLight__spec--plate">
            <dt>Госномер</dt>
            <dd>{fmtPlateFull(car.plate, car.plateRegion) || '—'}</dd>
          </div>
        </dl>
        {mode === 'owner' || mode === 'detailing' ? (
          <div className="carLight__infoActions">
            <Link
              className="btn carPage__editBtn"
              data-variant="ghost"
              to={buildCarSubRoutePath(id, 'edit', fromParam)}
            >
              Редактировать
            </Link>
          </div>
        ) : null}
        </div>
        {hasCarSwitcher ? (
          <div className="carLight__vehicleSwitcher" role="group" aria-label="Автомобили клиента" ref={vehicleSwitcherRef}>
            <button type="button" className="btn" aria-disabled={isVehicleSwitchPending} data-direction={-1} aria-label="Предыдущий автомобиль" onClick={event => switchVehicle(-1, event)}>
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
            <button type="button" className="btn" aria-disabled={isVehicleSwitchPending} data-direction={1} aria-label="Следующий автомобиль" onClick={event => switchVehicle(1, event)}>
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>

      <CarMaintenance key={id} carId={id} mileageKm={displayMileageKm} onSaved={() => setRefreshTick((tick) => tick + 1)} />

      <div className="carLight__sections">
        <SectionTabs
          tabsId={tabsId}
          label="Разделы карточки автомобиля"
          tabs={tabs}
          selectedTab={selectedTab}
          onSelect={setActiveTab}
        />
        {tabs.map(({ key }) => (
          <section
            key={key}
            id={`${tabsId}-panel-${key}`}
            role="tabpanel"
            aria-labelledby={`${tabsId}-tab-${key}`}
            tabIndex={0}
            hidden={selectedTab !== key}
          >
            {selectedTab !== key ? null : (
              <div className="col gap">
                {key === 'history' ? (
                  <>
                    <Card className="card pad">
                      <CarHistoryTable key={id} events={historyEvents} car={car} fromParam={fromParam} />
                    </Card>
                  </>
                ) : key === 'wishlist' ? (
                  <CarWishlist key={id} carId={id} />
                ) : (
                  <>
                      <Card className="card pad">
                        <div className="row spread gap carPage__sectionRow carPage__sectionRow--center">
                          <h2 className="h2 carPage__sectionTitle carPage__sectionTitle--solo">Документы:</h2>
                          {mode === 'owner' && docs.length > 0 ? <Link
                            className="btn carDocuments__add"
                            data-variant="ghost"
                            to={buildCarSubRoutePath(id, 'docs', fromParam)}
                          >
                            Добавить документ
                          </Link> : null}
                        </div>
                        <CarDocumentCards docs={docs} addDocumentUrl={mode === 'owner' ? buildCarSubRoutePath(id, 'docs', fromParam) : undefined} onOpenImage={(doc) => {
                          const index = docGalleryItems.findIndex((item) => item.id === doc.id)
                          if (index >= 0) setPhotoLb({ items: docGalleryItems, startIndex: index })
                        }} />
                      </Card>
                  </>
                )}
              </div>
            )}
          </section>
        ))}
      </div>
      <PhotoLightbox
        open={Boolean(photoLb)}
        items={photoLb?.items ?? []}
        startIndex={photoLb?.startIndex ?? 0}
        onClose={() => setPhotoLb(null)}
      />
    </div>
  )
}
