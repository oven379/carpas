import { splitWashDetailingServices } from '../lib/serviceCatalogs.js'
import { mergeStoredCareTipsToPlainText } from '../lib/recommendations.js'
import { resolvePublicMediaUrl } from '../lib/mediaUrl.js'
import { displayRuPhone, fmtDate, fmtKm } from '../lib/format.js'
import { Card } from './components.jsx'
import DefaultAvatar from './DefaultAvatar.jsx'
import '../design/visit-details.css'

const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2, minimumFractionDigits: 0 })

function num(raw) {
  const n = Number(String(raw ?? '').replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : 0
}

/** «132» → «132 ₽»; произвольный текст стоимости оставляем как ввели. */
function priceText(raw) {
  const s = String(raw ?? '').trim()
  return /^\d[\d\s]*([.,]\d+)?$/.test(s) ? money.format(num(s)) : s
}

const workTotal = (it) => num(it.qty) * num(it.price)
const partTotal = (it) => Math.max(0, num(it.qty) * num(it.price) - num(it.discount))

function Labeled({ label, children }) {
  return (
    <div className="visitDetails__labeled">
      <div className="visitDetails__label">{label}</div>
      <div className="visitDetails__value">{children}</div>
    </div>
  )
}

function ItemsTable({ title, items, total, withDiscount }) {
  const sum = items.reduce((s, it) => s + total(it), 0)
  return (
    <Card className="card pad visitDetails__card">
      <h2 className="visitDetails__section">{title}</h2>
      <ul className="visitDetails__items">
        {items.map((it, i) => (
          <li key={it.id || i} className="visitDetails__item">
            <div className="visitDetails__itemHead">
              <span>{it.title || 'Без названия'}</span>
              <strong>{money.format(total(it))}</strong>
            </div>
            <div className="visitDetails__itemMeta">
              {[
                it.number ? `Арт. ${it.number}` : '',
                `${num(it.qty)} × ${money.format(num(it.price))}`,
                withDiscount && num(it.discount) ? `скидка ${money.format(num(it.discount))}` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </li>
        ))}
      </ul>
      <div className="visitDetails__total">
        <span>Итого</span>
        <strong>{money.format(sum)}</strong>
      </div>
    </Card>
  )
}

/**
 * «Подробнее о визите» в мобильной версии — та же раскладка, что экран визита в приложении:
 * заголовок и мета, сервис с записью, услуги, работы и запчасти, фото сеткой, рекомендации, действия.
 */
export function VisitDetailsMobile({ back, event, car, photos, mode, canEdit, booking, onBook, onEdit, onDelete, onOpenPhoto }) {
  const own = event.source === 'owner'
  const { wash, other } = splitWashDetailingServices(event.services)
  const maintenance = Array.isArray(event.maintenanceServices) ? event.maintenanceServices : []
  const works = Array.isArray(event.workItems) ? event.workItems : []
  const parts = Array.isArray(event.partsItems) ? event.partsItems : []
  const care = mergeStoredCareTipsToPlainText(event.careTips)
  const note = String(event.note || '').trim()
  const created = Date.parse(event.createdAt || '')
  const updated = Date.parse(event.updatedAt || '')
  const edited = Number.isFinite(updated) && Number.isFinite(created) && Math.abs(updated - created) >= 60_000 ? event.updatedAt : ''
  const meta = [fmtDate(event.at), event.mileageKm ? fmtKm(event.mileageKm) : '', priceText(event.price)].filter(Boolean).join(' · ')

  const serviceName = String(event.detailingName || car?.detailingName || '').trim() || 'Сервис'
  const serviceLogo = String(event.detailingLogo || car?.detailingLogo || '').trim()
  const phone = displayRuPhone(event.detailingPhone || car?.detailingPhone || '')

  return (
    <div className="visitDetails">
      <div className="visitDetails__head">
        <div className="visitDetails__titleRow">
          {back}
          <h1 className="visitDetails__title">{event.title || 'Визит'}</h1>
        </div>
        <div className="visitDetails__meta">{meta}</div>
        {edited ? <div className="visitDetails__hint">Изменён: {fmtDate(edited)}</div> : null}
        {mode === 'owner' && !own ? <div className="visitDetails__hint">Запись добавлена сервисом — только просмотр.</div> : null}
      </div>

      {mode === 'owner' && !own ? (
        <Card className="card pad visitDetails__card">
          <div className="visitDetails__service">
            <span className="visitDetails__serviceLogo" aria-hidden="true">
              {serviceLogo ? <img alt="" src={resolvePublicMediaUrl(serviceLogo)} /> : <DefaultAvatar fallback={serviceName} alt="" />}
            </span>
            <div className="visitDetails__serviceText">
              <div className="visitDetails__serviceName">{serviceName}</div>
              {phone.display ? (
                phone.telHref ? <a href={phone.telHref}>{phone.display}</a> : <span>{phone.display}</span>
              ) : (
                <span className="muted">Телефон не указан</span>
              )}
            </div>
          </div>
          {event.detailingId ? (
            <button type="button" className="btn visitDetails__wide" data-variant="primary" disabled={booking} onClick={onBook}>
              {booking ? 'Отправляем...' : 'Записаться'}
            </button>
          ) : null}
        </Card>
      ) : null}

      {maintenance.length || wash.length || other.length ? (
        <Card className="card pad visitDetails__card">
          <h2 className="visitDetails__section">Услуги</h2>
          {maintenance.length ? <Labeled label="ТО">{maintenance.join(', ')}</Labeled> : null}
          {wash.length ? <Labeled label="Уход">{wash.join(', ')}</Labeled> : null}
          {other.length ? <Labeled label="Детейлинг">{other.join(', ')}</Labeled> : null}
        </Card>
      ) : null}

      {works.length ? <ItemsTable title="Выполненные работы" items={works} total={workTotal} /> : null}
      {parts.length ? <ItemsTable title="Запчасти и материалы" items={parts} total={partTotal} withDiscount /> : null}

      <Card className="card pad visitDetails__card">
        <h2 className="visitDetails__section">Фото</h2>
        {photos.length ? (
          <div className="visitDetails__photos">
            {photos.map((doc, i) => (
              <button
                key={doc.id}
                type="button"
                className="visitDetails__photo"
                aria-label={`Фото ${i + 1} из ${photos.length}`}
                onClick={() => onOpenPhoto(i)}
              >
                <img alt="" src={resolvePublicMediaUrl(doc.url)} loading="lazy" />
              </button>
            ))}
          </div>
        ) : (
          <p className="muted visitDetails__empty">Нет добавленных фотографий.</p>
        )}
      </Card>

      {note || care || event.masterName || event.warrantyText ? (
        <Card className="card pad visitDetails__card">
          {note ? <Labeled label={own ? 'Комментарий' : 'Рекомендации мастера'}>{note}</Labeled> : null}
          {care ? <Labeled label="Советы по уходу">{care}</Labeled> : null}
          {event.masterName ? <Labeled label="Мастер-приёмщик">{event.masterName}</Labeled> : null}
          {event.warrantyText ? <Labeled label="Гарантия">{event.warrantyText}</Labeled> : null}
        </Card>
      ) : null}

      {canEdit ? (
        <div className="visitDetails__actions">
          <button type="button" className="btn visitDetails__wide" data-variant="primary" onClick={onEdit}>
            Редактировать
          </button>
          <button type="button" className="btn visitDetails__wide" data-variant="danger" onClick={onDelete}>
            Удалить запись
          </button>
        </div>
      ) : null}
    </div>
  )
}
