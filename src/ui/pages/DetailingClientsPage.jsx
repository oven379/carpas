import { Info, Search } from 'lucide-react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { AppDialog } from '../AppDialog.jsx'
import { ServiceClientQr } from '../ServiceClientQr.jsx'
import { DetailingClientNote } from '../DetailingClientNote.jsx'
import { SectionTabs } from '../SectionTabs.jsx'
import { useRepo } from '../useRepo.js'
import { Card, Input, PageLoadSpinner } from '../components.jsx'
import { useDetailing } from '../useDetailing.js'
import {
  comparablePhoneDigitsRu,
  displayRuPhone,
  fmtDate,
  fmtKm,
  fmtPlateFull,
  normVin,
} from '../../lib/format.js'
import { formatHttpErrorMessage } from '../../api/http.js'
import { resolvePublicMediaUrl } from '../../lib/mediaUrl.js'
import DefaultAvatar from '../DefaultAvatar.jsx'
import { buildCarFromQuery, buildCarSubRoutePath } from '../carNav.js'
import { dedupeOfferedStrings } from '../../lib/serviceCatalogs.js'
import { staleVisitDays } from '../../lib/businessTypes.js'

const CLIENT_FILTERS = new Set(['all', 'today', 'stale', 'nocar'])
const PAGE_SIZE = 15
/** «Визиты в ноябре»: бэкенд считает визиты с начала текущего месяца. */
const MONTH_IN_PREPOSITIONAL = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре']

const LEGACY_SERVICE_LABELS = new Map([
  ['ceramic', 'Керамика'],
  ['wash', 'Мойка'],
  ['polish', 'Полировка'],
  ['oil', 'Замена масла'],
  ['filters', 'Замена фильтров'],
])

function carTitle(row) {
  const c = row?.car || {}
  const name = [c.make, c.model].filter(Boolean).join(' ').trim()
  if (row?.isFormerCar) return name ? `Раньше: ${name}` : 'Без авто'
  return name || 'Автомобиль'
}

function vehicleName(c) {
  return [c?.make, c?.model].filter(Boolean).join(' ').trim() || 'Автомобиль'
}

/** Колонка «Автомобиль» в списке: «BMW X5 и ещё 1». */
function carsSummary(row) {
  const more = (row?.cars?.length || 0) - 1
  return more > 0 ? `${carTitle(row)} и ещё ${more}` : carTitle(row)
}

function clientName(row) {
  return String(row?.client?.name || row?.client?.email || row?.client?.phone || 'Клиент').trim()
}

/** Главная кнопка профиля: что сервис может сделать с этим клиентом сейчас. */
function clientAction(row, from) {
  const q = new URLSearchParams({ from })
  if (row.isFormerCar) {
    const { name, phone, email } = row.client || {}
    if (name) q.set('clientName', name)
    if (phone) q.set('clientPhone', phone)
    if (email) q.set('clientEmail', email)
    return { label: 'Добавить авто', to: `/create?${q}` }
  }
  if (!row.carAccessible) {
    if (row.car?.vin) q.set('vin', row.car.vin)
    return { label: 'Запросить доступ к авто', to: `/create?${q}` }
  }
  return { label: 'Новый визит', to: buildCarSubRoutePath(row.car.id, 'history', from, { new: '1' }) }
}

function rowCars(row) {
  return [row?.car, ...(row?.cars || []), ...(row?.formerCars || [])].filter(Boolean)
}

