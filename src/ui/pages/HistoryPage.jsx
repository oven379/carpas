import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { SectionTabs } from '../SectionTabs.jsx'
import { useRepo, invalidateRepo } from '../useRepo.js'
import {
  Field,
  BackNav,
  Button,
  Card,
  Input,
  PageLoadSpinner,
  Textarea,
} from '../components.jsx'
import {
  clampVisitTitle,
  clampVisitTitleInput,
  displayRuPhone,
  fmtDate,
  fmtDateTime,
  fmtKm,
  normDigits,
  PHOTO_UPLOAD_EMPTY_THUMB_HINT,
  PHOTO_UPLOAD_HINTS_PARAGRAPH,
  VISIT_CARE_ADVICE_MAX_LEN,
  VISIT_NOTE_MAX_LEN,
  VISIT_TITLE_MAX_LEN,
  clampVisitOwnerCareAdviceInput,
} from '../../lib/format.js'
import { useDetailing } from '../useDetailing.js'
import { compressImageFile } from '../../lib/imageCompression.js'
import { dedupeOfferedStrings, normalizeCarEventServices, OFFERED_SERVICE_MAX_LEN, splitWashDetailingServices } from '../../lib/serviceCatalogs.js'
import { VISIT_COMMENT_EMPTY_HINT } from '../../lib/visitCommentCopy.js'
import { mergeStoredCareTipsToPlainText } from '../../lib/recommendations.js'
import { createBlurFixRuFreeText } from '../../lib/fixQwertyLayoutToRussian.js'
import { VISIT_MAX_PHOTOS } from '../../lib/uploadLimits.js'
import { buildCarFromQuery } from '../carNav.js'
import { useVisibleAutoRefresh } from '../useVisibleAutoRefresh.js'
import { detailingBrandHref } from '../serviceLinkUi.js'
import { PhotoLightbox } from '../PhotoLightbox.jsx'
import WorkItemsEditor, { calcWorkItemsTotal } from '../WorkItemsEditor.jsx'
import PartsItemsEditor from '../PartsItemsEditor.jsx'
import { openVisitOrderPrint } from '../VisitOrderPdf.js'
import { docsToPhotoItems } from '../../lib/photoGallery.js'
import { isSameCalendarDayAsVisit, serviceVisitMinDate, visitReadonlyFormNotice } from '../../lib/visitEditCalendar.js'
import { formatHttpErrorMessage } from '../../api/http.js'
import { VisitFormServicesBlock } from '../VisitFormServicesBlock.jsx'
import { resolvePublicMediaUrl } from '../../lib/mediaUrl.js'
import DefaultAvatar from '../DefaultAvatar.jsx'
import { carDocDeletableByOwner, carDocHasImageThumbnail } from '../../lib/carDocDisplay.js'
import { resolveVisitMileageRange, visitMileageError, visitMileageHint } from '../../lib/carMileage.js'
import { photoBgStyle } from '../../lib/photoBg.js'
import { VisitDetailsMobile } from '../VisitDetailsMobile.jsx'

const VISIT_INTERNAL_NOTE_MAX_LEN = 1000

/** Визиту сервиса нужны заголовок, услуга и пробег (то же проверяет сервер). */
function isIncompleteServiceVisit(draft) {
  const title = String(draft.title || '').trim()
  const km = Number(String(draft.mileageKm || '0')) || 0
  const serviceCount = (Array.isArray(draft.services) ? draft.services.length : 0)
    + (Array.isArray(draft.maintenanceServices) ? draft.maintenanceServices.length : 0)
  return !title || !km || !serviceCount
}

/** Миниатюра документа визита: при битой ссылке или пустом url — плейсхолдер. */
function HistoryEventDocThumb({ doc, canReplace, onAddPhoto, openGallery }) {
  const displayUrl = useMemo(() => resolvePublicMediaUrl(doc?.url), [doc?.url])
  const [broken, setBroken] = useState(() => !String(displayUrl).trim())
  useEffect(() => {
    setBroken(!String(displayUrl).trim())
  }, [displayUrl])
  if (broken) {
    return (
      <div className="thumbWrap">
        {canReplace ? (
          <button
            type="button"
            className="btn historyThumbAdd"
            data-variant="outline"
            onClick={(ev) => {
              ev.preventDefault()
              ev.stopPropagation()
              onAddPhoto()
            }}
          >
            Добавить фото
          </button>
        ) : (
          <span className="muted small historyThumbAdd historyThumbAdd--muted">Фото недоступно</span>
        )}
      </div>
    )
  }
  const img = (
    <img
      alt={doc.title || 'Фото'}
      src={displayUrl}
      onError={() => setBroken(true)}
    />
  )
  return (
    <div className="thumbWrap" title={doc.title}>
      {openGallery ? (
        <button
          type="button"
          className="thumb thumb--lb photoFrame"
          style={photoBgStyle(displayUrl)}
          aria-label={doc.title ? `Открыть фото: ${doc.title}` : 'Открыть фото'}
          onClick={(ev) => {
            ev.preventDefault()
            ev.stopPropagation()
            openGallery()
          }}
        >
          {img}
        </button>
      ) : (
        <a className="thumb photoFrame" style={photoBgStyle(displayUrl)} href={displayUrl} target="_blank" rel="noreferrer" onClick={(ev) => ev.stopPropagation()}>
          {img}
        </a>
      )}
    </div>
  )
}

/** Превью последнего завершённого визита детейлинга над формой нового визита. */
function DetailingLastVisitPreview({ event, docsForEvent, setPhotoLb }) {
  const e = event
  const { wash: washList, other: detList } = splitWashDetailingServices(e.services)
  const photos = docsForEvent(e.id)
  const galleryItems = docsToPhotoItems(photos)
  return (
    <div className="historyLastVisitPreview">
      <div className="rowItem__title">{e.title || 'Событие'}</div>
      <div className="rowItem__meta">
        <span className="eventMeta__when">{fmtDateTime(e.at)}</span>
        <span className="eventMeta__sep" aria-hidden="true">
          {' '}
          ·{' '}
        </span>
        <span className="eventMeta__km">{fmtKm(e.mileageKm)}</span>
        {e.price ? <span className="eventMeta__price"> · {e.price}</span> : null}
      </div>
      {Array.isArray(e.maintenanceServices) && e.maintenanceServices.length ? (
        <div className="rowItem__sub">
          <span className="eventLabel">ТО:</span> {e.maintenanceServices.join(', ')}
        </div>
      ) : null}
      {washList.length ? (
        <div className="rowItem__sub">
          <span className="eventLabel">Уход:</span> {washList.join(', ')}
        </div>
      ) : null}
      {detList.length ? (
        <div className="rowItem__sub">
          <span className="eventLabel">Детейлинг:</span> {detList.join(', ')}
        </div>
      ) : null}
      {photos.length ? (
        <div className="thumbs" style={{ marginTop: 10 }}>
          {photos.slice(0, 6).map((d) => {
            const gi = galleryItems.findIndex((g) => g.id === d.id)
            return (
              <HistoryEventDocThumb
                key={d.id}
                doc={d}
                canReplace={false}
                onAddPhoto={() => {}}
                openGallery={
                  gi >= 0
                    ? () =>
                        setPhotoLb({
                          items: galleryItems.map((x) => ({ url: x.url, title: x.title })),
                          startIndex: gi,
                        })
                    : undefined
                }
              />
            )
          })}
        </div>
      ) : null}
      <div className="note">
        <span className="eventLabel">Рекомендации мастера:</span>{' '}
        {String(e.note || '').trim() ? e.note : <span className="muted">{VISIT_COMMENT_EMPTY_HINT}</span>}
      </div>
    </div>
  )
}

/** Фото визита в форме: превью + круг «×»; битая/пустая запись — плейсхолдер и тот же «×».
 * `canDeleteDoc` — можно ли вызвать API удаления (у владельца только для `source === 'owner'`). */
function EditingVisitPhoto({ doc, editAllowed, canDeleteDoc, onDeleted, onDeleteDoc }) {
  const displayUrl = useMemo(() => resolvePublicMediaUrl(doc?.url), [doc?.url])
  const [broken, setBroken] = useState(() => !String(displayUrl).trim())
  useEffect(() => {
    setBroken(!String(displayUrl).trim())
  }, [displayUrl])

  const remove = async (ev) => {
    ev.preventDefault()
    ev.stopPropagation()
    const ok = confirm(
      broken
        ? 'Удалить эту запись о фото?'
        : 'Удалить это фото?\n\nВосстановить будет невозможно.',
    )
    if (!ok) return
    try {
      await onDeleteDoc(doc.id)
      onDeleted()
    } catch {
      alert('Не удалось удалить (нет доступа или время редактирования истекло).')
    }
  }

  return (
    <div className="thumbWrap" title={doc.title}>
      {broken ? (
        <div className="historyEditPhotoPlaceholder" aria-hidden="true">
          <span className="muted small">{editAllowed ? 'Нет файла' : 'Фото недоступно'}</span>
        </div>
      ) : (
        <a className="thumb photoFrame" style={photoBgStyle(displayUrl)} href={displayUrl} target="_blank" rel="noreferrer">
          <img alt={doc.title} src={displayUrl} onError={() => setBroken(true)} />
        </a>
      )}
      {canDeleteDoc ? (
        <button type="button" className="thumbX" title="Удалить фото" onClick={remove}>
          <span className="thumbX__icon" aria-hidden="true">
            ×
          </span>
        </button>
      ) : null}
    </div>
  )
}

