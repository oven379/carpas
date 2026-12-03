import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { fmtDate } from '../lib/format.js'
import { buildCarSubRoutePath } from './carNav.js'
import { calcWorkItemsTotal } from './WorkItemsEditor.jsx'

const PAGE_SIZE = 20
const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2, minimumFractionDigits: 0 })

export function CarHistoryTable({ events, carId, fromParam }) {
  const [page, setPage] = useState(1)
  const pages = Math.max(1, Math.ceil(events.length / PAGE_SIZE))
  const currentPage = Math.min(page, pages)
  const start = (currentPage - 1) * PAGE_SIZE
  const visible = events.slice(start, start + PAGE_SIZE)

  if (!events.length) return <div className="muted carLight__empty">Пока нет записей в истории.</div>

  return (
    <>
      <table className="carHistoryTable" aria-label="История визитов автомобиля">
        <thead>
          <tr><th scope="col">Дата</th><th scope="col">Визит</th><th scope="col" className="carHistoryTable__costHeading">Стоимость услуг</th><th scope="col"><span className="srOnly">Действия</span></th></tr>
        </thead>
        <tbody>
          {visible.map((event) => (
            <tr key={event.id}>
              <td className="carHistoryTable__date">{event.at ? fmtDate(event.at) : '—'}</td>
              <td className="carHistoryTable__title">{event.title || 'Визит'}</td>
              <td className="carHistoryTable__cost" data-label="Стоимость услуг">{event.workItems?.length ? money.format(calcWorkItemsTotal(event.workItems)) : <span className="muted" title="Стоимость услуг не указана">—</span>}</td>
              <td className="carHistoryTable__action"><Link className="btn" data-variant="ghost" aria-label={`Подробнее о визите: ${event.title || 'Визит'}`} to={buildCarSubRoutePath(carId, 'history', fromParam, { visit: String(event.id) })}>Подробнее</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
      <nav className="carHistoryTable__pagination" aria-label="Страницы истории визитов">
        <span className="muted small">{start + 1}–{Math.min(start + PAGE_SIZE, events.length)} из {events.length}</span>
        <div className="row gap">
          <button type="button" className="btn carHistoryTable__pageArrow" data-variant="ghost" aria-label="Предыдущая страница" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={20} aria-hidden="true" /></button>
          <span className="small" aria-live="polite" aria-atomic="true">{currentPage} / {pages}</span>
          <button type="button" className="btn carHistoryTable__pageArrow" data-variant="ghost" aria-label="Следующая страница" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}><ChevronRight size={20} aria-hidden="true" /></button>
        </div>
      </nav>
    </>
  )
}
