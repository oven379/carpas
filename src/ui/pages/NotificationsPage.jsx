import { useEffect, useId, useMemo, useState } from 'react'
import { CheckCheck } from 'lucide-react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Seo } from '../../seo/Seo.jsx'
import { getApi } from '../../api/index.js'
import { formatHttpErrorMessage } from '../../api/http.js'
import { fmtDateTime } from '../../lib/format.js'
import { isNativeApp } from '../../lib/nativePlatform.js'
import { maintenanceDisplayStatus } from '../../lib/maintenanceProgress.js'
import { syncNotificationBadge } from '../../lib/notificationBadge.js'
import { hasDetailingSession, hasOwnerSession } from '../auth.js'
import { SectionTabs } from '../SectionTabs.jsx'
import { BackNav, Button, Card, PageLoadSpinner } from '../components.jsx'

function notificationImportance(notification) {
  switch (notification.kind) {
    case 'car_ready':
    case 'owner_booking_request':
    case 'detailing_car_add_request':
      return 'important'
    case 'service_reminder': {
      // Older reminders only include the remaining percentage in their text.
      const legacyPercent = notification.body?.match(/осталось\s+(\d+(?:[.,]\d+)?)\s*%/iu)?.[1]
      const raw = notification.data?.remainingPercent ?? legacyPercent
      const percent = raw == null || raw === '' ? null : Number(String(raw).replace(',', '.'))
      return Number.isFinite(percent) && maintenanceDisplayStatus(percent) === 'red'
        ? 'important'
        : 'medium'
    }
    default:
      return 'medium'
  }
}

function notificationPriority(kind) {
  if (kind === 'owner_booking_request') return 1
  if (kind === 'crm_next_contact') return 2
  return 3
}

function ts(value) {
  const d = value ? new Date(value) : null
  const n = d?.getTime()
  return Number.isFinite(n) ? n : 0
}

function isToday(value) {
  const d = value ? new Date(value) : null
  if (!d || !Number.isFinite(d.getTime())) return false
  const now = new Date()
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
}

function notificationMetaItems(n) {
  const data = n?.data && typeof n.data === 'object' ? n.data : {}
  const items = []
  const requestTypeLabel = String(data.requestTypeLabel || '').trim()
  const ownerName = String(data.ownerName || '').trim()
  const carName = String(data.carName || '').trim()
  const nextContactAt = String(data.nextContactAt || '').trim()
  const isCrmAction = n?.kind === 'crm_next_contact' || n?.kind === 'owner_booking_request'

  if (requestTypeLabel) items.push({ label: 'Тип', value: requestTypeLabel })
  if (ownerName) items.push({ label: 'Клиент', value: ownerName })
  if (carName) items.push({ label: 'Авто', value: carName })
  if (!isCrmAction) {
    const ownerPhone = String(data.ownerPhone || '').trim()
    if (ownerPhone) items.push({ label: 'Телефон', value: ownerPhone })
  }
  if (n?.kind === 'crm_next_contact' && nextContactAt) {
    items.push({ label: 'Дата контакта', value: fmtDateTime(nextContactAt) })
  }

  return items
}

function notificationCallPhone(n) {
  const data = n?.data && typeof n.data === 'object' ? n.data : {}
  if (n?.kind !== 'crm_next_contact' && n?.kind !== 'owner_booking_request') return ''
  return String(data.ownerPhone || '').trim()
}

function notificationActionDetails(n) {
  const data = n?.data && typeof n.data === 'object' ? n.data : {}
  if (n?.kind !== 'crm_next_contact' && n?.kind !== 'owner_booking_request') return null
  const requestTypeLabel = String(data.requestTypeLabel || '').trim()
  const ownerName = String(data.ownerName || '').trim()
  const carName = String(data.carName || '').trim()
  const internalNote = String(
    data.internalNote || data.ownerInternalNote || data.clientNote || data.managerNote || data.note || '',
  ).trim()
  const nextContactAt = String(data.nextContactAt || '').trim()

  return {
    title:
      n.kind === 'owner_booking_request'
        ? 'Запись клиента'
        : requestTypeLabel || 'Время от мастера',
    rows: [
      ownerName ? { label: 'Имя владельца', value: ownerName } : null,
      carName ? { label: 'Автомобиль', value: carName } : null,
      internalNote ? { label: 'Внутренний комментарий', value: internalNote } : null,
      n.kind === 'crm_next_contact' && nextContactAt
        ? { label: 'Дата контакта', value: fmtDateTime(nextContactAt) }
        : null,
    ].filter(Boolean),
  }
}

