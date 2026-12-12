import { Check, ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import DefaultAvatar from './DefaultAvatar.jsx'
import { resolvePublicMediaUrl } from '../lib/mediaUrl.js'
import { fmtDate } from '../lib/format.js'
import { buildCarSubRoutePath } from './carNav.js'
import { calcWorkItemsTotal } from './WorkItemsEditor.jsx'

const PAGE_SIZE = 15
const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2, minimumFractionDigits: 0 })

const sorts = [
  { id: 'date-desc', label: 'Новые', key: 'date', direction: 'descending' },
  { id: 'date-asc', label: 'Старые', key: 'date', direction: 'ascending' },
  { id: 'cost-asc', label: 'Сначала дешевле', key: 'cost', direction: 'ascending' },
  { id: 'cost-desc', label: 'Сначала дороже', key: 'cost', direction: 'descending' },
]

function compareValues(a, b, direction) {
  if (a == null) return b == null ? 0 : 1
  if (b == null) return -1
  return direction === 'ascending' ? a - b : b - a
}

function VisitAuthor({ event, car }) {
  const personal = event.source === 'owner'
  const name = personal ? car.ownerName : event.detailingName?.trim() || 'Детейлинг'
  const image = resolvePublicMediaUrl(personal ? car.ownerGarageAvatar : event.detailingLogo)
  return (
    <span className="carHistoryTable__identity">
      <span className="carPage__historyServiceAvatar">
        {image ? <img src={image} alt="" /> : <DefaultAvatar email={personal ? car.ownerEmail : ''} fallback={name || 'Владелец'} />}
      </span>
      <span>{personal ? 'Мой' : name}{!personal && <Check className="carHistoryTable__studioCheck" size={14} strokeWidth={3} aria-hidden="true" />}</span>
    </span>
  )
}

export function CarHistoryTable({ events, car, fromParam }) {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const searchId = useId()
  const searchInput = useRef(null)
  const searchToggle = useRef(null)

  useEffect(() => {
    if (searchOpen) searchInput.current?.focus()
  }, [searchOpen])

  function closeSearch() {
    setSearchOpen(false)
    if (search) {
      setSearch('')
      setPage(1)
    }
    searchToggle.current?.focus()
  }
  const [sortId, setSortId] = useState(sorts[0].id)
  const sort = sorts.find(option => option.id === sortId) ?? sorts[0]
  const rows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('ru-RU')
    return events
      .map(event => {
        const date = Date.parse(event.at)
        return {
          event,
          title: event.title || 'Визит',
          date: Number.isFinite(date) ? date : null,
          cost: event.workItems?.length ? calcWorkItemsTotal(event.workItems) : null,
        }
      })
      .filter(row => row.title.toLocaleLowerCase('ru-RU').includes(query))
      .sort((a, b) => compareValues(a[sort.key], b[sort.key], sort.direction)
        || compareValues(a.date, b.date, 'descending'))
  }, [events, search, sort])
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const currentPage = Math.min(page, pages)
  const start = (currentPage - 1) * PAGE_SIZE
  const visible = rows.slice(start, start + PAGE_SIZE)

  return (
    <>
      <div className="carPage__historyRow">
        <h2 className="h2 carPage__sectionTitle carPage__sectionTitle--solo">История авто</h2>
        {events.length > 0 && (
          <div className="carHistoryTable__controls">
            <button
              ref={searchToggle}
              type="button"
              className="btn carHistoryTable__searchToggle"
              data-variant={searchOpen ? undefined : 'ghost'}
              aria-expanded={searchOpen}
              aria-controls={searchId}
              aria-label={searchOpen ? 'Закрыть поиск по визитам' : 'Открыть поиск по визитам'}
              onClick={() => searchOpen ? closeSearch() : setSearchOpen(true)}
            >
              {searchOpen ? <X size={14} aria-hidden="true" /> : <Search size={18} aria-hidden="true" />}
            </button>
            <input
              ref={searchInput}
              id={searchId}
              className="input carHistoryTable__search"
              type="search"
              hidden={!searchOpen}
              aria-label="Поиск по названию визита"
              placeholder="Поиск по визитам"
              value={search}
              onChange={event => {
                setSearch(event.target.value)
                setPage(1)
              }}
              onKeyDown={event => {
                if (event.key === 'Escape') {
                  event.preventDefault()
                  closeSearch()
                }
              }}
            />
            <select
              className="input carHistoryTable__sort"
              aria-label="Сортировка визитов"
              value={sortId}
              onChange={event => {
                setSortId(event.target.value)
                setPage(1)
              }}
            >
              {sorts.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </div>
        )}
      </div>
      {events.length === 0 ? (
        <div className="muted carLight__empty">Пока нет записей в истории.</div>
      ) : visible.length === 0 ? (
        <div className="muted carLight__empty" role="status">Визиты не найдены.</div>
      ) : (
        <>
          <table className="carHistoryTable" aria-label="История визитов автомобиля">
            <thead>
              <tr>
                <th scope="col" aria-sort={sort.key === 'date' ? sort.direction : undefined}>Дата</th>
                <th scope="col">Кто добавил</th>
                <th scope="col">Визит</th>
                <th scope="col" aria-sort={sort.key === 'cost' ? sort.direction : undefined} className="carHistoryTable__costHeading">Стоимость услуг</th>
                <th scope="col"><span className="srOnly">Действия</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map(({ event, title, date, cost }) => (
                <tr key={event.id}>
                  <td className="carHistoryTable__date">{date != null ? fmtDate(event.at) : '—'}</td>
                  <td className="carHistoryTable__author" data-label="Кто добавил">
                    <VisitAuthor event={event} car={car} />
                  </td>
                  <td className="carHistoryTable__title">{title}</td>
                  <td className="carHistoryTable__cost" data-label="Стоимость услуг">{cost != null ? money.format(cost) : <span className="muted" title="Стоимость услуг не указана">—</span>}</td>
                  <td className="carHistoryTable__action"><Link className="btn" data-variant="ghost" aria-label={`Подробнее о визите: ${title}`} to={buildCarSubRoutePath(car.id, 'history', fromParam, { visit: String(event.id) })}>Подробнее</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
          <nav className="carHistoryTable__pagination" aria-label="Страницы истории визитов">
            <span className="muted small">{start + 1}–{Math.min(start + PAGE_SIZE, rows.length)} из {rows.length}</span>
            <div className="row gap">
              <button type="button" className="btn carHistoryTable__pageArrow" data-variant="ghost" aria-label="Предыдущая страница" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={20} aria-hidden="true" /></button>
              <span className="small" aria-live="polite" aria-atomic="true">{currentPage} / {pages}</span>
              <button type="button" className="btn carHistoryTable__pageArrow" data-variant="ghost" aria-label="Следующая страница" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}><ChevronRight size={20} aria-hidden="true" /></button>
            </div>
          </nav>
        </>
      )}
    </>
  )
}
