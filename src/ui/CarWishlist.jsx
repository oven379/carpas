import { useEffect, useRef, useState } from 'react'
import { Check, Plus } from 'lucide-react'
import { AppDialog } from './AppDialog.jsx'
import { Button, Card, Field, Input } from './components.jsx'
import { useRepo } from './useRepo.js'
import carTop from '../assets/wishlist-car-top.svg'
import '../design/car-wishlist.css'

const zones = {
  engine: 'Под капотом',
  front: 'Передняя часть',
  rear: 'Задняя часть',
  left: 'Левая сторона',
  right: 'Правая сторона',
  roof: 'Крыша',
  cabin: 'Салон',
  wheels: 'Колёса и тормоза',
  whole: 'Весь автомобиль',
  other: 'Другое',
}

const zoneShapes = {
  whole: 'M133 279 Q154 215 198 202 L369 201 L420 205 Q436 175 457 177 L436 205 L702 204 Q766 183 835 206 Q890 219 925 236 Q959 291 958 359 Q956 443 925 494 Q880 518 814 527 L434 520 L454 546 Q438 548 418 520 L200 527 Q160 512 130 442 Z',
  front: 'M133 280 Q148 235 173 213 L218 202 Q165 222 145 284 L145 433 Q166 491 220 522 L179 511 Q150 496 130 442 Z',
  engine: 'M155 367 Q155 325 164 280 Q183 250 205 240 Q280 224 365 223 L386 235 Q364 281 365 360 Q364 425 386 488 L365 499 Q269 494 205 480 Q173 465 163 436 Q155 402 155 367 Z',
  rear: 'M846 264 L865 253 Q904 254 922 262 Q945 300 945 361 Q944 420 922 466 Q892 476 865 477 L846 464 Q857 409 851 361 Q855 304 846 264 Z',
  left: 'M398 506 Q475 473 553 470 Q690 464 770 481 L748 510 Q700 523 584 519 L434 518 L454 546 Q437 544 419 519 L391 519 Z',
  right: 'M391 204 L418 205 Q438 177 457 177 L434 205 L579 204 Q694 204 748 212 L772 247 Q690 261 554 254 Q475 252 398 222 Z',
  roof: 'M502 257 Q606 277 742 278 L742 449 Q616 444 500 456 Q485 359 502 257 Z',
  cabin: 'M399 235 Q500 268 623 268 L744 269 Q750 263 764 263 L839 263 Q854 262 852 360 Q854 465 839 466 L759 466 Q742 468 740 458 L629 458 Q509 455 398 488 Q377 431 379 362 Q379 294 399 235 Z',
  wheels: 'M205 198 Q252 184 337 193 L343 202 L205 207 Z M199 516 L343 518 L338 527 Q249 532 199 523 Z M705 206 Q741 193 798 198 L828 204 L828 213 Z M698 514 L824 514 L814 524 Q755 536 711 523 Z',
}

function CarScheme({ zone }) {
  return (
    <svg
      className="carWishlist__scheme"
      viewBox="112 164 864 396"
      role="img"
      aria-label={zone ? 'Схема автомобиля сверху: ' + zones[zone] : 'Схема автомобиля сверху'}
    >
      {zoneShapes[zone] && <path className="carWishlist__highlight" d={zoneShapes[zone]} />}
      <image className="carWishlist__drawing" href={carTop} width="1068" height="590" />
    </svg>
  )
}