function clampVisitNoteInput(raw) {
  return String(raw ?? '').slice(0, VISIT_NOTE_MAX_LEN)
}

function clampVisitInternalNoteInput(raw) {
  return String(raw ?? '').slice(0, VISIT_INTERNAL_NOTE_MAX_LEN)
}

function dateInputFromIso(raw) {
  const s = String(raw || '').trim()
  if (!s) return ''
  const d = new Date(s)
  if (Number.isNaN(d.getTime())) return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : ''
  return d.toISOString().slice(0, 10)
}

function isoFromDateInput(raw) {
  const s = String(raw || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
  return `${s}T12:00:00.000Z`
}

function dateInputAfterDays(days) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Комментарий в форме: если в записи уже есть note — он; иначе одна строка из бывших полей услуг (при открытии старого визита). */
function visitFormNoteFromEvent(ne) {
  const base = String(ne.note || '').trim()
  if (base) return clampVisitNoteInput(base)
  const parts = []
  const ms = Array.isArray(ne.maintenanceServices) ? ne.maintenanceServices.filter(Boolean) : []
  const { wash, other } = splitWashDetailingServices(Array.isArray(ne.services) ? ne.services : [])
  if (ms.length) parts.push(`ТО: ${ms.join(', ')}`)
  if (wash.length) parts.push(`Уход: ${wash.join(', ')}`)
  if (other.length) parts.push(`Детейлинг: ${other.join(', ')}`)
  return clampVisitNoteInput(parts.join('\n'))
}

const EMPTY_CARE_DRAFT = {
  careAdviceText: '',
}

function careDraftFromEvent(evt, ownerNonSpaceClamp = false) {
  const ct = evt?.careTips
  if (!ct || typeof ct !== 'object') return { ...EMPTY_CARE_DRAFT }
  const merged = mergeStoredCareTipsToPlainText(ct)
  if (ownerNonSpaceClamp) {
    return { careAdviceText: clampVisitOwnerCareAdviceInput(merged) }
  }
  return {
    careAdviceText: merged.slice(0, VISIT_CARE_ADVICE_MAX_LEN),
  }
}

/** Подзаголовок раздела формы визита (во всю ширину сетки). */
function VisitFormSection({ title }) {
  return (
    <div className="field field--full visitFormSection">
      <h3 className="visitFormSection__title">{title}</h3>
    </div>
  )
}

/** Счётчик символов показываем, только когда до лимита осталось мало. */
function CharCount({ length, max }) {
  if (length < max * 0.8) return null
  return (
    <div className="muted small historyCareTips__charCount" aria-live="polite">
      {length} / {max}
    </div>
  )
}

export default function HistoryPage() {
  const { id } = useParams()
  const r = useRepo()
  const { detailingId, detailing, owner, mode, loading } = useDetailing()
  /** Заказ-наряд включается чекбоксом в настройках сервиса: без него поля ЗН и печать скрыты. */
  const workOrderEnabled = mode === 'detailing' && Boolean(detailing?.workOrderEnabled)
  const ownerEmailResolved = String(owner?.email || '').trim()
  const scope = useMemo(
    () => (mode === 'owner' ? { ownerEmail: ownerEmailResolved } : { detailingId }),
    [mode, ownerEmailResolved, detailingId],
  )
  const [car, setCar] = useState(null)
  const [events, setEvents] = useState([])
  const [allDocs, setAllDocs] = useState([])
  const [dataReady, setDataReady] = useState(false)
  const [refreshTick, setRefreshTick] = useState(0)
  const [bookingBusyId, setBookingBusyId] = useState('')
  const [sp, setSp] = useSearchParams()
  const nav = useNavigate()
  const fromRaw = sp.get('from') || ''
  const from = fromRaw ? decodeURIComponent(fromRaw) : ''
  const wantNew = sp.get('new') === '1'
  const editParam = sp.get('edit')
  const visitFocusId = String(sp.get('visit') || '').trim()
  const prevHistoryCarIdRef = useRef(null)

  useEffect(() => {
    if (!id) return
    let cancelled = false
    ;(async () => {
      const idChanged = prevHistoryCarIdRef.current !== id
      prevHistoryCarIdRef.current = id
      if (idChanged) setDataReady(false)
      try {
        const evOpts = mode === 'owner' ? { scope: 'owner' } : {}
        const cr = await r.getCar(id)
        const [ev, dc] = await Promise.all([
          r.listEvents(id, evOpts).catch(() => []),
          r.listDocs(id).catch(() => []),
        ])
        if (cancelled) return
        setCar(cr)
        setEvents(Array.isArray(ev) ? ev.map(normalizeCarEventServices) : [])
        setAllDocs(Array.isArray(dc) ? dc : [])
      } catch {
        if (!cancelled) {
          setCar(null)
          setEvents([])
          setAllDocs([])
        }
      } finally {
        if (!cancelled) setDataReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [id, mode, r, refreshTick])

  const docsForEvent = useCallback(
    (evId) => {
      if (!evId) return []
      return allDocs.filter((d) => String(d.eventId) === String(evId))
    },
    [allDocs],
  )

  const serviceEvents = useMemo(() => events.filter((e) => e.source === 'service'), [events])
  const ownerEvents = useMemo(() => events.filter((e) => e.source === 'owner'), [events])
  const [tab, setTab] = useState('all') // all|service|owner

  useEffect(() => {
    if (mode !== 'owner') return
    const t = sp.get('t')
    if (t === 'all' || t === 'owner' || t === 'service') setTab(t)
  }, [sp, mode])

  const lastFinalizedDetailingVisit = useMemo(() => {
    if (mode !== 'detailing') return null
    const fin = events.filter((e) => e.source === 'service' && !e.isDraft)
    fin.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))
    return fin[0] || null
  }, [events, mode])

  const visibleEvents = useMemo(() => {
    if (visitFocusId) {
      const visit = events.find((e) => !e.isDraft && String(e.id) === visitFocusId)
      return visit ? [visit] : []
    }
    const byDateDesc = (a, b) => String(b.at || '').localeCompare(String(a.at || ''))
    const sortedByDate = (list) => [...list].sort(byDateDesc)
    if (mode === 'owner') {
      if (tab === 'owner') return sortedByDate(ownerEvents)
      if (tab === 'service') return sortedByDate(serviceEvents)
      return sortedByDate(events)
    }
    return sortedByDate(events)
  }, [visitFocusId, mode, tab, ownerEvents, serviceEvents, events])

  const [draft, setDraft] = useState({
    title: '',
    mileageKm: '',
    price: '',
    note: '',
    internalNote: '',
    nextContactAt: '',
    visitDate: '',
    services: [],
    maintenanceServices: [],
    type: 'visit',
    allowPublicPhotos: true,
    reason: '',
    specialNotes: '',
    masterName: '',
    warrantyText: '',
    workItems: [],
    partsItems: [],
    ...EMPTY_CARE_DRAFT,
  })
  const [visitPhotoBusy, setVisitPhotoBusy] = useState(false)
  /** Фото нового визита до сохранения: { id, file, preview }. */
  const [pendingPhotos, setPendingPhotos] = useState([])
  const [showNew, setShowNew] = useState(false)
  const [editingId, setEditingId] = useState(null)
  useVisibleAutoRefresh(() => setRefreshTick((t) => t + 1), {
    enabled: Boolean(id) && (mode === 'owner' || mode === 'detailing') && !showNew && !editingId,
    intervalMs: 30_000,
  })
  /** Дата записи: у владельца — из поля «Дата», иначе дата редактируемого визита или сейчас. */
  const visitAtForForm = useMemo(() => {
    const original = editingId ? events.find((x) => x.id === editingId)?.at : null
    if (draft.visitDate && draft.visitDate !== dateInputFromIso(original)) {
      return isoFromDateInput(draft.visitDate)
    }
    return original || new Date().toISOString()
  }, [draft.visitDate, editingId, events])
  const mileageRange = useMemo(
    () => resolveVisitMileageRange(events, visitAtForForm, editingId),
    [events, visitAtForForm, editingId],
  )
  const [photoLb, setPhotoLb] = useState(null)
  const formRef = useRef(null)
  const formTopRef = useRef(null)
  /** Блок «Фото визита» — прокрутка после загрузки, без срыва к заголовку формы */
  const visitPhotosSectionRef = useRef(null)
  const historyListTopRef = useRef(null)
  const initFormKeyRef = useRef('')
  const historyTabsId = useId()
  const visitPhotosInputId = useId()
  const visitPublicConsentId = useId()
  const visitPhotosInputRef = useRef(null)

  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') setNowMs(Date.now())
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])
  const canOpen = useCallback((e) => {
    if (!e) return false
    if (mode === 'detailing') return e.source === 'service'
    if (mode === 'owner') return true
    return false
  }, [mode])

  const canEdit = (e) => {
    if (!e) return false
    if (e.source !== 'service') return false
    if (mode !== 'detailing') return false
    return isSameCalendarDayAsVisit(e.createdAt || e.at, nowMs)
  }

  const canEditOwner = (e) => {
    if (!e) return false
    if (mode !== 'owner') return false
    if (e.source !== 'owner') return false
    return true
  }

  const canEditAny = (e) => canEdit(e) || canEditOwner(e)
  const [ownerVisitComposeUi, setOwnerVisitComposeUi] = useState(false)

  async function sendServiceBookingRequest(event) {
    if (!event?.id || !id) return
    setBookingBusyId(String(event.id))
    try {
      const res = await r.createOwnerServiceBookingRequest({
        carId: String(id),
        eventId: String(event.id),
      })
      alert(res?.message || 'Заявка отправлена. Менеджер сервиса свяжется с вами.')
      invalidateRepo()
    } catch (err) {
      alert(formatHttpErrorMessage(err))
    } finally {
      setBookingBusyId('')
    }
  }

  const openVisitEdit = useCallback(
    (e) => {
      if (!canOpen(e)) return
      if (mode === 'owner') setOwnerVisitComposeUi(false)
      setEditingId(e.id)
      setShowNew(true)
      const ne = normalizeCarEventServices(e)
      setDraft({
        title: clampVisitTitleInput(ne.title || ''),
        mileageKm: ne.mileageKm || '',
        price: ne.price || '',
        note:
          mode === 'detailing'
            ? clampVisitNoteInput(String(ne.note || ''))
            : visitFormNoteFromEvent(ne),
        internalNote: mode === 'detailing' ? clampVisitInternalNoteInput(ne.internalNote || '') : '',
        nextContactAt: mode === 'detailing' ? dateInputFromIso(ne.nextContactAt) : '',
        visitDate: dateInputFromIso(ne.at),
        services:
          (mode === 'detailing' || mode === 'owner') && Array.isArray(ne.services) ? [...ne.services] : [],
        maintenanceServices:
          (mode === 'detailing' || mode === 'owner') && Array.isArray(ne.maintenanceServices)
            ? [...ne.maintenanceServices]
            : [],
        type: ne.type || 'visit',
        allowPublicPhotos: ne.allowPublicPhotos !== false,
        reason: mode === 'detailing' ? String(ne.reason || '') : '',
        specialNotes: mode === 'detailing' ? String(ne.specialNotes || '') : '',
        masterName: mode === 'detailing' ? String(ne.masterName || '') : '',
        warrantyText: mode === 'detailing' ? String(ne.warrantyText || '') : '',
        workItems: mode === 'detailing' && Array.isArray(ne.workItems) ? ne.workItems.map((it) => ({ id: String(it.id || Date.now() + Math.random()), ...it })) : [],
        partsItems: mode === 'detailing' && Array.isArray(ne.partsItems) ? ne.partsItems.map((it) => ({ id: String(it.id || Date.now() + Math.random()), ...it })) : [],
        ...careDraftFromEvent(ne, mode === 'owner'),
      })
      const next = new URLSearchParams(sp)
      next.set('new', '1')
      next.set('edit', e.id)
      if (mode === 'owner') next.set('t', 'owner')
      setSp(next, { replace: true })
    },
    [canOpen, sp, setSp, mode, setOwnerVisitComposeUi],
  )

  useEffect(() => {
    if (!wantNew) {
      initFormKeyRef.current = ''
      return
    }

    const key = `new=1&edit=${editParam || ''}`
    if (initFormKeyRef.current === key) return
    initFormKeyRef.current = key

    if (wantNew) {
      setShowNew(true)
      // если есть edit=<id> — открываем редактирование, иначе это новая запись
      if (editParam) {
        const evt = events.find((x) => x.id === editParam) || null
        if (evt && canOpen(evt)) {
          const ne = normalizeCarEventServices(evt)
          setEditingId(editParam)
          setDraft({
            title: clampVisitTitleInput(ne.title || ''),
            mileageKm: ne.mileageKm || '',
            price: ne.price || '',
            note:
              mode === 'detailing'
                ? clampVisitNoteInput(String(ne.note || ''))
                : visitFormNoteFromEvent(ne),
            internalNote: mode === 'detailing' ? clampVisitInternalNoteInput(ne.internalNote || '') : '',
            nextContactAt: mode === 'detailing' ? dateInputFromIso(ne.nextContactAt) : '',
        visitDate: dateInputFromIso(ne.at),
            services:
              (mode === 'detailing' || mode === 'owner') && Array.isArray(ne.services) ? [...ne.services] : [],
            maintenanceServices:
              (mode === 'detailing' || mode === 'owner') && Array.isArray(ne.maintenanceServices)
                ? [...ne.maintenanceServices]
                : [],
            type: ne.type || 'visit',
            allowPublicPhotos: ne.allowPublicPhotos !== false,
            reason: mode === 'detailing' ? String(ne.reason || '') : '',
            specialNotes: mode === 'detailing' ? String(ne.specialNotes || '') : '',
            masterName: mode === 'detailing' ? String(ne.masterName || '') : '',
            warrantyText: mode === 'detailing' ? String(ne.warrantyText || '') : '',
            workItems: mode === 'detailing' && Array.isArray(ne.workItems) ? ne.workItems.map((it) => ({ id: String(it.id || Date.now() + Math.random()), ...it })) : [],
            partsItems: mode === 'detailing' && Array.isArray(ne.partsItems) ? ne.partsItems.map((it) => ({ id: String(it.id || Date.now() + Math.random()), ...it })) : [],
            ...careDraftFromEvent(ne, mode === 'owner'),
          })
        } else {
          setShowNew(false)
          setEditingId(null)
          const next = new URLSearchParams(sp)
          next.delete('new')
          next.delete('edit')
          setSp(next, { replace: true })
        }
      } else {
        setEditingId(null)
        setPendingPhotos([])
        setDraft({
          title: '',
          mileageKm: '',
          price: '',
          note: '',
          internalNote: '',
          nextContactAt: '',
          services: [],
          maintenanceServices: [],
          type: 'visit',
          allowPublicPhotos: true,
          ...EMPTY_CARE_DRAFT,
        })
      }
    }
  }, [wantNew, editParam, events, mode, canOpen, setSp, sp])

  const title = useMemo(() => (car ? `${car.make} ${car.model}` : ''), [car])
  const detForBadge = useMemo(() => {
    const detId = car?.detailingId
    if (!detId) return null
    const idMatch = detailingId && String(detailingId) === String(detId)
    const logoFromSession = idMatch && detailing?.logo ? String(detailing.logo).trim() : ''
    const logoFromCar = String(car?.detailingLogo || '').trim()
    const slugFromSession = idMatch && detailing?.publicSlug ? String(detailing.publicSlug).trim() : ''
    const slugFromCar = String(car?.detailingPublicSlug || '').trim()
    const phoneFromSession = idMatch && detailing?.phone ? String(detailing.phone).trim() : ''
    const phoneFromCar = String(car?.detailingPhone || '').trim()
    return {
      id: detId,
      publicSlug: slugFromSession || slugFromCar || '',
      name: String(car.detailingName || car.seller?.name || 'Сервис').trim() || 'Сервис',
      logo: logoFromSession || logoFromCar || null,
      website: car.detailingWebsite || '',
      phone: phoneFromSession || phoneFromCar,
    }
  }, [car, detailingId, detailing])
  const detBadgeLabel = detForBadge?.name ? String(detForBadge.name) : 'Детейлинг'

  const editingEvent = editingId ? events.find((x) => x.id === editingId) || null : null
  const editAllowed = Boolean(editingEvent && canEditAny(editingEvent))
  const isEditing = Boolean(editingId)
  const formLocked = isEditing && !editAllowed
  const readonlyFormNotice = editingId && !editAllowed && editingEvent ? visitReadonlyFormNotice(mode, editingEvent) : ''
  /** При создании визита — только форма: без списка истории и без плашек-подсказок. */
  const detailingVisitComposeLayout = mode === 'detailing' && showNew && !editingId
  useEffect(() => {
    if (mode === 'detailing') {
      setOwnerVisitComposeUi(false)
      return
    }
    if (mode !== 'owner') return
    if (!wantNew) {
      setOwnerVisitComposeUi(false)
      return
    }
    if (!editParam) setOwnerVisitComposeUi(true)
  }, [mode, wantNew, editParam])
  const visitComposeOnlyUi = detailingVisitComposeLayout || ownerVisitComposeUi
  const showHistoryTabs =
    !visitFocusId && !visitComposeOnlyUi && mode === 'owner' && serviceEvents.length > 0 && ownerEvents.length > 0
  const historyPanelId = `${historyTabsId}-panel`


  /* Не зависеть от edit=: после выбора фото URL получает edit=<id> — повторная прокрутка к заголовку срывает блок загрузки. */
  useLayoutEffect(() => {
    if (!showNew) return
    const target = formTopRef.current || formRef.current
    if (!target) return
    const run = () => target.scrollIntoView({ behavior: 'auto', block: 'start' })
    run()
    const idRaf = window.requestAnimationFrame(() => window.requestAnimationFrame(run))
    return () => window.cancelAnimationFrame(idRaf)
  }, [showNew, wantNew, id])

  const formHeading = !editingId
    ? mode === 'detailing' && wantNew
      ? 'Новый визит'
      : 'Добавить визит'
    : editAllowed
      ? 'Редактировать визит'
      : editingEvent?.source === 'service' && mode === 'owner'
        ? 'Визит сервиса'
        : 'Просмотр визита'
  const editingPhotos = useMemo(() => {
    if (!editingId || !editAllowed) return []
    return docsForEvent(editingId)
  }, [editingId, editAllowed, docsForEvent])
  const visitPhotosAddBlocked = Boolean(editingId && editAllowed && editingPhotos.length >= VISIT_MAX_PHOTOS)
  const visitPhotosRoom =
    editingId && editAllowed ? Math.max(0, VISIT_MAX_PHOTOS - editingPhotos.length) : VISIT_MAX_PHOTOS

  const buildVisitPayload = useCallback(() => {
    const visitServicesPayload =
      mode === 'detailing' || mode === 'owner'
        ? {
            services: dedupeOfferedStrings(draft.services, OFFERED_SERVICE_MAX_LEN),
            maintenanceServices: dedupeOfferedStrings(draft.maintenanceServices, OFFERED_SERVICE_MAX_LEN),
          }
        : { services: [], maintenanceServices: [] }
    const originalAt = editingId ? events.find((x) => x.id === editingId)?.at : null
    const dateChanged = Boolean(draft.visitDate) && draft.visitDate !== dateInputFromIso(originalAt || new Date().toISOString())
    return {
      title: clampVisitTitle(draft.title),
      mileageKm: draft.mileageKm,
      price: String(draft.price || '').trim(),
      ...(dateChanged ? { at: isoFromDateInput(draft.visitDate) } : {}),
      note: String(draft.note || '').trim().slice(0, VISIT_NOTE_MAX_LEN) || null,
      ...visitServicesPayload,
      ...(mode === 'detailing'
        ? {
            careTips: {
              important: String(draft.careAdviceText || '')
                .trim()
                .slice(0, VISIT_CARE_ADVICE_MAX_LEN),
              tips: [],
            },
            internalNote: String(draft.internalNote || '').trim().slice(0, VISIT_INTERNAL_NOTE_MAX_LEN) || null,
            nextContactAt: isoFromDateInput(draft.nextContactAt),
            allowPublicPhotos: Boolean(draft.allowPublicPhotos),
            reason: String(draft.reason || '').trim().slice(0, 1000) || null,
            specialNotes: String(draft.specialNotes || '').trim().slice(0, 3000) || null,
            masterName: String(draft.masterName || '').trim().slice(0, 255) || null,
            warrantyText: String(draft.warrantyText || '').trim().slice(0, 5000) || null,
            workItems: Array.isArray(draft.workItems) ? draft.workItems : [],
            partsItems: Array.isArray(draft.partsItems) ? draft.partsItems : [],
          }
        : mode === 'owner'
          ? {
              careTips: {
                important: clampVisitOwnerCareAdviceInput(String(draft.careAdviceText || '')),
                tips: [],
              },
            }
          : {}),
    }
  }, [
    mode,
    draft.services,
    draft.maintenanceServices,
    draft.title,
    draft.mileageKm,
    draft.price,
    draft.note,
    draft.careAdviceText,
    draft.internalNote,
    draft.nextContactAt,
    draft.allowPublicPhotos,
    draft.reason,
    draft.specialNotes,
    draft.masterName,
    draft.warrantyText,
    draft.workItems,
    draft.partsItems,
    draft.visitDate,
    editingId,
    events,
  ])

  if ((mode === 'owner' || mode === 'detailing') && loading) {
    return (
      <div className="container muted pageLoadSpinner--centerBlock" style={{ padding: '24px 0' }}>
        <PageLoadSpinner />
      </div>
    )
  }

  if (!dataReady) {
    return (
      <div className="container muted pageLoadSpinner--centerBlock" style={{ padding: '24px 0' }}>
        <PageLoadSpinner />
      </div>
    )
  }
  if (!car) return <Navigate to={mode === 'detailing' ? '/detailing' : '/cars'} replace />

  const carCardHref = `/car/${id}${buildCarFromQuery(sp.get('from'))}`

  /** Сжимает и загружает фото в уже сохранённый визит. Возвращает число загруженных. */
  const uploadPhotosToEvent = async (eventId, files) => {
    let added = 0
    for (const f of files) {
      try {
        const url = await compressImageFile(f, {
          maxW: 1600,
          maxH: 1600,
          quality: 0.84,
          maxBytes: 2 * 1024 * 1024,
        })
        if (!url) continue
        await r.addDoc(scope, id, {
          title: f.name || 'Фото',
          kind: 'photo',
          url,
          eventId,
        })
        added++
      } catch {
        // ignore single-file read errors
      }
    }
    return added
  }

  const clearPendingPhotos = () => {
    setPendingPhotos((prev) => {
      for (const p of prev) URL.revokeObjectURL(p.preview)
      return []
    })
  }

  /** После создания визита загружаем фото, выбранные до сохранения. */
  const uploadPendingPhotos = async (eventId) => {
    if (!pendingPhotos.length) return
    setVisitPhotoBusy(true)
    try {
      const added = await uploadPhotosToEvent(eventId, pendingPhotos.map((p) => p.file))
      if (added < pendingPhotos.length) {
        alert(`Визит сохранён, но загрузились не все фото: ${added} из ${pendingPhotos.length}. Добавьте остальные в визите.`)
      }
    } finally {
      clearPendingPhotos()
      setVisitPhotoBusy(false)
    }
  }

  const ingestPickedVisitPhotos = async (picked) => {
    if (formLocked || visitPhotoBusy || !picked.length) return
    // Новый визит ещё не создан: держим фото в форме, загрузим после «Сохранить».
    if (!editingId) {
      const room = Math.max(0, VISIT_MAX_PHOTOS - pendingPhotos.length)
      if (!room) {
        alert(`К визиту можно прикрепить не более ${VISIT_MAX_PHOTOS} фото.`)
        return
      }
      if (picked.length > room) {
        alert(`Можно прикрепить не более ${VISIT_MAX_PHOTOS} фото к одному визиту. Добавляем первые ${room}.`)
      }
      setPendingPhotos((prev) => [
        ...prev,
        ...picked.slice(0, room).map((file) => ({
          id: `${Date.now()}-${Math.random()}`,
          file,
          preview: URL.createObjectURL(file),
        })),
      ])
      return
    }
    let room = VISIT_MAX_PHOTOS
    if (editAllowed) {
      room = Math.max(0, VISIT_MAX_PHOTOS - docsForEvent(editingId).length)
    }
    let batch = picked
    if (picked.length > room) {
      if (room === 0) {
        alert(
          `У этого визита уже ${VISIT_MAX_PHOTOS} фото. Удалите лишние на снимках выше, чтобы добавить новые.`,
        )
        return
      }
      alert(
        `Можно прикрепить не более ${VISIT_MAX_PHOTOS} фото к одному визиту. Сейчас доступно ещё ${room}. Добавляем первые ${room}.`,
      )
      batch = picked.slice(0, room)
    }
    setVisitPhotoBusy(true)
    try {
      const eventId = editingId
      try {
        await r.updateEvent(id, eventId, buildVisitPayload())
      } catch {
        alert('Не удалось сохранить текст визита перед добавлением фото.')
        return
      }

      const dcFresh = await r.listDocs(id)
      const forEvent = (Array.isArray(dcFresh) ? dcFresh : []).filter(
        (d) => String(d.eventId) === String(eventId),
      )
      const priorPhotoCount = forEvent.length
      const maxNew = Math.max(0, VISIT_MAX_PHOTOS - priorPhotoCount)
      const toAdd = batch.slice(0, maxNew)
      if (batch.length > maxNew && maxNew === 0) {
        alert(
          `У визита уже ${VISIT_MAX_PHOTOS} фото — новые файлы не добавлены. Удалите лишние в списке выше.`,
        )
      } else if (batch.length > maxNew) {
        alert(
          `Добавлено только ${maxNew} из ${batch.length} файлов — на визит не более ${VISIT_MAX_PHOTOS} фото.`,
        )
      }
      await uploadPhotosToEvent(eventId, toAdd)

      if (typeof r.syncCarWashPhotosFromLatestEvent === 'function') {
        r.syncCarWashPhotosFromLatestEvent(id, scope)
      }
      const freshDocs = await r.listDocs(id).catch(() => null)
      if (Array.isArray(freshDocs)) setAllDocs(freshDocs)
      invalidateRepo()
      if (toAdd.length > 0) {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            try {
              visitPhotosSectionRef.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'nearest',
                inline: 'nearest',
              })
            } catch {
              visitPhotosSectionRef.current?.scrollIntoView({ block: 'nearest' })
            }
          })
        })
      }
    } catch (err) {
      const msg = String(err?.message || err || '')
      if (msg.toLowerCase().includes('quota') || msg.toLowerCase().includes('storage')) {
        alert('Не удалось сохранить фото: на устройстве не хватает места для кэша.')
      } else {
        alert('Не удалось добавить фото. Попробуйте ещё раз.')
      }
    } finally {
      setVisitPhotoBusy(false)
    }
  }

  // Подробности одного визита: в мобильной версии — отдельный блок, как экран визита в приложении.
  const focusedVisit = visitFocusId && !showNew ? visibleEvents[0] || null : null
  const focusedPhotos = focusedVisit ? docsForEvent(focusedVisit.id).filter((d) => carDocHasImageThumbnail(d)) : []
  const deleteFocusedVisit = async () => {
    if (!focusedVisit || !confirm('Удалить запись истории?\n\nВосстановить её будет невозможно.')) return
    try {
      await r.deleteEvent(id, focusedVisit.id)
    } catch {
      alert('Нельзя удалить это событие.')
      return
    }
    invalidateRepo()
    nav(carCardHref, { replace: true })
  }

  return (
    <div className={`container${focusedVisit ? ' historyPage--visitFocus' : ''}`}>
      <div className="breadcrumbs">
        <Link to={carCardHref}>Карточка авто</Link>
        <span> / </span>
        <span>{visitFocusId ? 'Подробности визита' : 'История автомобиля'}</span>
      </div>
      <div className="row spread gap historyPage__titleBar">
        <div className="serviceHint__pageBlock historyPage__titleBlock">
          <div className="serviceHint__pageBlockRow row gap wrap" style={{ alignItems: 'center' }}>
            {/* Шаг назад по истории (например, в «Клиенты»); при прямом заходе — на карточку авто. */}
            <BackNav fallbackTo={carCardHref} title="Назад" />
            <h1 className="h1">{title}</h1>
          </div>
        </div>
        {!visitFocusId && mode !== 'detailing' && !showNew ? (
          <div className="historyPage__newVisitWrap">
            <button
              className="btn"
              data-variant="primary"
              onClick={() => {
                setOwnerVisitComposeUi(true)
                setShowNew(true)
                setEditingId(null)
                setDraft({
                  title: '',
                  mileageKm: '',
                  price: '',
                  note: '',
                  internalNote: '',
                  nextContactAt: '',
                  services: [],
                  maintenanceServices: [],
                  type: 'visit',
                  allowPublicPhotos: true,
                  ...EMPTY_CARE_DRAFT,
                })
                const next = new URLSearchParams(sp)
                next.set('new', '1')
                next.delete('edit')
                setSp(next, { replace: true })
              }}
            >
              Запись в бортжурнал
            </button>
          </div>
        ) : null}
      </div>

      {focusedVisit ? (
        <VisitDetailsMobile
          back={<BackNav fallbackTo={carCardHref} title="Назад" />}
          event={normalizeCarEventServices(focusedVisit)}
          car={car}
          photos={focusedPhotos}
          mode={mode}
          canEdit={canEditAny(focusedVisit)}
          booking={bookingBusyId === String(focusedVisit.id)}
          onBook={() => void sendServiceBookingRequest(focusedVisit)}
          onEdit={() => openVisitEdit(focusedVisit)}
          onDelete={() => void deleteFocusedVisit()}
          onOpenPhoto={(startIndex) => setPhotoLb({ items: docsToPhotoItems(focusedPhotos), startIndex })}
        />
      ) : null}

      {showHistoryTabs ? (
        <div style={{ marginBlock: '10px 12px' }}>
          <SectionTabs
            tabsId={historyTabsId}
            panelId={historyPanelId}
            label="Фильтр истории"
            tabs={[
              { key: 'all', label: `Все (${events.length})` },
              { key: 'service', label: `От сервиса (${serviceEvents.length})` },
              { key: 'owner', label: `Моя история (${ownerEvents.length})` },
            ]}
            selectedTab={tab}
            onSelect={(key) => {
              setTab(key)
              const next = new URLSearchParams(sp)
              next.set('t', key)
              setSp(next, { replace: true })
            }}
          />
        </div>
      ) : null}

      <div
        className={`historyPage__mainStack${showNew ? ' historyPage__mainStack--formOpen' : ''}`}
      >
      {!visitComposeOnlyUi ? (
      <div
        className="historyPage__listCol"
        ref={historyListTopRef}
        id={showHistoryTabs ? historyPanelId : undefined}
        role={showHistoryTabs ? 'tabpanel' : undefined}
        aria-labelledby={showHistoryTabs ? `${historyTabsId}-tab-${tab}` : undefined}
        tabIndex={showHistoryTabs ? 0 : undefined}
      >
      <div className="list">
        {visibleEvents.map((e, cardIdx) => {
          const { wash: washList, other: detList } = splitWashDetailingServices(e.services)
          const careAdvice = visitFocusId && mergeStoredCareTipsToPlainText(e.careTips)
          const serviceCornerLogoRaw = String(e.detailingLogo || car?.detailingLogo || '').trim()
          const showDetFooter = mode === 'owner' && e.source === 'service' && detForBadge
          const showServiceCornerAvatar =
            e.source === 'service' && (mode !== 'owner' || !detForBadge)
          const serviceDetLabel = String(e.detailingName || '').trim() || 'Сервис'
          const detBrandTarget = showDetFooter ? detailingBrandHref(detForBadge) : null
          const cardInnerLink = Boolean(showDetFooter && detBrandTarget)
          const visitReadonlyCard = Boolean(canOpen(e) && !canEditAny(e))
          const canBookServiceVisit = mode === 'owner' && e.source === 'service' && e.detailingId
          return (
          <Card
            key={e.id}
            id={e.id ? `history-visit-${e.id}` : undefined}
            style={{ zIndex: visibleEvents.length - cardIdx }}
            className={`card pad eventCard--collapsible${canOpen(e) ? ' eventCard--clickable' : ''}${showDetFooter ? ' eventCard--detFooter' : ''}`}
            role={canOpen(e) && !cardInnerLink ? 'region' : undefined}
            tabIndex={canOpen(e) ? 0 : undefined}
            onClick={() => openVisitEdit(e)}
            onKeyDown={(ev) => {
              if (!canOpen(e)) return
              if (ev.key !== 'Enter' && ev.key !== ' ') return
              ev.preventDefault()
              ev.stopPropagation()
              openVisitEdit(e)
            }}
            aria-label={canOpen(e) ? (canEditAny(e) ? 'Визит: открыть редактирование' : 'Визит: открыть просмотр') : undefined}
            title={canOpen(e) ? (canEditAny(e) ? 'Нажмите, чтобы отредактировать' : 'Нажмите, чтобы посмотреть') : undefined}
          >
            <div
              className={`row spread gap eventRow${showServiceCornerAvatar ? ' eventRow--withServiceAvatar' : ''}`}
            >
              <div className="eventMain">
                <div className="eventCard__head">
                  <div className="eventCard__headText">
                    <div className="rowItem__title">{e.title || 'Событие'}</div>
                    <div className="rowItem__meta">
                      <span className="eventMeta__when">{fmtDateTime(e.at)}</span>
                      <span className="eventMeta__sep" aria-hidden="true">
                        {' '}
                        ·{' '}
                      </span>
                      <span className="eventMeta__km">{fmtKm(e.mileageKm)}</span>
                      {e.price ? <span className="eventMeta__price"> · {e.price}</span> : null}
                    </div>
                  </div>
                  {visitFocusId && canEditAny(e) && !showNew ? (
                    <button
                      type="button"
                      className="btn historyDraftEditBtn"
                      data-variant="outline"
                      onClick={(ev) => {
                        ev.stopPropagation()
                        openVisitEdit(e)
                      }}
                    >
                      Править
                    </button>
                  ) : null}
                </div>
                {(() => {
                  const created = e.createdAt ? new Date(e.createdAt).getTime() : 0
                  const updated = e.updatedAt ? new Date(e.updatedAt).getTime() : 0
                  if (!updated || Math.abs(updated - created) < 60_000) return null
                  return (
                    <div className="muted small visitCardEditedAt">
                      Изменён: {fmtDateTime(e.updatedAt)}
                    </div>
                  )
                })()}
                {visitReadonlyCard ? (
                  <div className="visitCardReadonlyRow">
                    <span className="pill visitCardReadonlyPill" data-tone="neutral">
                      Только просмотр
                    </span>
                  </div>
                ) : null}
                {e.source === 'service' && mode !== 'owner' ? (
                  <div className="muted small visitCardServiceNote" style={{ marginTop: 6 }}>
                    {visitReadonlyCard ? (
                      <>Запись сохранена · день визита прошёл, правки недоступны</>
                    ) : (
                      <>Запись из кабинета детейлинга</>
                    )}
                  </div>
                ) : null}
                {Array.isArray(e.maintenanceServices) && e.maintenanceServices.length ? (
                  <div className="rowItem__sub">
                    <span className="eventLabel">ТО:</span> {e.maintenanceServices.join(', ')}
                  </div>
                ) : null}
                {washList.length ? (
                  <div className="rowItem__sub">
                    <span className="eventLabel">Уход:</span> {washList.join(', ')}
                  </div>
                ) : null}
                {detList.length ? (
                  <div className="rowItem__sub">
                    <span className="eventLabel">Детейлинг:</span> {detList.join(', ')}
                  </div>
                ) : null}
                {(() => {
                  const photos = docsForEvent(e.id)
                  /** «Добавить фото» в карточке открывает форму визита — пока визит можно править. */
                  const canPhotoInCard = canEditAny(e)
                  if (!photos.length) {
                    return (
                      <div className="historyCardPhotosEmpty" style={{ marginTop: 10 }}>
                        <div className="muted small">Нет добавленных фотографий.</div>
                        {canPhotoInCard ? (
                          <div className="historyCardAddPhoto" style={{ marginTop: 8 }} onClick={(ev) => ev.stopPropagation()}>
                            <button
                              type="button"
                              className="btn"
                              data-variant="outline"
                              onClick={() => openVisitEdit(e)}
                            >
                              Добавить фото
                            </button>
                          </div>
                        ) : null}
                      </div>
                    )
                  }
                  const displayPhotos = photos.slice(0, 6)
                  const galleryItems = docsToPhotoItems(photos)
                  return (
                    <div className="visitPhotoCards" style={{ marginTop: 10 }}>
                      {displayPhotos.map((d) => {
                        const gi = galleryItems.findIndex((g) => g.id === d.id)
                        return (
                          <HistoryEventDocThumb
                            key={d.id}
                            doc={d}
                            canReplace={canPhotoInCard}
                            onAddPhoto={() => openVisitEdit(e)}
                            openGallery={
                              gi >= 0
                                ? () =>
                                    setPhotoLb({
                                      items: galleryItems.map((x) => ({ url: x.url, title: x.title })),
                                      startIndex: gi,
                                    })
                                : undefined
                            }
                          />
                        )
                      })}
                    </div>
                  )
                })()}
                {String(e.note || '').trim() ? (
                  <div className="note">
                    <span className="eventLabel">{e.source === 'service' ? 'Рекомендации мастера:' : 'Комментарий:'}</span>{' '}
                    {e.note}
                  </div>
                ) : null}
                {careAdvice && careAdvice !== String(e.note || '').trim() ? (
                  <div className="note">
                    <span className="eventLabel">Советы по уходу:</span> {careAdvice}
                  </div>
                ) : null}
                {visitFocusId && e.workItems?.length ? (
                  <div className="rowItem__sub">
                    <span className="eventLabel">Стоимость услуг:</span>{' '}
                    {calcWorkItemsTotal(e.workItems).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽
                  </div>
                ) : null}
                {mode === 'detailing' && e.source === 'service' ? (
                  <div className="historyCrmPrivate">
                    {e.nextContactAt ? (
                      <div>
                        <span className="eventLabel">Следующий контакт:</span> {fmtDate(e.nextContactAt)}
                      </div>
                    ) : null}
                    {String(e.internalNote || '').trim() ? (
                      <div>
                        <span className="eventLabel">Внутренняя заметка:</span> {e.internalNote}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {workOrderEnabled && e.source === 'service' ? (
                  <div
                    className="historyVisitPdfBtn"
                    onClick={(ev) => ev.stopPropagation()}
                    onKeyDown={(ev) => ev.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="btn"
                      data-variant="outline"
                      onClick={(ev) => {
                        ev.stopPropagation()
                        openVisitOrderPrint({
                          event: e,
                          car,
                          detailing,
                        })
                      }}
                      title={`Открыть заказ-наряд ${e.orderNumber || `ЗН-${e.id}`} для печати / сохранения в PDF`}
                    >
                      Распечатать ЗН {e.orderNumber ? `· ${e.orderNumber}` : ''}
                    </button>
                  </div>
                ) : null}
              </div>
              {showServiceCornerAvatar ? (
                <div
                  className="eventCardServiceAvatar"
                  title={serviceDetLabel}
                  aria-label={serviceDetLabel}
                  onClick={(ev) => ev.stopPropagation()}
                  onKeyDown={(ev) => ev.stopPropagation()}
                  role="img"
                >
                  <div className="eventCardServiceAvatar__inner">
                    {serviceCornerLogoRaw ? (
                      <img
                        alt=""
                        src={resolvePublicMediaUrl(serviceCornerLogoRaw)}
                        className="eventCardServiceAvatar__img"
                      />
                    ) : (
                      <DefaultAvatar fallback={serviceDetLabel} alt="" />
                    )}
                  </div>
                </div>
              ) : null}
            </div>
            {showDetFooter ? (
              <div className="eventCardDetBadgeRow">
                {(() => {
                  const detBadgeInner = detForBadge?.logo ? (
                    <img alt="" src={resolvePublicMediaUrl(detForBadge.logo)} />
                  ) : (
                    <DefaultAvatar fallback={detBadgeLabel} alt="" />
                  )
                  const detBadgeNode =
                    detBrandTarget?.kind === 'external' ? (
                      <a
                        className="detBadge detBadge--btn"
                        href={detBrandTarget.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(ev) => ev.stopPropagation()}
                        aria-label={`Сайт сервиса: ${detBadgeLabel}`}
                      >
                        {detBadgeInner}
                      </a>
                    ) : detBrandTarget?.kind === 'app' ? (
                      <Link
                        className="detBadge detBadge--btn"
                        to={detBrandTarget.to}
                        onClick={(ev) => ev.stopPropagation()}
                        aria-label={`Страница сервиса: ${detBadgeLabel}`}
                      >
                        {detBadgeInner}
                      </Link>
                    ) : (
                      <span className="detBadge detBadge--static" title={detBadgeLabel} aria-label={detBadgeLabel}>
                        {detBadgeInner}
                      </span>
                    )
                  return (
                    <>
                      <div className="eventCardDetBadgeRow__service">
                        {detBadgeNode}
                        <div className="eventCardDetBadgeRow__text">
                          <div className="eventCardDetBadgeRow__name">{detBadgeLabel}</div>
                          {(() => {
                            const phone = displayRuPhone(e.detailingPhone || detForBadge?.phone || '')
                            return (
                              <div className="eventCardDetBadgeRow__visit muted small">
                                {phone.display ? (
                                  phone.telHref ? <a href={phone.telHref} onClick={(ev) => ev.stopPropagation()}>{phone.display}</a> : phone.display
                                ) : (
                                  'Телефон не указан'
                                )}
                              </div>
                            )
                          })()}
                        </div>
                      </div>
                      {canBookServiceVisit ? (
                        <button
                          type="button"
                          className="btn eventCardDetBadgeRow__bookBtn"
                          data-variant="primary"
                          disabled={bookingBusyId === String(e.id)}
                          onClick={(ev) => {
                            ev.preventDefault()
                            ev.stopPropagation()
                            void sendServiceBookingRequest(e)
                          }}
                        >
                          {bookingBusyId === String(e.id) ? 'Отправляем...' : 'Записаться'}
                        </button>
                      ) : null}
                    </>
                  )
                })()}
              </div>
            ) : null}
          </Card>
          )
        })}
        {visibleEvents.length === 0 ? (
          <Card className="card pad">
            <div className="muted">{visitFocusId ? 'Визит не найден или недоступен.' : 'Событий пока нет.'}</div>
          </Card>
        ) : null}
      </div>
      </div>
      ) : null}

      {showNew ? (
        <div className="historyPage__formCol">
        <Card className="card pad" ref={formRef}>
          {!visitFocusId && mode === 'detailing' && !visitComposeOnlyUi ? (
            <>
              <p className="muted small historyLastVisitPreviewHead">Последний сохранённый визит по этому авто</p>
              {lastFinalizedDetailingVisit ? (
                <DetailingLastVisitPreview
                  event={lastFinalizedDetailingVisit}
                  docsForEvent={docsForEvent}
                  setPhotoLb={setPhotoLb}
                />
              ) : (
                <p className="muted small historyLastVisitPreviewEmpty">
                  Пока нет сохранённых визитов — этот визит станет первой записью в истории.
                </p>
              )}
              <div className="historyFormDivider topBorder" />
            </>
          ) : null}
            <>
              <h2 className="h2 historyPage__formScrollTarget" ref={formTopRef}>
                {formHeading}
              </h2>
              {readonlyFormNotice ? (
                <div className="visitFormReadonlyNotice muted small" style={{ marginTop: 6 }}>
                  {readonlyFormNotice}
                </div>
              ) : null}
              <div className="formGrid historyFormGrid">
            <VisitFormSection title={'Основное'} />
            {workOrderEnabled ? (
              <Field label="Мастер-приёмщик" insetLabel>
                <Input
                  className="input"
                  maxLength={255}
                  value={draft.masterName}
                  disabled={formLocked}
                  onChange={(e) => setDraft((d) => ({ ...d, masterName: e.target.value }))}
                  onBlur={createBlurFixRuFreeText((next) => setDraft((d) => ({ ...d, masterName: next })))}
                />
              </Field>
            ) : null}
            <div className="field serviceHint__fieldWrap">
              <Field
                label="Заголовок" insetLabel
              >
                <Input
                  className="input"
                  value={draft.title}
                  maxLength={VISIT_TITLE_MAX_LEN}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, title: clampVisitTitleInput(e.target.value) }))
                  }
                  onBlur={createBlurFixRuFreeText((next) =>
                    setDraft((d) => ({ ...d, title: clampVisitTitleInput(next) })),
                  )}
                  disabled={formLocked}
                />
              </Field>
            </div>
            {mode === 'owner' || mode === 'detailing' ? (
              <div className="field">
                <Field label="Дата" insetLabel>
                  <Input
                    className="input"
                    type="date"
                    aria-label="Дата записи"
                    value={draft.visitDate || dateInputFromIso(new Date().toISOString())}
                    max={dateInputFromIso(new Date().toISOString())}
                    min={mode === 'detailing' ? serviceVisitMinDate() : undefined}
                    disabled={formLocked}
                    onChange={(e) => setDraft((d) => ({ ...d, visitDate: e.target.value }))}
                  />
                </Field>
              </div>
            ) : null}
            <div className="field serviceHint__fieldWrap">
              <Field
                label="Пробег (км)" insetLabel
                hint={visitMileageHint(mileageRange)}
              >
                <Input
                  className="input"
                  inputMode="numeric"
                  value={draft.mileageKm}
                  maxLength={7}
                  onChange={(e) =>
                    setDraft((d) => {
                      const nextRaw = normDigits(e.target.value, { maxLen: 7 })
                      const n = nextRaw ? Number(nextRaw) : 0
                      if (Number.isFinite(n) && n > 1000000) return d
                      return { ...d, mileageKm: nextRaw }
                    })
                  }
                  disabled={formLocked}
                />
              </Field>
            </div>
            <div className="field">
              <Field label="Стоимость" insetLabel>
                <Input
                  className="input"
                  aria-label="Стоимость визита"
                  value={draft.price ?? ''}
                  maxLength={100}
                  onChange={(e) => setDraft((d) => ({ ...d, price: e.target.value }))}
                  disabled={formLocked}
                />
              </Field>
            </div>
            {workOrderEnabled ? (
              <Field className="field--full" label="Причина обращения">
                <Textarea
                  className="textarea"
                  rows={2}
                  maxLength={1000}
                  value={draft.reason}
                  disabled={formLocked}
                  onChange={(e) => setDraft((d) => ({ ...d, reason: e.target.value }))}
                  onBlur={createBlurFixRuFreeText((next) => setDraft((d) => ({ ...d, reason: next })))}
                />
              </Field>
            ) : null}
            <VisitFormSection title={'Услуги'} />
            {mode === 'detailing' || mode === 'owner' ? (
              <VisitFormServicesBlock
                fieldLabel=""
                detailing={detailing}
                useFullCatalogFallback={mode === 'owner'}
                services={draft.services}
                maintenanceServices={draft.maintenanceServices}
                onServicesChange={(next) => setDraft((d) => ({ ...d, services: next }))}
                onMaintenanceChange={(next) => setDraft((d) => ({ ...d, maintenanceServices: next }))}
                disabled={formLocked}
              />
            ) : null}
            {workOrderEnabled ? (
              <div className="field field--full">
                <span className="field__label">Выполненные работы (с ценами)</span>
                <WorkItemsEditor
                  items={draft.workItems}
                  disabled={formLocked}
                  onChange={(next) => setDraft((d) => ({ ...d, workItems: next }))}
                />
              </div>
            ) : null}
            {workOrderEnabled ? (
              <div className="field field--full">
                <span className="field__label">Запасные части и материалы</span>
                <PartsItemsEditor
                  items={draft.partsItems}
                  disabled={formLocked}
                  onChange={(next) => setDraft((d) => ({ ...d, partsItems: next }))}
                />
              </div>
            ) : null}
            <VisitFormSection title={'Фото'} />
            {editingId ? (
              <div
                className="field field--full serviceHint__fieldWrap"
                ref={visitPhotosSectionRef}
              >
                {editingPhotos.length ? (
                  <div className="thumbs thumbs--big" style={{ marginTop: 6 }}>
                    {editingPhotos.map((d) => (
                      <EditingVisitPhoto
                        key={d.id}
                        doc={d}
                        editAllowed={editAllowed}
                        canDeleteDoc={
                          editAllowed &&
                          (mode === 'detailing' || carDocDeletableByOwner(d))
                        }
                        onDeleted={() => invalidateRepo()}
                        onDeleteDoc={(docId) => r.deleteDoc(id, docId)}
                      />
                    ))}
                  </div>
                ) : !editAllowed ? (
                  <div className="muted small">Фото нет.</div>
                ) : null}
                {editAllowed && !formLocked ? (
                  <div className="filePick" style={editingPhotos.length ? { marginTop: 10 } : undefined}>
                    <input
                      id={visitPhotosInputId}
                      className="srOnly"
                      type="file"
                      accept="image/*"
                      multiple
                      ref={visitPhotosInputRef}
                      onChange={(e) => {
                        const picked = Array.from(e.target.files || [])
                        e.target.value = ''
                        void ingestPickedVisitPhotos(picked)
                      }}
                      disabled={visitPhotosAddBlocked || visitPhotoBusy}
                    />
                    <button
                      type="button"
                      className="btn filePick__btn"
                      data-variant="outline"
                      onClick={() => visitPhotosInputRef.current?.click?.()}
                      disabled={visitPhotosAddBlocked || visitPhotoBusy}
                    >
                      Добавить фото
                    </button>
                    <span className="filePick__status">
                      {visitPhotoBusy
                        ? 'Сохраняем фото…'
                        : visitPhotosAddBlocked
                          ? `Лимит ${VISIT_MAX_PHOTOS} фото на визит`
                          : visitPhotosRoom < VISIT_MAX_PHOTOS
                            ? `Можно ещё ${visitPhotosRoom} фото`
                            : PHOTO_UPLOAD_EMPTY_THUMB_HINT}
                    </span>
                  </div>
                ) : null}
              </div>
            ) : null}
            {!editingId ? (
              <div
                className="field field--full serviceHint__fieldWrap"
                ref={visitPhotosSectionRef}
              >
                {pendingPhotos.length ? (
                  <div className="thumbs thumbs--big" style={{ marginBottom: 10 }}>
                    {pendingPhotos.map((p) => (
                      <div key={p.id} className="thumbWrap" title={p.file.name}>
                        <span className="thumb photoFrame" style={photoBgStyle(p.preview)}>
                          <img alt={p.file.name || 'Фото'} src={p.preview} />
                        </span>
                        <button
                          type="button"
                          className="thumbX"
                          title="Убрать фото"
                          aria-label="Убрать фото"
                          onClick={() => {
                            URL.revokeObjectURL(p.preview)
                            setPendingPhotos((prev) => prev.filter((x) => x.id !== p.id))
                          }}
                        >
                          <span className="thumbX__icon" aria-hidden="true">
                            ×
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
                <div className="filePick">
                  <input
                    id={visitPhotosInputId}
                    className="srOnly"
                    type="file"
                    accept="image/*"
                    multiple
                    ref={visitPhotosInputRef}
                    onChange={(e) => {
                      const picked = Array.from(e.target.files || [])
                      e.target.value = ''
                      void ingestPickedVisitPhotos(picked)
                    }}
                    disabled={formLocked || pendingPhotos.length >= VISIT_MAX_PHOTOS || visitPhotoBusy}
                  />
                  <button
                    type="button"
                    className="btn filePick__btn"
                    data-variant="outline"
                    onClick={() => visitPhotosInputRef.current?.click?.()}
                    disabled={formLocked || pendingPhotos.length >= VISIT_MAX_PHOTOS || visitPhotoBusy}
                  >
                    Добавить фото
                  </button>
                  <span className="filePick__status">
                    {visitPhotoBusy
                      ? 'Сохраняем фото…'
                      : pendingPhotos.length >= VISIT_MAX_PHOTOS
                        ? `Лимит ${VISIT_MAX_PHOTOS} фото на визит`
                        : pendingPhotos.length
                          ? 'Фото загрузятся после сохранения визита'
                          : PHOTO_UPLOAD_EMPTY_THUMB_HINT}
                  </span>
                </div>
              </div>
            ) : null}
            {mode === 'detailing' && editingId ? (
              <div className="field field--full visitPublicPhotosField">
                {formLocked ? (
                  <p className="muted small" style={{ margin: 0, lineHeight: 1.45 }}>
                    Фото на странице сервиса:{' '}
                    <strong>{editingEvent?.allowPublicPhotos !== false ? 'разрешена' : 'запрещена'}</strong>
                  </p>
                ) : (
                  <>
                    <label className="authConsent visitPublicPhotosConsent" htmlFor={visitPublicConsentId}>
                      <input
                        id={visitPublicConsentId}
                        type="checkbox"
                        className="authConsent__input"
                        checked={Boolean(draft.allowPublicPhotos)}
                        onChange={(e) => setDraft((d) => ({ ...d, allowPublicPhotos: e.target.checked }))}
                      />
                      <span className="authConsent__text">
                        Показывать фото в разделе «Фото работ» на странице сервиса
                      </span>
                    </label>
                  </>
                )}
              </div>
            ) : null}
            {mode === 'detailing' && <VisitFormSection title="Для владельца" />}
            <div className={`field field--full serviceHint__fieldWrap${mode === 'detailing' ? '' : ' visitFormSection'}`}>
              <Field label={mode === 'detailing' ? 'Рекомендации мастера' : 'Комментарий'}>
                <Textarea
                  className="textarea"
                  placeholder={mode === 'detailing' ? undefined : ''}
                  rows={4}
                  maxLength={VISIT_NOTE_MAX_LEN}
                  value={draft.note}
                  onChange={(e) => setDraft((d) => ({ ...d, note: clampVisitNoteInput(e.target.value) }))}
                  onBlur={createBlurFixRuFreeText((next) =>
                    setDraft((d) => ({ ...d, note: clampVisitNoteInput(next) })),
                  )}
                  disabled={formLocked}
                />
              </Field>
            </div>
            {workOrderEnabled ? (
              <div className="field field--full">
                <Field label="Гарантийные обязательства">
                  <Textarea
                    className="textarea"
                    rows={3}
                    maxLength={5000}
                    value={draft.warrantyText}
                    disabled={formLocked}
                    onChange={(e) => setDraft((d) => ({ ...d, warrantyText: e.target.value }))}
                    onBlur={createBlurFixRuFreeText((next) => setDraft((d) => ({ ...d, warrantyText: next })))}
                  />
                </Field>
                {String(detailing?.warrantyText || '').trim() && !String(draft.warrantyText || '').trim() ? (
                  <p className="muted small" style={{ marginTop: 4 }}>
                    Будет использован текст гарантии из настроек сервиса.
                  </p>
                ) : null}
              </div>
            ) : null}
            {mode === 'detailing' ? <VisitFormSection title="Только для сервиса" /> : null}
            {mode === 'detailing' ? (
              <>
                <div className="field field--full">
                  <div className="visitReminderField">
                    <Field label="Напомнить клиенту через">
                      <Input
                        className="input"
                        type="date"
                        value={draft.nextContactAt}
                        disabled={formLocked}
                        onChange={(e) => setDraft((d) => ({ ...d, nextContactAt: e.target.value }))}
                      />
                    </Field>
                    <div className="visitReminderField__quick" aria-label="Быстрый выбор даты напоминания">
                      {[7, 15, 30, 90].map((days) => (
                        <button
                          key={days}
                          type="button"
                          className="btn"
                          data-variant="ghost"
                          disabled={formLocked}
                          onClick={() => setDraft((d) => ({ ...d, nextContactAt: dateInputAfterDays(days) }))}
                        >
                          {days} дн.
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="field field--full">
                  <Field label="Внутренняя заметка">
                    <Textarea
                      className="textarea"
                      rows={3}
                      maxLength={VISIT_INTERNAL_NOTE_MAX_LEN}
                      value={draft.internalNote}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, internalNote: clampVisitInternalNoteInput(e.target.value) }))
                      }
                      onBlur={createBlurFixRuFreeText((next) =>
                        setDraft((d) => ({ ...d, internalNote: clampVisitInternalNoteInput(next) })),
                      )}
                      disabled={formLocked}
                    />
                  </Field>
                  <CharCount length={String(draft.internalNote || '').length} max={VISIT_INTERNAL_NOTE_MAX_LEN} />
                </div>
              </>
            ) : null}
          </div>
          <div className="formActions historyFormActions">
            {mode === 'detailing' && from && !(formLocked && editingId) ? (
              <Button
                className="btn"
                variant="outline"
                type="button"
                onClick={async () => {
                  try {
                    if (editingId && !editAllowed) {
                      alert(visitReadonlyFormNotice(mode, editingEvent) || 'Редактирование недоступно.')
                      return
                    }
                    const nextMileage = Number(String(draft.mileageKm || '0')) || 0
                    const mileageError = visitMileageError(nextMileage, mileageRange)
                    if (mileageError) {
                      alert(mileageError)
                      return
                    }
                    const payload = buildVisitPayload()

                    const evt = editingId
                      ? await r.updateEvent(id, editingId, payload)
                      : await r.addEvent(scope, id, { type: 'visit', ...payload })

                    if (!evt || !evt.id) {
                      alert(editingId ? 'Не удалось сохранить (нет прав).' : 'Не удалось добавить событие.')
                      return
                    }
                    if (!editingId) await uploadPendingPhotos(evt.id)

                    if (typeof r.syncCarWashPhotosFromLatestEvent === 'function') {
                      r.syncCarWashPhotosFromLatestEvent(id, scope)
                    }

                    invalidateRepo()
                    nav(from)
                  } catch (e) {
                    alert(formatHttpErrorMessage(e))
                  }
                }}
              >
                Сохранить и назад
              </Button>
            ) : null}
            <button
                className="btn"
                data-variant="ghost"
                onClick={() => {
                  clearPendingPhotos()
                  setShowNew(false)
                  setEditingId(null)
                  const next = new URLSearchParams(sp)
                  next.delete('new')
                  next.delete('edit')
                  setSp(next, { replace: true })
                }}
              >
                Отмена
              </button>
            {editingId && editingEvent && canEditAny(editingEvent) ? (
              <Button
                className="btn"
                variant="danger"
                type="button"
                disabled={!editAllowed}
                onClick={async () => {
                  if (!editAllowed) {
                    alert(visitReadonlyFormNotice(mode, editingEvent) || 'Удаление недоступно.')
                    return
                  }
                  const ok = confirm('Удалить запись истории?\n\nВосстановить её будет невозможно.')
                  if (!ok) return
                  try {
                    await r.deleteEvent(id, editingId)
                  } catch {
                    alert('Нельзя удалить это событие.')
                    return
                  }
                  setEvents((prev) => prev.filter((x) => String(x.id) !== String(editingId)))
                  invalidateRepo()
                  if (visitFocusId) {
                    nav(carCardHref, { replace: true })
                    return
                  }
                  setShowNew(false)
                  setEditingId(null)
                  const next = new URLSearchParams(sp)
                  next.delete('new')
                  next.delete('edit')
                  if (mode === 'owner') {
                    next.set('t', 'all')
                    setTab('all')
                  }
                  setSp(next, { replace: true })
                }}
              >
                Удалить
              </Button>
            ) : null}
            {!(formLocked && editingId) ? (
            <Button
              className="btn"
              variant="primary"
              disabled={formLocked || visitPhotoBusy}
              onClick={async () => {
                try {
                  if (editingId && !editAllowed) {
                    alert(visitReadonlyFormNotice(mode, editingEvent) || 'Редактирование недоступно.')
                    return
                  }
                  const nextMileage = Number(String(draft.mileageKm || '0')) || 0
                  const mileageError = visitMileageError(nextMileage, mileageRange)
                  if (mileageError) {
                    alert(mileageError)
                    return
                  }
                  if (mode === 'detailing' && isIncompleteServiceVisit(draft)) {
                    alert('Чтобы сохранить визит в истории, укажите заголовок, услугу и пробег.')
                    return
                  }
                  const payload = buildVisitPayload()

                  const evt = editingId
                    ? await r.updateEvent(id, editingId, payload)
                    : await r.addEvent(scope, id, { type: 'visit', ...payload })

                  if (!evt || !evt.id) {
                    alert(editingId ? 'Не удалось сохранить (нет прав).' : 'Не удалось добавить событие.')
                    return
                  }
                  if (!editingId) await uploadPendingPhotos(evt.id)

                  if (typeof r.syncCarWashPhotosFromLatestEvent === 'function') {
                    r.syncCarWashPhotosFromLatestEvent(id, scope)
                  }

                  setEvents((prev) =>
                    Array.isArray(prev)
                      ? prev.map((x) => (String(x.id) === String(evt.id) ? normalizeCarEventServices(evt) : x))
                      : prev,
                  )
                  setDraft({
                    title: '',
                    mileageKm: '',
                    price: '',
                    note: '',
                    internalNote: '',
                    nextContactAt: '',
                    services: [],
                    maintenanceServices: [],
                    type: 'visit',
                    allowPublicPhotos: true,
                    reason: '',
                    specialNotes: '',
                    masterName: '',
                    warrantyText: '',
                    workItems: [],
                    partsItems: [],
                    ...EMPTY_CARE_DRAFT,
                  })
                  invalidateRepo()
                  setRefreshTick((t) => t + 1)
                  setShowNew(false)
                  setEditingId(null)
                  const next = new URLSearchParams(sp)
                  next.delete('new')
                  next.delete('edit')
                  if (mode === 'owner') {
                    next.set('t', 'all')
                    setTab('all')
                  }
                  setSp(next, { replace: true })
                  window.requestAnimationFrame(() => {
                    historyListTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  })
                } catch (e) {
                  alert(formatHttpErrorMessage(e))
                }
              }}
            >
              Сохранить
            </Button>
            ) : null}
          </div>
            </>
        </Card>
        </div>
      ) : null}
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
