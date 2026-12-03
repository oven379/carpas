import { CarDocumentCards } from '../CarDocumentCards.jsx'
import { CarHistoryTable } from '../CarHistoryTable.jsx'
import { CarMaintenance } from '../CarMaintenance.jsx'
import { OwnerShareButton } from '../OwnerShareButton.jsx'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { CarFront, Copy, Gauge } from 'lucide-react'
import { SectionTabs } from '../SectionTabs.jsx'
import { useRepo } from '../useRepo.js'
import { BackNav, Card, DropdownCaretIcon, PageLoadSpinner, Pill } from '../components.jsx'
import { displayRuPhone, fmtKm, fmtPlateFull } from '../../lib/format.js'
import { useDetailing } from '../useDetailing.js'
import { normalizeCarEventServices } from '../../lib/serviceCatalogs.js'
import { buildCarSubRoutePath, ownerGarageListCrumbLabel, resolveCarListReturnPath } from '../carNav.js'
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

export default function CarPage() {
  const { id } = useParams()
  const [sp] = useSearchParams()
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
  const [dataReady, setDataReady] = useState(false)
  const [refreshTick, setRefreshTick] = useState(0)
  const prevCarIdRef = useRef(null)

  useVisibleAutoRefresh(() => setRefreshTick((t) => t + 1), {
    enabled: Boolean(id) && (mode === 'owner' || mode === 'detailing'),
    intervalMs: 30_000,
  })

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!id) return
      const idChanged = prevCarIdRef.current !== id
      prevCarIdRef.current = id
      if (idChanged) setDataReady(false)
      try {
        const claimsP = mode === 'detailing' && detailingId ? r.listClaimsForDetailing() : Promise.resolve([])
        const [[cr, d, ev], claimsRaw] = await Promise.all([
          Promise.all([
            r.getCar(id),
            r.listDocs(id),
            r.listEvents(id, mode === 'owner' ? { scope: 'owner' } : {}),
          ]),
          claimsP,
        ])
        if (cancelled) return
        setCar(cr)
        const dRaw = Array.isArray(d) ? d : []
        setDocs(dRaw.filter((x) => !x.eventId))
        setAllEvents(Array.isArray(ev) ? ev.map(normalizeCarEventServices) : [])
        setInboxClaims(mode === 'detailing' && detailingId && Array.isArray(claimsRaw) ? claimsRaw : [])
      } catch {
        if (!cancelled) {
          setCar(null)
          setDocs([])
          setAllEvents([])
          setInboxClaims([])
        }
      } finally {
        if (!cancelled) setDataReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [id, r, refreshTick, mode, ownerEmailResolved, detailingId])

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

  if (((mode === 'owner' || mode === 'detailing') && loading) || !dataReady) {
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
  ]
  const selectedTab = tabs.some((tab) => tab.key === activeTab) ? activeTab : 'history'
  const historyEvents = [...finalizedEvents]
    .filter((event) => event.id != null)
    .sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0))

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
          <div className="row gap wrap carPage__titleRow" style={{ alignItems: 'center' }}>
            <BackNav to={listReturn} title={backTitle} />
            <div className="carPage__titleNameRow">
              <h1 className="h1" style={{ margin: 0 }}>
                {car.make} {car.model}
              </h1>
              {mode === 'owner' || mode === 'detailing' ? (
                <Link
                  className="btn carPage__titleVisitBtn"
                  data-variant="primary"
                  to={newVisitPath}
                >
                  {mode === 'owner' ? 'Запись в бортжурнал' : 'Новый визит'}
                </Link>
              ) : null}
              {mode === 'owner' ? <OwnerShareButton carId={id} /> : null}
            </div>
          </div>
        </div>
      </div>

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
      </div>

      <CarMaintenance key={id} carId={id} mileageKm={displayMileageKm} onSaved={() => setRefreshTick((tick) => tick + 1)} />

      {mode === 'detailing' && car ? (
        <Card className="card pad carPage__detailingClientCard" style={{ marginBottom: 16 }}>
          <div className="carPage__detailingClientCardHead">
            <div className="cardTitle carPage__detailingClientCardTitle">Клиент и доступ</div>
            {detailingAccess?.label === 'Заявка владельца' ? (
              <Pill tone={detailingAccess.tone}>{detailingAccess.label}</Pill>
            ) : null}
          </div>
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
              </div>
            </div>
          )}
        </Card>
      ) : null}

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
                      <div className="row spread gap carPage__sectionRow carPage__sectionRow--center carPage__historyRow">
                        <h2 className="h2 carPage__sectionTitle carPage__sectionTitle--solo">История авто</h2>
                      </div>
                      <CarHistoryTable key={id} events={historyEvents} carId={id} fromParam={fromParam} />
                    </Card>
                  </>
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