function rowSearchText(row) {
  const cl = row?.client || {}
  return [
    cl.name,
    cl.phone,
    cl.email,
    ...rowCars(row).flatMap((c) => [c.make, c.model, c.vin, c.plate, c.plateRegion, fmtPlateFull(c.plate, c.plateRegion)]),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

function matchesQuery(row, query) {
  const q = String(query || '').trim().toLowerCase()
  if (!q) return true
  const text = rowSearchText(row)
  if (text.includes(q)) return true
  const phone = comparablePhoneDigitsRu(q)
  if (phone.length >= 3) {
    const cl = row?.client || {}
    const c = row?.car || {}
    const hay = [cl.phone, c.clientPhone, c.ownerPhone, c.ownerAccountPhone].map(comparablePhoneDigitsRu)
    if (hay.some((x) => x.includes(phone))) return true
  }
  const vin = normVin(q)
  if (vin && rowCars(row).some((c) => normVin(c.vin).includes(vin))) return true
  return false
}

function lastVisitTime(row) {
  const t = Date.parse(row?.lastVisit?.at || '')
  return Number.isFinite(t) ? t : 0
}

function rowUpdatedTime(row) {
  const t = Date.parse(row?.updatedAt || '')
  return Number.isFinite(t) ? t : 0
}

function startOfLocalDay(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

function isLastVisitToday(row) {
  const t = lastVisitTime(row)
  if (!t) return false
  const dayStart = startOfLocalDay()
  return t >= dayStart && t < dayStart + 24 * 60 * 60 * 1000
}

function isLastVisitStale(row, staleDays) {
  const t = lastVisitTime(row)
  if (!t) return false
  return t < startOfLocalDay() - staleDays * 24 * 60 * 60 * 1000
}

function sortByLastVisitDesc(a, b) {
  return lastVisitTime(b) - lastVisitTime(a) || rowUpdatedTime(b) - rowUpdatedTime(a)
}

function matchesFilter(row, filter, staleDays) {
  if (filter === 'today') return isLastVisitToday(row)
  if (filter === 'stale') return isLastVisitStale(row, staleDays)
  if (filter === 'nocar') return Boolean(row?.isFormerCar)
  return true
}

function ClientAvatar({ row }) {
  const c = row?.car || {}
  const cl = row?.client || {}
  const avatar = c.ownerGarageAvatar ? resolvePublicMediaUrl(c.ownerGarageAvatar) : ''
  if (avatar) return <img src={avatar} alt="" />
  return <DefaultAvatar email={cl.email || c.clientEmail || ''} fallback={clientName(row)} alt="" />
}

function ClientNoteHint({ note }) {
  const hintId = useId()
  const hintRef = useRef(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    function dismissOutside(event) {
      if (!hintRef.current?.contains(event.target)) setOpen(false)
    }
    function dismissOnEscape(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', dismissOutside)
    document.addEventListener('keydown', dismissOnEscape)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside)
      document.removeEventListener('keydown', dismissOnEscape)
    }
  }, [open])

  return (
    <span
      className="detCrmRow__noteHint"
      ref={hintRef}
      onPointerEnter={event => { if (event.pointerType === 'mouse') setOpen(true) }}
      onPointerLeave={event => {
        if (event.pointerType === 'mouse' && !event.currentTarget.querySelector(':focus-visible')) setOpen(false)
      }}
    >
      <button
        type="button"
        className="detCrmRow__noteIcon"
        aria-label="Примечание по клиенту"
        aria-describedby={hintId}
        onFocus={event => { if (event.currentTarget.matches(':focus-visible')) setOpen(true) }}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
      >
        <Info size={16} aria-hidden="true" />
      </button>
      <span className="detCrmRow__noteTooltip" id={hintId} role="tooltip" hidden={!open}>{note}</span>
    </span>
  )
}

function StatTrend({ values, value }) {
  const gradient = useId()
  const points = values?.length > 1 ? values : [value, value]
  const low = Math.min(...points)
  const range = Math.max(...points) - low
  const step = 160 / (points.length - 1)
  const height = number => 48 - (number - low) * 43 / (range || 1)
  let line = `M0 ${height(points[0])}`
  for (let i = 1; i < points.length; i++) {
    const mid = (i - 0.5) * step
    const y = height(points[i])
    line += ` C${mid} ${height(points[i - 1])} ${mid} ${y} ${i * step} ${y}`
  }
  return (
    <svg className="detCrmStat__trend" viewBox="0 0 160 64" preserveAspectRatio="none" role="img"
      aria-label={`С начала месяца: ${points[0]} → ${value}`}>
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity=".3" />
          <stop offset="100%" stopColor="currentColor" stopOpacity=".03" />
        </linearGradient>
      </defs>
      <path d={`${line} L160 64 L0 64 Z`} fill={`url(#${gradient})`} />
      <path d={line} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export default function DetailingClientsPage() {
  const r = useRepo()
  const nav = useNavigate()
  const [sp, setSp] = useSearchParams()
  const { detailingId, mode, loading, detailing } = useDetailing()
  const staleDays = staleVisitDays(detailing?.businessType)
  const [data, setData] = useState({ items: [], stats: {} })
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const dialogRef = useRef(null)
  const [deletingClient, setDeletingClient] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const selectedId = sp.get('id')
  const query = sp.get('q') || ''
  const filterRaw = sp.get('filter') || 'all'
  const filter = CLIENT_FILTERS.has(filterRaw) ? filterRaw : 'all'
  const tabsId = useId()
  const panelId = `${tabsId}-panel`
  const pageRaw = parseInt(sp.get('page') || '1', 10)
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 1

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!detailingId || mode !== 'detailing') {
        setData({ items: [], stats: {} })
        setBusy(false)
        return
      }
      setBusy(true)
      setError('')
      try {
        const res = await r.detailingCrmClients()
        if (cancelled) return
        setData({
          items: Array.isArray(res?.items) ? res.items : [],
          stats: res?.stats && typeof res.stats === 'object' ? res.stats : {},
        })
      } catch (e) {
        if (!cancelled) {
          setError(formatHttpErrorMessage(e))
          setData({ items: [], stats: {} })
        }
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [r, r._version, detailingId, mode])

  const rows = useMemo(() => {
    return (data.items || [])
      .filter((row) => matchesFilter(row, filter, staleDays))
      .filter((row) => matchesQuery(row, query))
      .sort(sortByLastVisitDesc)
  }, [data.items, filter, query, staleDays])
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const noCarCount = data.items.filter((row) => row.isFormerCar).length
  const selected = selectedId
    ? data.items.find((row) => row.id === selectedId) ??
      data.items.find((row) => row.cars?.some((car) => String(car.id) === selectedId)) ??
      data.items.find((row) => String(row.car?.id) === selectedId)
    : null

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (selected && !dialog.open) dialog.showModal()
    if (!selected && dialog.open) dialog.close()
  }, [selected, busy, loading])

  const filters = useMemo(() => [
    { id: 'all', label: 'Все' },
    { id: 'today', label: 'Сегодня' },
    { id: 'stale', label: 'Давно не были' },
    { id: 'nocar', label: 'Без авто', count: noCarCount },
  ], [noCarCount])
  function setFilter(next) {
    const n = new URLSearchParams(sp)
    if (next === 'all') n.delete('filter')
    else n.set('filter', next)
    n.delete('id')
    n.delete('page')
    setSp(n, { replace: true })
  }

  function setQuery(next) {
    const n = new URLSearchParams(sp)
    if (next) n.set('q', next)
    else n.delete('q')
    n.delete('id')
    n.delete('page')
    setSp(n, { replace: true })
  }

  function setPage(next) {
    const n = new URLSearchParams(sp)
    if (next <= 1) n.delete('page')
    else n.set('page', String(next))
    n.delete('id')
    setSp(n, { replace: true })
  }

  function setSelectedClient(rowId) {
    const next = new URLSearchParams(sp)
    if (rowId) next.set('id', rowId)
    else next.delete('id')
    setDeleteError('')
    setSp(next, { replace: true })
  }

  function updateClientNote(rowId, patch) {
    setData((current) => ({
      ...current,
      items: current.items.map((row) => row.id === rowId ? { ...row, client: { ...row.client, ...patch } } : row),
    }))
  }

  async function deleteClient() {
    if (!selected?.clientId || deletingClient) return
    if (!confirm(`Удалить клиента «${clientName(selected)}»? Контакты, заметка и скидка удалятся безвозвратно. Визиты останутся в истории авто.`)) return
    setDeletingClient(true)
    setDeleteError('')
    try {
      await r.deleteDetailingClient(selected.clientId)
      setSelectedClient(null)
      setData((current) => ({ ...current, items: current.items.filter((row) => row.id !== selected.id) }))
      const refreshed = await r.detailingCrmClients()
      setData({ items: refreshed?.items || [], stats: refreshed?.stats || {} })
    } catch (e) {
      setDeleteError(formatHttpErrorMessage(e))
    } finally {
      setDeletingClient(false)
    }
  }

  if (mode !== 'detailing' || !detailingId) return <Navigate to="/garage" replace />
  if (loading || busy) {
    return (
      <div className="container muted pageLoadSpinner--centerBlock" style={{ padding: '24px 0' }}>
        <PageLoadSpinner />
      </div>
    )
  }

  const stats = data.stats || {}
  const clientsQuery = new URLSearchParams(sp)
  clientsQuery.delete('id')
  const from = `/detailing/clients${clientsQuery.size ? `?${clientsQuery}` : ''}`
  const profileQuery = buildCarFromQuery(from)
  const selectedPhone = displayRuPhone(selected?.client?.phone)

  return (
    <div className="container detCrm">
      <div className="detCrm__head">
        <div className="breadcrumbs">
          <Link to="/detailing">Кабинет</Link>
          <span> / </span>
          <span>Клиенты</span>
        </div>
        <div className="row spread gap wrap">
          <h1 className="h1" style={{ margin: 0 }}>Клиенты и автомобили</h1>
          <button type="button" className="btn detCrm__addCar" data-variant="primary" onClick={() => nav(`/create${profileQuery}`)}>
            + Добавить авто
          </button>
        </div>
      </div>

      <section className="detCrm__section" aria-label="Статистика">
        <dl className="detCrmStats">
          {[
            ['Клиенты', 'clients'],
            ['Авто', 'cars'],
            [`Визиты в ${MONTH_IN_PREPOSITIONAL[new Date().getMonth()]}`, 'visitsThisMonth'],
            ['Авто с визитами', 'withVisits'],
          ].map(([label, key]) => (
            <div className="card detCrmStat" key={label}>
              <dt>{label}</dt>
              <dd>{Number(stats[key]) || 0}</dd>
              {Number(stats[key]) > 0 && (
                <dd className="detCrmStat__graph">
                  <StatTrend values={stats.trends?.[key]} value={Number(stats[key])} />
                </dd>
              )}
            </div>
          ))}
        </dl>
      </section>

      {error ? <Card className="card pad detCrm__error">{error}</Card> : null}

      <section aria-labelledby="detCrmClientsTitle">
        <h2 className="h2 detCrm__sectionTitle" id="detCrmClientsTitle">Клиенты</h2>
        <div className="detCrm__toolbar">
          <SectionTabs
            tabsId={tabsId}
            panelId={panelId}
            label="Фильтр клиентов"
            tabs={filters.map(({ id, label, count }) => ({
              key: id,
              label: count > 0 ? `${label} (${count > 9 ? '9+' : count})` : label,
            }))}
            selectedTab={filter}
            onSelect={setFilter}
          />
          <div className="detCrm__search">
            <Search className="detCrm__searchIcon" size={18} aria-hidden="true" />
            <Input
              className="input"
              value={query}
              placeholder="Поиск по имени, телефону, VIN или госномеру"
              aria-label="Поиск клиентов и автомобилей"
              autoCapitalize="off"
              autoComplete="off"
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        <div
          className="detCrm__results"
          id={panelId}
          role="tabpanel"
          aria-labelledby={`${tabsId}-tab-${filter}`}
        >
          <Card className="card detCrm__listCard">
            <div className="detCrm__listHead">
              <div className="detCrm__columns">
                <span>Клиент</span>
                <span>Автомобиль</span>
                <span>Последний визит</span>
                <span>Дата визита</span>
              </div>
              <span className="visuallyHidden">Действия</span>
            </div>
            <div className="detCrm__rows">
              {pageRows.map((row) => {
                const c = row.car || {}
                const cl = row.client || {}
                const phoneUi = displayRuPhone(cl.phone)
                const note = String(cl.note || '').trim()
                const lastService = dedupeOfferedStrings(row.lastVisit?.services).at(-1)
                const visitDate = fmtDate(row.lastVisit?.at)
                const accessibleCar = row.isFormerCar ? null : row.carAccessible ? c : row.cars?.find((car) => car.accessible)
                const profileLabel = `Профиль клиента: ${clientName(row)}, ${carsSummary(row)}`
                const action = clientAction(row, from)
                return (
                  <div className="detCrmRow" key={row.id}>
                    {accessibleCar ? (
                      <Link className="detCrmRow__profile" to={`/car/${accessibleCar.id}${profileQuery}`} aria-label={profileLabel} />
                    ) : (
                      <button type="button" className="detCrmRow__profile" aria-label={profileLabel} onClick={() => setSelectedClient(row.id)} />
                    )}
                    <div className="detCrm__columns detCrmRow__details">
                      <span className="detCrmRow__client">
                        <span className="detCrmRow__avatar"><ClientAvatar row={row} /></span>
                        <span className="detCrmRow__clientText">
                          <span className="detCrmRow__name">
                            <strong>{clientName(row)}</strong>
                            {note ? <ClientNoteHint note={note} /> : null}
                          </span>
                          <small>{phoneUi.display || cl.email || 'Контакт не указан'}</small>
                        </span>
                      </span>
                      <span className="detCrmRow__car">
                        <strong>{carsSummary(row)}</strong>
                        {row.isFormerCar ? <small>Без авто</small> : <small>{[c.year ? `${c.year} г` : '', fmtPlateFull(c.plate, c.plateRegion)].filter(Boolean).join(' · ') || c.vin || '—'}</small>}
                      </span>
                      <span className="detCrmRow__visit">
                        {row.lastVisit ? (
                          <>
                            {lastService ? <small>{LEGACY_SERVICE_LABELS.get(lastService) || lastService}</small> : null}
                            <span className="detCrmRow__visitTitle">{row.lastVisit.title || 'Визит'}</span>
                            <small>{row.lastVisit.mileageKm ? fmtKm(row.lastVisit.mileageKm) : 'Пробег не указан'}</small>
                          </>
                        ) : (
                          <>
                            <strong>Нет визитов</strong>
                            <small>{`${row.stats?.visitsCount || 0} визитов`}</small>
                          </>
                        )}
                      </span>
                      <span className="detCrmRow__visitDate">
                        {visitDate ? <time dateTime={row.lastVisit.at}>{visitDate}</time> : '—'}
                      </span>
                    </div>
                    <Link
                      className="btn detCrmRow__action"
                      data-variant="secondary"
                      to={action.to}
                      aria-label={`${action.label}: ${clientName(row)}`}
                    >
                      {action.label}
                    </Link>
                  </div>
                )
              })}
              {!rows.length ? (
                <div className="detCrm__empty muted">Клиентов по этому поиску нет.</div>
              ) : null}
            </div>
            {totalPages > 1 ? (
              <div className="detCrm__pagination">
                <button
                  type="button"
                  className="detCrm__pageBtn"
                  disabled={currentPage <= 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  ←
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`detCrm__pageBtn${p === currentPage ? ' is-active' : ''}`}
                    onClick={() => setPage(p)}
                  >
                    {p}
                  </button>
                ))}
                <button
                  type="button"
                  className="detCrm__pageBtn"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  →
                </button>
                <span className="detCrm__pageInfo muted small">
                  {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, rows.length)} из {rows.length}
                </span>
              </div>
            ) : null}
          </Card>
        </div>
      </section>
      <AppDialog ref={dialogRef} title={selected ? clientName(selected) : 'Профиль клиента'} onClose={() => setSelectedClient(null)} dismissDisabled={deletingClient}>
        {selected ? (
          <>
            {selectedPhone.telHref ? <a href={selectedPhone.telHref}>{selectedPhone.display}</a> : <p className="muted small">Телефон не указан</p>}
            {selected.client?.email ? <a href={`mailto:${selected.client.email}`}>{selected.client.email}</a> : null}
            {selected.cars?.length ? (
              <div className="field">
                <h3 className="detCrmProfile__blockTitle">Автомобили</h3>
                {selected.cars.map((car) => car.accessible
                  ? <Link key={car.linkId || car.id} to={`/car/${car.id}${profileQuery}`}>{vehicleName(car)}</Link>
                  : <span key={car.linkId || car.id}>{vehicleName(car)}</span>)}
              </div>
            ) : null}
            {selected.formerCars?.length ? <p className="muted small">Раньше: {selected.formerCars.map(vehicleName).join(', ')}</p> : null}
            {(selected.cars || []).filter((car) => car.accessible && car.hasOwner === false).map((car, _i, list) => (
              <ServiceClientQr key={`qr-${car.id}`} carId={car.id} carName={list.length > 1 ? vehicleName(car) : ''} />
            ))}
            {selected.clientId ? (
              <DetailingClientNote key={selected.id} clientId={selected.clientId} client={selected.client} onSaved={(patch) => updateClientNote(selected.id, patch)} />
            ) : null}
            <div className="field">
              <h3 className="detCrmProfile__blockTitle">Последний визит</h3>
              {selected.lastVisit ? (
                <>
                  <span>{selected.lastVisit.title || 'Визит'} · {fmtDate(selected.lastVisit.at)}</span>
                  {selected.lastVisit.mileageKm ? <p className="muted small">{fmtKm(selected.lastVisit.mileageKm)}</p> : null}
                  {selected.lastVisit.nextContactAt ? <p className="muted small">Следующий контакт: {fmtDate(selected.lastVisit.nextContactAt)}</p> : null}
                  {selected.lastVisit.internalNote ? <p className="muted small">{selected.lastVisit.internalNote}</p> : null}
                </>
              ) : <p className="muted small">Истории визитов пока нет.</p>}
            </div>
            {deleteError ? <p role="alert">{deleteError}</p> : null}
            <div className="row gap wrap">
              {selected.carAccessible ? (
                <Link className="btn" data-variant="secondary" to={buildCarSubRoutePath(selected.car.id, 'history', from)}>История авто</Link>
              ) : null}
              {selected.clientId ? (
                <button type="button" className="btn" data-variant="danger" disabled={deletingClient} onClick={deleteClient}>Удалить клиента</button>
              ) : null}
            </div>
          </>
        ) : null}
      </AppDialog>
    </div>
  )
}