export default function CarWishlist({ carId }) {
  const repo = useRepo()
  const addButton = useRef(null)
  const titleInput = useRef(null)
  const dialog = useRef(null)
  const [items, setItems] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [hovered, setHovered] = useState(null)
  const [undo, setUndo] = useState(null)

  useEffect(() => {
    let current = true
    repo.listCarWishlist(carId).then(({ items }) => {
      if (current) setItems(items)
    }).catch(() => {
      if (current) setLoadError(true)
    })
    return () => { current = false }
  }, [repo, carId, attempt])

  const formOpen = draft !== null
  useEffect(() => {
    if (!formOpen) return
    const modal = dialog.current
    if (!modal.open) modal.showModal()
    titleInput.current?.focus({ preventScroll: true })
  }, [formOpen])

  const active = items?.filter(item => !item.completed) ?? []
  const zone = items?.find(item => item.id === hovered)?.zone

  function resetForm() {
    setDraft(null)
    setError('')
    addButton.current?.focus()
  }

  async function save(event) {
    event.preventDefault()
    if (busy) return
    const title = draft.title.trim()
    if (!title) {
      setError('Введите название работы.')
      titleInput.current?.focus()
      return
    }
    setBusy(true)
    setError('')
    try {
      const item = await repo.createCarWishlist(carId, { ...draft, title })
      setItems(previous => [item, ...previous])
      dialog.current?.close()
    } catch (failure) {
      setError(failure.message || 'Не удалось сохранить план.')
    } finally {
      setBusy(false)
    }
  }

  async function complete(item) {
    if (busy) return
    const restoreFocus = document.activeElement?.dataset.wishlistCompletion === item.id
    setBusy(true)
    setError('')
    try {
      await repo.completeCarWishlist(carId, item.id)
      setItems(previous => previous.filter(row => row.id !== item.id))
      setUndo(item)
      setHovered(null)
      if (restoreFocus) addButton.current?.focus()
    } catch (failure) {
      setError(failure.message || 'Не удалось обновить план.')
    } finally {
      setBusy(false)
    }
  }

  async function undoCompletion() {
    if (busy || !undo) return
    const { title, zone, note } = undo
    setBusy(true)
    setError('')
    try {
      const restored = await repo.createCarWishlist(carId, { title, zone, note })
      setItems(previous => [restored, ...previous])
      setUndo(null)
      addButton.current?.focus()
    } catch (failure) {
      setError(failure.message || 'Не удалось вернуть план.')
    } finally {
      setBusy(false)
    }
  }

  function renderPlan(item) {
    return (
      <li key={item.id} className="carWishlist__row"
        onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(item.id) }}
        onPointerLeave={() => setHovered(null)}>
        <label className="carWishlist__completion">
          <input type="checkbox" checked={false} aria-disabled={busy}
            data-wishlist-completion={item.id}
            aria-label={'Выполнить: ' + item.title}
            onChange={() => complete(item)} />
          <span aria-hidden="true"><Check size={14} /></span>
        </label>
        <div className="carWishlist__plan">
          <strong>{item.title}</strong>
          <span className="small muted">{zones[item.zone]}{item.note ? ' · ' + item.note : ''}</span>
        </div>
      </li>
    )
  }

  return (
    <Card className="card pad carWishlist">
      <div className="carWishlist__map">
        <CarScheme zone={zone} />
        <div className="carWishlist__zone muted small" aria-live="polite">{zones[zone]}</div>
        <Button ref={addButton} className="carWishlist__add" disabled={!items} aria-label="Запланировать" aria-haspopup="dialog" onClick={() => {
          if (busy || formOpen) return
          setError('')
          setDraft({ title: '', zone: '', note: '' })
        }}>
          <Plus size={18} aria-hidden="true" />
          <span className="carWishlist__addLabel">Запланировать</span>
        </Button>
      </div>
      <AppDialog ref={dialog} title="Запланировать работу" dismissDisabled={busy} onClose={resetForm}>
        {draft && <form className="carWishlist__form" onSubmit={save}>
          <Field label="Название работы" insetLabel>
            <Input ref={titleInput} className="input" required maxLength={120} value={draft.title}
              onChange={event => setDraft({ ...draft, title: event.target.value })} />
          </Field>
          <label className="carWishlist__field">
            Зона автомобиля
            <select className="input" required value={draft.zone}
              onChange={event => setDraft({ ...draft, zone: event.target.value })}>
              <option value="" disabled>Выберите зону</option>
              {Object.entries(zones).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label className="carWishlist__field">
            Комментарий (необязательно)
            <textarea className="input" rows={2} maxLength={500} value={draft.note}
              onChange={event => setDraft({ ...draft, note: event.target.value })} />
          </label>
          {error && <p role="alert" className="carWishlist__error small">{error}</p>}
          <div className="formActions">
            <Button variant="ghost" disabled={busy} onClick={() => dialog.current?.close()}>Отмена</Button>
            <Button type="submit" disabled={busy}>Сохранить</Button>
          </div>
        </form>}
      </AppDialog>
      {!formOpen && error && <p role="alert" className="carWishlist__error small">{error}</p>}
      {loadError && (
        <div className="carWishlist__feedback">
          <span role="alert">Не удалось загрузить планы.</span>
          <Button variant="ghost" onClick={() => { setLoadError(false); setAttempt(value => value + 1) }}>Повторить</Button>
        </div>
      )}
      {!items && !loadError && <p className="muted" role="status">Загружаем планы…</p>}
      {items && active.length === 0 && <p className="muted">Пока нет запланированных работ.</p>}
      {active.length > 0 && <ul className="carWishlist__list" aria-label="Запланированные работы">{active.map(renderPlan)}</ul>}
      {undo && (
        <div className="carWishlist__feedback">
          <span role="status">Работа отмечена выполненной</span>
          <button type="button" className="carWishlist__undo" disabled={busy} onClick={undoCompletion}>Отменить</button>
        </div>
      )}
    </Card>
  )
}
