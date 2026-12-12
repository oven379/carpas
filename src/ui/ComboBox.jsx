import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { DropdownCaretIcon } from './DropdownCaretIcon.jsx'

function norm(s) {
  return String(s || '').trim().toLowerCase()
}

export function ComboBox({
  value,
  onChange,
  options,
  /** Если задано и совпадает с полем (после trim/lower), `options` уже отфильтрованы сервером — не отсекать синонимы вроде «питер» → «Санкт-Петербург». */
  optionsMatchQuery,
  placeholder,
  'aria-label': label,
  'aria-describedby': describedBy,
  disabled,
  onBlur,
  emptyText = 'Ничего не найдено',
  maxItems = 80,
  id,
  className,
  onFocus,
  onKeyDown,
  ...inputProps
}) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const menuId = `${inputId}-options`
  const rootRef = useRef(null)
  const inputRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [activeIdx, setActiveIdx] = useState(-1)

  const query = value ?? ''
  const filtered = useMemo(() => {
    const q = norm(query)
    const arr = Array.isArray(options) ? options : []
    if (!q) return arr.slice(0, maxItems)
    const matchQ = norm(String(optionsMatchQuery ?? ''))
    const trustServer =
      matchQ !== '' && matchQ === q
    if (trustServer) return arr.slice(0, maxItems)
    const starts = []
    const contains = []
    for (const opt of arr) {
      const o = String(opt || '')
      const n = norm(o)
      if (!n) continue
      if (n.startsWith(q)) starts.push(o)
      else if (n.includes(q)) contains.push(o)
      if (starts.length + contains.length >= maxItems) break
    }
    return starts.concat(contains)
  }, [options, optionsMatchQuery, query, maxItems])

  useEffect(() => {
    function onDocDown(e) {
      const el = rootRef.current
      if (!el) return
      if (!el.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDocDown)
    return () => document.removeEventListener('pointerdown', onDocDown)
  }, [])

  function commit(next) {
    onChange?.(next)
    setOpen(false)
    setActiveIdx(-1)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  return (
    <div className="cb" ref={rootRef}>
      <div className="cb__fieldWrap">
        <input
          {...inputProps}
          ref={inputRef}
          id={inputId}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          aria-activedescendant={open && activeIdx >= 0 && activeIdx < filtered.length ? `${menuId}-${activeIdx}` : undefined}
          className={['input cb__input cb__input--withCaret', className].filter(Boolean).join(' ')}
          value={query}
          placeholder={placeholder}
          aria-label={label}
          aria-describedby={describedBy}
          disabled={disabled}
          onFocus={(event) => { setOpen(true); onFocus?.(event) }}
          onBlur={(event) => { setOpen(false); setActiveIdx(-1); onBlur?.(event) }}
          onChange={(e) => {
            onChange?.(e.target.value)
            setOpen(true)
            setActiveIdx(-1)
          }}
          onKeyDown={(e) => {
            onKeyDown?.(e)
            if (e.defaultPrevented) return
            if (e.key === 'Escape' && open) {
              e.preventDefault()
              e.stopPropagation()
              setOpen(false)
              setActiveIdx(-1)
              return
            }
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setOpen(true)
              setActiveIdx((i) => Math.min(filtered.length - 1, i + 1))
              return
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault()
              setOpen(true)
              setActiveIdx((i) => filtered.length ? Math.max(0, i - 1) : -1)
              return
            }
            if (e.key === 'Enter') {
              if (open && activeIdx >= 0 && activeIdx < filtered.length) {
                e.preventDefault()
                commit(filtered[activeIdx])
              }
            }
          }}
        />
        <button
          type="button"
          className="dropdownCaretBtn dropdownCaretBtn--suffix"
          tabIndex={-1}
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          aria-label="Показать или скрыть список"
          title="Список"
          disabled={disabled}
          onMouseDown={(e) => {
            e.preventDefault()
            setOpen((v) => !v)
            requestAnimationFrame(() => inputRef.current?.focus())
          }}
        >
          <DropdownCaretIcon open={open} />
        </button>
      </div>

      {open ? (
        <div className="cb__menu" id={menuId} role="listbox" aria-label={label || placeholder}>
          {filtered.length ? (
            filtered.map((opt, idx) => (
              <button
                key={`${opt}-${idx}`}
                type="button"
                id={`${menuId}-${idx}`}
                role="option"
                aria-selected={value === opt}
                tabIndex={-1}
                className={`cb__item ${idx === activeIdx ? 'is-active' : ''}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseDown={(e) => {
                  e.preventDefault()
                }}
                onClick={() => commit(opt)}
              >
                {opt}
              </button>
            ))
          ) : (
            <div className="cb__empty muted small">{emptyText}</div>
          )}
        </div>
      ) : null}
    </div>
  )
}

