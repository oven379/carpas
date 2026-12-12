import { Pencil } from 'lucide-react'
import { useId, useState } from 'react'
import { formatHttpErrorMessage } from '../api/http.js'
import { useRepo } from './useRepo.js'

export function DetailingClientNote({ carId, clientId, client, onSaved }) {
  const repo = useRepo()
  const titleId = useId()
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const note = String(client.note || '').trim()
  const discount = client.discountPercent

  async function save(event) {
    event.preventDefault()
    if (saving || !draft) return
    const savedDiscount = draft.discount === '' ? null : Number(draft.discount)
    setSaving(true)
    setError('')
    try {
      const body = { note: draft.note, discountPercent: savedDiscount }
      const result = clientId
        ? await repo.updateDetailingClient(clientId, body)
        : await repo.updateDetailingClientNote(carId, body)
      onSaved({
        note: String(result.clientNote ?? draft.note).trim(),
        discountPercent: result.discountPercent ?? savedDiscount,
      })
      setDraft(null)
    } catch (e) {
      setError(formatHttpErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="detCrmProfile__clientNote" aria-labelledby={titleId}>
      <div className="detCrmProfile__clientNoteHead">
        <h2 className="detCrmProfile__blockTitle" id={titleId}>Заметка по клиенту</h2>
        {!draft ? (
          <button
            type="button"
            className="btn detCrmProfile__noteEdit"
            data-variant="text"
            aria-label={note || discount != null ? 'Изменить заметку' : 'Добавить заметку'}
            onClick={() => setDraft({ note, discount: discount == null ? '' : String(discount) })}
          >
            <Pencil size={15} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {draft ? (
        <form className="detCrmProfile__clientNoteEditor" onSubmit={save} aria-busy={saving}>
          <input
            type="number"
            className="input detCrmProfile__discountInput"
            value={draft.discount}
            min={0}
            max={100}
            step={1}
            placeholder="Скидка, %"
            aria-label="Скидка в процентах"
            disabled={saving}
            onChange={(event) => setDraft({ ...draft, discount: event.target.value })}
          />
          <textarea
            className="input"
            value={draft.note}
            rows={4}
            maxLength={1000}
            placeholder="Заметка о клиенте"
            aria-label="Заметка о клиенте"
            disabled={saving}
            onChange={(event) => setDraft({ ...draft, note: event.target.value })}
          />
          {error ? <p className="small" role="alert">{error}</p> : null}
          <div className="detCrmProfile__clientNoteActions">
            <span className="muted small">{draft.note.length} / 1000</span>
            <button type="button" className="btn" data-variant="ghost" disabled={saving} onClick={() => {
              setDraft(null)
              setError('')
            }}>
              Отмена
            </button>
            <button type="submit" className="btn" data-variant="primary" disabled={saving}>
              {saving ? 'Сохраняем…' : 'Сохранить'}
            </button>
          </div>
        </form>
      ) : (
        <>
          {discount != null ? (
            <div className="detCrmProfile__discount">
              <span className="detCrmProfile__discountBadge">−{discount}%</span>
              <span className="muted small">постоянная скидка</span>
            </div>
          ) : null}
          <p className={`detCrmProfile__clientNoteText${note ? '' : ' is-empty'}`}>
            {note || 'Постоянная заметка для менеджера: предпочтения, удобное время звонка, важные детали.'}
          </p>
        </>
      )}
    </section>
  )
}