export default function NotificationsPage() {
  const nav = useNavigate()
  const authed = hasOwnerSession() || hasDetailingSession()
  const [payload, setPayload] = useState({ items: [], unread_count: 0 })
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [tab, setTab] = useState('new')
  const tabsId = useId()
  const panelId = `${tabsId}-panel`

  useEffect(() => {
    if (!authed) {
      setLoading(false)
      return undefined
    }
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setErr('')
      try {
        const data = await getApi().notifications()
        if (!cancelled) {
          const next = data && typeof data === 'object' ? data : { items: [], unread_count: 0 }
          setPayload(next)
          syncNotificationBadge(Number(next.unread_count || 0))
        }
      } catch (e) {
        if (!cancelled) setErr(formatHttpErrorMessage(e, 'Не удалось загрузить уведомления'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [authed])

  const items = useMemo(() => (Array.isArray(payload.items) ? payload.items : []), [payload.items])
  const unread = Number(payload.unread_count || 0)
  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => ts(b.createdAt) - ts(a.createdAt))
  }, [items])
  const newItems = useMemo(() => {
    return sortedItems
      .filter((n) => !n.readAt)
      .sort((a, b) => {
        const p = notificationPriority(a.kind) - notificationPriority(b.kind)
        return p || ts(b.createdAt) - ts(a.createdAt)
      })
  }, [sortedItems])
  const readTodayItems = useMemo(() => {
    return sortedItems.filter((n) => n.readAt && isToday(n.readAt))
  }, [sortedItems])
  const archiveItems = sortedItems
  const visibleItems = tab === 'archive' ? archiveItems : tab === 'read' ? readTodayItems : newItems
  const tabs = [
    { id: 'new', label: 'Новые', count: newItems.length },
    { id: 'read', label: 'Прочитанные', count: readTodayItems.length },
    { id: 'archive', label: 'Архив', count: archiveItems.length },
  ]

  if (!authed) return <Navigate to="/auth" replace />

  const markAll = async () => {
    try {
      await getApi().notificationsMarkAllRead()
    } catch (error) {
      setErr(formatHttpErrorMessage(error, 'Не удалось отметить уведомления прочитанными'))
      return
    }
    setErr('')
    syncNotificationBadge(0)
    setPayload((p) => ({
      ...p,
      unread_count: 0,
      items: (Array.isArray(p.items) ? p.items : []).map((x) => ({ ...x, readAt: x.readAt || new Date().toISOString() })),
    }))
  }

  const markRead = async (id) => {
    const wasUnread = items.some((x) => String(x.id) === String(id) && !x.readAt)
    const nextUnread = wasUnread ? Math.max(0, unread - 1) : unread
    setPayload((p) => ({
      ...p,
      unread_count: wasUnread ? Math.max(0, Number(p.unread_count || 0) - 1) : Number(p.unread_count || 0),
      items: (Array.isArray(p.items) ? p.items : []).map((x) =>
        String(x.id) === String(id) ? { ...x, readAt: x.readAt || new Date().toISOString() } : x,
      ),
    }))
    syncNotificationBadge(nextUnread)
    await getApi().notificationMarkRead(id).catch(() => {})
  }

  const openNotification = async (n) => {
    await markRead(n.id)
    if ((n?.kind === 'crm_next_contact' || n?.kind === 'owner_booking_request') && hasDetailingSession()) {
      const carId = String(n?.data?.carId || '').trim()
      const filter = n?.readAt ? 'all' : 'tasks'
      if (carId) {
        nav(`/detailing/clients?filter=${filter}&id=${encodeURIComponent(carId)}`)
      } else {
        nav(`/detailing/clients?filter=${filter}`)
      }
      return
    }
    // Напоминание о сроке обслуживания; ручное напоминание детейлинга (тот же kind) ведёт на его страницу ниже.
    if (n?.kind === 'service_reminder' && n?.data?.requestType === 'car_maintenance' && hasOwnerSession()) {
      const carId = String(n?.data?.carId || '').trim()
      if (carId) nav(`/car/${encodeURIComponent(carId)}?from=%2Fgarage`)
      return
    }
    if (['service_visit_added', 'owner_booking_request_sent'].includes(n?.kind) && hasOwnerSession()) {
      const carId = String(n?.data?.carId || '').trim()
      const eventId = String(n?.data?.eventId || '').trim()
      if (carId) {
        const suffix = eventId ? `?visit=${encodeURIComponent(eventId)}` : ''
        nav(`/car/${encodeURIComponent(carId)}/history${suffix}`)
      }
      return
    }
    if (n?.kind === 'detailing_car_add_request' && hasOwnerSession()) {
      nav('/requests')
      return
    }
    const detailingId = String(n?.data?.detailingId || '').trim()
    if (!detailingId) return
    if (isNativeApp()) {
      nav('/garage')
      return
    }
    nav(`/d/${encodeURIComponent(detailingId)}`)
  }

  return (
    <main className="container notificationsPage">
      <Seo title="Уведомления · КарПас" description="Внутренние уведомления сервиса КарПас." noindex />
      <div className="row spread gap wrap notificationsPage__head">
        <div className="row gap wrap align-center">
          <BackNav fallbackTo={hasOwnerSession() ? '/garage' : '/detailing'} title="Назад" />
          <div>
            <h1 className="h1" style={{ margin: 0 }}>Уведомления</h1>
          </div>
        </div>
      </div>

      <div className="notificationsPage__filters row gap wrap align-center">
        <SectionTabs
          tabsId={tabsId}
          panelId={panelId}
          label="Фильтр уведомлений"
          tabs={tabs.map(({ id, label, count }) => ({ key: id, label: `${label} (${count})` }))}
          selectedTab={tab}
          onSelect={setTab}
        />
        <Button
          className="btn notificationsPage__markAll"
          variant="ghost"
          aria-label="Отметить все уведомления прочитанными"
          title="Отметить все уведомления прочитанными"
          disabled={!unread || loading}
          onClick={markAll}
        >
          <CheckCheck size={24} aria-hidden="true" />
        </Button>
      </div>

      <div id={panelId} role="tabpanel" aria-labelledby={`${tabsId}-tab-${tab}`} tabIndex={0}>
        {loading ? <PageLoadSpinner label="Загрузка уведомлений..." /> : null}
        {err ? <Card className="pad notificationsPage__state"><p className="adminSupportErr">{err}</p></Card> : null}
        {!loading && !err && visibleItems.length === 0 ? (
          <Card className="pad notificationsPage__state">
            <h2 className="h2">{tab === 'new' ? 'Новых нет' : tab === 'read' ? 'Сегодня пока пусто' : 'Архив пуст'}</h2>
            <p className="muted">
              {tab === 'new'
                ? 'Здесь появятся новые заявки владельцев, рекомендованное время контакта и сервисные уведомления.'
                : tab === 'read'
                  ? 'Здесь будут заявки и уведомления, которые менеджер открыл или закрыл сегодня.'
                  : 'Здесь будет история заявок и уведомлений от последних к более ранним.'}
            </p>
          </Card>
        ) : null}

        <div className="notificationsList">
          {visibleItems.map((n) => {
            const importance = notificationImportance(n)
            const metaItems = notificationMetaItems(n)
            const callPhone = notificationCallPhone(n)
            const actionDetails = notificationActionDetails(n)
            return (
              <Card
                key={n.id}
                className="notificationsItem"
                data-importance={importance}
                onClick={() => void openNotification(n)}
              >
                <div className="notificationsItem__top">
                  <span className="notificationsItem__kind">{importance === 'important' ? 'Важное' : 'Среднее'}</span>
                  <span className="muted small">{fmtDateTime(n.createdAt)}</span>
                </div>
                <h2 className="notificationsItem__title">
                  <button
                    type="button"
                    className="notificationsItem__open"
                    onClick={(event) => {
                      event.stopPropagation()
                      void openNotification(n)
                    }}
                  >
                    {actionDetails?.title || n.title || 'Уведомление'}
                  </button>
                </h2>
                {actionDetails ? (
                  <div className="notificationsItem__details" aria-label="Детали заявки">
                    {actionDetails.rows.map((item) => (
                      <p key={`${item.label}-${item.value}`} className="notificationsItem__detailRow">
                        <span>{item.label}:</span> {item.value}
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="notificationsItem__body">{n.body}</p>
                )}
                {!actionDetails && metaItems.length ? (
                  <div className="notificationsItem__meta" aria-label="Детали уведомления">
                    {metaItems.map((item) => (
                      <span key={`${item.label}-${item.value}`} className="notificationsItem__metaItem">
                        <span>{item.label}:</span> {item.value}
                      </span>
                    ))}
                  </div>
                ) : null}
                {callPhone ? (
                  <a
                    className="link notificationsItem__callBtn"
                    href={`tel:${callPhone.replace(/[^\d+]/g, '')}`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    Позвонить
                  </a>
                ) : null}
              </Card>
            )
          })}
        </div>
      </div>
    </main>
  )
}
