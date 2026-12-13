import { ArrowUpRight, CarFront, ChevronDown, Clock, MapPin, Phone, Share, Navigation } from 'lucide-react'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import { useRepo } from '../useRepo.js'
import { useDetailing } from '../useDetailing.js'
import { BackNav, Card, PageLoadSpinner } from '../components.jsx'
import { PhotoLightbox } from '../PhotoLightbox.jsx'
import { urlsToPhotoItems } from '../../lib/photoGallery.js'
import { displayRuPhone } from '../../lib/format.js'
import { absoluteUrl } from '../../lib/siteOrigin.js'
import { resolvePublicMediaUrl } from '../../lib/mediaUrl.js'
import { Seo } from '../../seo/Seo.jsx'
import NotFoundPage from './NotFoundPage.jsx'
import { truncateMetaDescription } from '../../seo/seoUtils.js'
import { businessTypeLabel, businessTypeSeo } from '../../lib/businessTypes.js'
import { GOALS, reachGoal } from '../../lib/metrika.js'
import { showToast } from '../toast.jsx'
import defaultCover from '../../assets/home-road-banner.webp'
import '../../design/public-detailing.css'

function ensureUrl(raw) {
  const s = String(raw || '').trim()
  if (!s) return ''
  if (/^https?:\/\//i.test(s)) return s
  if (s.startsWith('//')) return `https:${s}`
  return `https://${s}`
}

function socialHref(label, value) {
  const v = String(value || '').trim()
  if (!v) return ''
  if (label === 'Telegram') {
    if (/^https?:\/\//i.test(v)) return v
    const handle = v.startsWith('@') ? v.slice(1) : v
    return `https://t.me/${handle}`
  }
  if (label === 'Instagram') {
    if (/^https?:\/\//i.test(v)) return v
    const handle = v.startsWith('@') ? v.slice(1) : v
    return `https://instagram.com/${handle}`
  }
  return ensureUrl(v)
}

function mediaUrlToOgImage(url) {
  const u = resolvePublicMediaUrl(url)
  if (!u) return undefined
  if (/^https?:\/\//i.test(u)) return u
  return absoluteUrl(u.startsWith('/') ? u : `/${u}`)
}

/** Категория услуг на публичном лендинге: сворачиваемый заголовок.
 *  По умолчанию раскрыта, если услуг немного (≤ порога), и свёрнута, если их много. */
function ServiceCategory({ title, items, collapseThreshold = 6 }) {
  const list = (Array.isArray(items) ? items : []).map((s) => String(s).trim()).filter(Boolean)
  if (!list.length) return null
  const defaultOpen = list.length <= collapseThreshold
  return (
    <details className="detPublicSvcCat" open={defaultOpen}>
      <summary className="detPublicSvcCat__summary">
        <span className="detPublicSvcCat__title">{title}</span>
        <ChevronDown className="svc__chevron" size={18} aria-hidden="true" />
      </summary>
      <div className="row gap wrap detPublicSvcCat__body">
        {list.map((s, i) => (
          <span key={`${i}-${s}`}>{s}</span>
        ))}
      </div>
    </details>
  )
}

export default function PublicDetailingPage() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const loc = useLocation()
  const nav = useNavigate()
  const r = useRepo()
  const { detailingId: sessionDetailingId, mode } = useDetailing()
  const [photoLb, setPhotoLb] = useState(null)
  const [payload, setPayload] = useState(undefined)

  const idNorm = String(id || '').trim()

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!idNorm) {
        setPayload(null)
        return
      }
      try {
        const data = await r.publicDetailingShowcase(idNorm)
        if (!cancelled) setPayload(data || null)
      } catch {
        if (!cancelled) setPayload(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [idNorm, r, r._version])

  const det = payload?.detailing ?? null

  useEffect(() => {
    if (!det) return
    const slug = String(det.publicSlug || '').trim()
    if (!slug || idNorm === slug) return
    if (idNorm === String(det.id)) {
      nav(`/d/${encodeURIComponent(slug)}${loc.search || ''}`, { replace: true })
    }
  }, [det, idNorm, loc.search, nav])

  const slugForCanonical =
    det && String(det.publicSlug || '').trim() ? String(det.publicSlug || '').trim() : idNorm
  const carsCount = typeof payload?.carsCount === 'number' ? payload.carsCount : 0
  const lastWorkPhotos = useMemo(
    () => (Array.isArray(payload?.lastWorkPhotos) ? payload.lastWorkPhotos : []),
    [payload],
  )

  const workGalleryItems = useMemo(
    () => urlsToPhotoItems(lastWorkPhotos, 'Фото работы'),
    [lastWorkPhotos],
  )

  if (!idNorm) return <Navigate to="/" replace />

  if (payload === undefined) {
    return (
      <div className="container muted pageLoadSpinner--centerBlock" style={{ padding: '24px 0' }}>
        <Seo
          title="Страница сервиса · КарПас"
          description="Публичная страница детейлинга или СТО в сервисе КарПас: контакты, услуги, режим работы."
          canonicalPath={`/d/${encodeURIComponent(slugForCanonical)}`}
        />
        <PageLoadSpinner />
      </div>
    )
  }
  if (!det) return <NotFoundPage />

  const devName = String(det.name || 'Сервис').trim()
  const citySeo = String(det.city || '').trim()
  const bizType = det.businessType || 'detailing'
  const seoTitle = `${devName} — услуги и контакты${citySeo ? `, ${citySeo}` : ''} · КарПас`
  const servicesLine = Array.isArray(det.servicesOffered) ? det.servicesOffered.slice(0, 6).join(', ') : ''
  const seoDescRaw =
    String(det.description || '').trim() ||
    [servicesLine && `Услуги: ${servicesLine}.`, `${devName} — ${businessTypeSeo(bizType)} в КарПас.`, citySeo && citySeo].filter(Boolean).join(' ')
  const seoDesc = truncateMetaDescription(seoDescRaw)
  const canonicalPath = `/d/${encodeURIComponent(slugForCanonical)}`
  const ogImage = mediaUrlToOgImage(det.cover)
  const absPage = absoluteUrl(canonicalPath).startsWith('http')
  const hasAddressParts = Boolean(citySeo || String(det.address || '').trim())
  const addressSchema = hasAddressParts
    ? {
        '@type': 'PostalAddress',
        ...(citySeo ? { addressLocality: citySeo } : {}),
        ...(String(det.address || '').trim() ? { streetAddress: String(det.address).trim() } : {}),
      }
    : null
  const jsonLdDet =
    absPage && devName
      ? [
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              {
                '@type': 'ListItem',
                position: 1,
                name: 'КарПас',
                item: absoluteUrl('/'),
              },
              {
                '@type': 'ListItem',
                position: 2,
                name: devName,
                item: absoluteUrl(canonicalPath),
              },
            ],
          },
          {
            '@context': 'https://schema.org',
            '@type': 'AutomotiveBusiness',
            name: devName,
            url: absoluteUrl(canonicalPath),
            ...(addressSchema && (addressSchema.addressLocality || addressSchema.streetAddress)
              ? { address: addressSchema }
              : {}),
          },
        ]
      : null

  const publicCoverUrl = det.cover ? resolvePublicMediaUrl(det.cover) : ""
  const detInitials = devName.split(/[\s-]+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()

  const fromSetup = sp.get('from') === 'setup'
  const isOwnerViewingOwnPage =
    mode === 'detailing' && sessionDetailingId && idNorm && String(sessionDetailingId) === String(det.id)
  const showSetupSuccess = Boolean(fromSetup && isOwnerViewingOwnPage)

  const address = String(det.address || '').trim()
  const hours = String(det.workingHours || '').trim()
  const description = String(det.description || '').trim()
  const mapsHref = address ? `https://yandex.ru/maps/?text=${encodeURIComponent([citySeo, address].filter(Boolean).join(', '))}` : ''
  const { display: phoneDisplay, telHref: phoneTelHref } = displayRuPhone(det.phone)
  const services = Array.isArray(det.servicesOffered) ? det.servicesOffered.map(s => String(s || '').trim()).filter(Boolean) : []
  const customCategories = Array.isArray(det.customServiceCategories)
    ? det.customServiceCategories.filter((c) => Array.isArray(c?.services) && c.services.length > 0)
    : []
  const socials = [
    det.website ? { label: 'Сайт', value: String(det.website || '').trim() } : null,
    det.telegram ? { label: 'Telegram', value: String(det.telegram || '').trim() } : null,
    det.instagram ? { label: 'Instagram', value: String(det.instagram || '').trim() } : null,
  ].filter(item => item?.value)
  const hasContacts = Boolean(address || hours || phoneDisplay || socials.length)
  const hasContent = Boolean(description || services.length || customCategories.length || workGalleryItems.length)
  const trackCall = () => reachGoal(GOALS.partnerPhoneClick)

  async function sharePage() {
    const url = new URL(canonicalPath, window.location.origin).href
    try {
      if (navigator.share) await navigator.share({ title: devName, url })
      else {
        await navigator.clipboard.writeText(url)
        showToast('Ссылка скопирована', 'success')
      }
    } catch (error) {
      if (error.name !== 'AbortError') showToast('Не удалось поделиться ссылкой')
    }
  }

  return (
    <div className="container publicDetailingPage">
      <Seo
        title={seoTitle}
        description={seoDesc}
        canonicalPath={canonicalPath}
        ogImage={ogImage}
        jsonLd={jsonLdDet}
      />
      {showSetupSuccess ? (
        <Card className="card pad" style={{ marginBottom: 16 }}>
          <div className="cardTitle" style={{ marginBottom: 6 }}>
            Публичная страница готова
          </div>
          <p className="muted small" style={{ margin: 0 }}>
            Настройки сохранены. Поделитесь ссылкой на страницу с клиентами.
          </p>
        </Card>
      ) : null}
      <header className="card studioProfile">
        <div className="studioProfile__cover">
          <img className={publicCoverUrl ? undefined : 'studioProfile__defaultCover'} src={publicCoverUrl || defaultCover} alt="" onError={e => {
            if (e.currentTarget.getAttribute('src') !== defaultCover) e.currentTarget.src = defaultCover
          }} />
          <BackNav title="Назад" fallbackTo={isOwnerViewingOwnPage ? '/detailing/landing' : '/'} />
          <div className="studioProfile__carCount" role="img" tabIndex={0} aria-describedby="studio-car-count-hint" aria-label={`Авто на обслуживании: ${carsCount}`}>
            <CarFront size={14} aria-hidden="true" />
            <strong>{carsCount.toLocaleString('ru-RU')}</strong>
          </div>
          <span id="studio-car-count-hint" className="studioProfile__carHint" role="tooltip">
            Автомобилей обслуживаются в этом сервисе
          </span>
        </div>
        <div className="studioProfile__summary">
          <div className="studioProfile__avatar" aria-hidden="true">
            {detInitials}
            {det.logo && <img key={det.logo} src={resolvePublicMediaUrl(det.logo)} alt="" onError={e => { e.currentTarget.hidden = true }} />}
          </div>
          <div className="studioProfile__identity">
            <h1 className="h1">{devName}</h1>
            <div className="studioProfile__meta">
              {[businessTypeLabel(bizType), citySeo].filter(Boolean).join(' · ')}
            </div>
          </div>
          <div className="studioProfile__actions">
            {phoneTelHref && (
              <a className="btn" data-variant="primary" href={phoneTelHref} onClick={trackCall}>
                <Phone size={17} aria-hidden="true" />Позвонить
              </a>
            )}
            {mapsHref && (
              <a className="btn" data-variant={phoneTelHref ? 'secondary' : 'primary'} href={mapsHref} target="_blank" rel="noreferrer">
                <Navigation size={17} aria-hidden="true" />На карте
              </a>
            )}
            <button type="button" className="btn" data-variant="secondary" onClick={sharePage} aria-label="Поделиться" title="Поделиться">
              <Share size={18} aria-hidden="true" />
              {!phoneTelHref && !mapsHref && 'Поделиться'}
            </button>
          </div>
        </div>
      </header>

      <div className={`studioGrid${hasContacts && hasContent ? ' studioGrid--split' : ''}`}>
        {hasContent && (
          <div className="studioGrid__main">
            {workGalleryItems.length > 0 && (
              <section className="card pad">
                <h2 className="h2">Фото работ</h2>
                <div className="studioGallery">
                  {workGalleryItems.map((item, index) => (
                    <button key={item.id} type="button" aria-label={`Открыть фото работы ${index + 1}`}
                      onClick={() => setPhotoLb({ items: workGalleryItems, startIndex: index })}>
                      <img alt="" src={item.url} loading="lazy" />
                    </button>
                  ))}
                </div>
              </section>
            )}
            {description && (
              <section className="card pad">
                <h2 className="h2">О сервисе</h2>
                <p className="studioDescription">{description}</p>
              </section>
            )}
            {(services.length > 0 || customCategories.length > 0) && (
              <section className="card pad">
                <h2 className="h2">Услуги</h2>
                {services.length > 6 ? (
                  <ServiceCategory title="Основные услуги" items={services} />
                ) : services.length > 0 && (
                  <ul className="studioServices">
                    {services.map((service, index) => <li key={index}>{service}</li>)}
                  </ul>
                )}
                {customCategories.map((cat, idx) => (
                  <ServiceCategory key={idx} title={cat.title || 'Другие услуги'} items={cat.services} />
                ))}
              </section>
            )}
          </div>
        )}
        {hasContacts && (
          <section className="card pad studioContacts">
            <h2 className="h2">Контакты</h2>
            {address && (
              <a href={mapsHref} target="_blank" rel="noreferrer">
                <MapPin size={19} aria-hidden="true" />{address}
              </a>
            )}
            {hours && <div><Clock size={19} aria-hidden="true" />{hours}</div>}
            {phoneDisplay && (
              <div>
                <Phone size={19} aria-hidden="true" />
                {phoneTelHref ? <a href={phoneTelHref} onClick={trackCall}>{phoneDisplay}</a> : phoneDisplay}
              </div>
            )}
            {socials.map(({ label, value }) => (
              <a key={label} href={socialHref(label, value)} target="_blank" rel="noreferrer">
                <ArrowUpRight size={19} aria-hidden="true" />{label}
              </a>
            ))}
          </section>
        )}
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
