import { cloneElement, forwardRef, isValidElement, useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import Logo from './Logo.jsx'
import { trapDialogTab, useModalFocus } from './useModalFocus.js'
import { useDetailing } from './useDetailing.js'
import { useRepo } from './useRepo.js'
import { getSessionOwner, hasOwnerSession } from './auth.js'
import DefaultAvatar from './DefaultAvatar.jsx'
import { PageLoadSpinner } from './PageLoadSpinner.jsx'
import { useLogout } from './useLogout.js'
import { resolvePublicMediaUrl } from '../lib/mediaUrl.js'
import { getApi } from '../api/index.js'
import { syncNotificationBadge } from '../lib/notificationBadge.js'
import { ComboBox } from './ComboBox.jsx'
import {
  formatPhoneRuInput,
  formatPhoneRuNationalDisplay,
  getPhoneRuNationalDigits,
} from '../lib/format.js'

export { PageLoadSpinner }

export function Button({ variant = 'primary', size = 'md', loading = false, onClick, disabled, type = 'button', className = '', children, ...props }) {
  const lockRef = useRef(false)
  const [pending, setPending] = useState(false)
  const busy = loading || pending
  const handleClick = useCallback((event) => {
    if (disabled || loading || lockRef.current || !onClick) return
    const result = onClick(event)
    if (result != null && typeof result.then === 'function') {
      lockRef.current = true
      setPending(true)
      const finish = () => { lockRef.current = false; setPending(false) }
      // Handle both outcomes without creating a rejected Promise from finally().
      Promise.resolve(result).then(finish, finish)
    }
  }, [onClick, disabled, loading])

  return (
    <button
      type={type}
      data-variant={variant}
      data-size={size}
      className={`btn ${className}`.trim()}
      {...props}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onClick={handleClick}
    >
      <span className="button__label">{children}</span>
      {busy ? <span className="button__spinner" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" opacity=".25" /><path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></span> : null}
    </button>
  )
}

export const Input = forwardRef(function Input({ className = '', ...props }, ref) {
  return <input ref={ref} className={`input ${className}`.trim()} {...props} />
})

export const Select = forwardRef(function Select({ className = '', children, ...props }, ref) {
  return <select ref={ref} className={`input ui-select ${className}`.trim()} {...props}>{children}</select>
})

export function IconButton({ label, children, className = '', variant = 'secondary', ...props }) {
  return <Button variant={variant} className={`ui-icon-button ${className}`.trim()} aria-label={label} title={label} {...props}>{children}</Button>
}

export const Checkbox = forwardRef(function Checkbox({ label, className = '', ...props }, ref) {
  return <label className={`ui-choice ${className}`.trim()}><input ref={ref} className="ui-choice__input" type="checkbox" {...props} /><span className="ui-choice__label">{label}</span></label>
})

export const Radio = forwardRef(function Radio({ label, className = '', ...props }, ref) {
  return <label className={`ui-choice ${className}`.trim()}><input ref={ref} className="ui-choice__input" type="radio" {...props} /><span className="ui-choice__label">{label}</span></label>
})

export const Switch = forwardRef(function Switch({ label, className = '', ...props }, ref) {
  return <label className={`ui-switch ${className}`.trim()}><input ref={ref} className="ui-switch__input" type="checkbox" role="switch" {...props} /><span className="ui-switch__track" aria-hidden="true"><span className="ui-switch__thumb" /></span><span className="ui-switch__label">{label}</span></label>
})

export function Alert({ tone = 'info', title, children, className = '', ...props }) {
  return <div className={`ui-alert ${className}`.trim()} data-tone={tone} role={tone === 'danger' ? 'alert' : 'status'} {...props}>{title ? <strong className="ui-alert__title">{title}</strong> : null}<div className="ui-alert__body">{children}</div></div>
}

export function EmptyState({ title, children, action, className = '' }) {
  return <div className={`ui-empty-state ${className}`.trim()}><h3>{title}</h3>{children ? <p>{children}</p> : null}{action ? <div className="ui-empty-state__action">{action}</div> : null}</div>
}

function PasswordVisibilityEyeIcon() {
  return (
    <svg className="passwordInputWrap__toggleIcon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"
      />
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  )
}

function PasswordVisibilityEyeOffIcon() {
  return (
    <svg className="passwordInputWrap__toggleIcon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"
      />
      <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M1 1l22 22" />
    </svg>
  )
}

/** Поле пароля с кнопкой «глаз»: по умолчанию скрыто (`type=password`), по клику — показ (`text`). Реф — на input. */
export const PasswordInput = forwardRef(function PasswordInput(
  { className = 'input mono', disabled, onChange, onInput, onBlur, onAnimationStart, ...rest },
  ref,
) {
  /** false = пароль скрыт (дефолт для пользователя). */
  const [visible, setVisible] = useState(false)

  return (
    <div className="passwordInputWrap">
      <Input
        ref={ref}
        className={`passwordInputWrap__input${className ? ` ${className}` : ''}`.trim()}
        disabled={disabled}
        onChange={onChange}
        onInput={onInput}
        onBlur={onBlur}
        onAnimationStart={onAnimationStart}
        {...rest}
        type={visible ? 'text' : 'password'}
      />
      <button
        type="button"
        className="passwordInputWrap__toggle"
        disabled={disabled}
        aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'}
        aria-pressed={visible}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setVisible((v) => !v)}
      >
        {visible ? <PasswordVisibilityEyeOffIcon /> : <PasswordVisibilityEyeIcon />}
      </button>
    </div>
  )
})

/** Телефон РФ: «+7» отдельно (обычная яркость), маска цифр — плейсхолдер тусклее. */
export const PhoneRuInput = forwardRef(function PhoneRuInput(
  { value, onChange, onBlur, className = '', id, disabled, autoComplete = 'tel', ...rest },
  ref,
) {
  const nationalDigits = getPhoneRuNationalDigits(value)
  const innerDisplayed = formatPhoneRuNationalDisplay(nationalDigits)

  return (
    <div className={`phoneRuField${className ? ` ${className}` : ''}`}>
      <span className="phoneRuField__cc">+7</span>
      <input
        ref={ref}
        id={id}
        type="tel"
        inputMode="tel"
        disabled={disabled}
        autoComplete={autoComplete}
        className="input phoneRuField__input"
        value={innerDisplayed}
        placeholder="999 999 00 00"
        {...rest}
        onBlur={onBlur}
        onChange={(e) => {
          const nextNational = getPhoneRuNationalDigits(e.target.value)
          if (!nextNational) {
            onChange?.({ target: { value: '' } })
            return
          }
          onChange?.({ target: { value: formatPhoneRuInput(`7${nextNational}`) } })
        }}
      />
    </div>
  )
})

export const Textarea = forwardRef(function Textarea({ className, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={['textarea', 'input', className].filter(Boolean).join(' ')}
      {...props}
    />
  )
})

export { ComboBox }
export { CityComboBox } from './CityComboBox.jsx'
export { DropdownCaretIcon } from './DropdownCaretIcon.jsx'

/** Согласие с политикой и правилами — только на шагах создания аккаунта (регистрация владельца, заявка партнёра). */
export function AuthLegalConsent({ inputId = 'auth-legal-consent', checked, onChange, className = '', style, required, linkTarget }) {
  return (
    <label className={`authConsent field--full ${className}`.trim()} htmlFor={inputId} style={style}>
      <input
        id={inputId}
        type="checkbox"
        className="authConsent__input"
        checked={checked}
        required={required}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="authConsent__text">
        Я принимаю условия{' '}
        <Link className="authConsent__legalLink" to="/terms" target={linkTarget} rel={linkTarget === '_blank' ? 'noopener' : undefined}>
          Пользовательского соглашения
        </Link>{' '}
        и{' '}
        <Link className="authConsent__legalLink" to="/policy" target={linkTarget} rel={linkTarget === '_blank' ? 'noopener' : undefined}>
          Политики конфиденциальности
        </Link>
        , даю согласие на обработку моих персональных данных (имя, телефон, email) для регистрации и работы в сервисе «Карпас»
      </span>
    </label>
  )
}

export function CarDataConsent({ inputId = 'car-data-consent', checked, onChange, className = '', style }) {
  return (
    <label className={`authConsent field--full ${className}`.trim()} htmlFor={inputId} style={style}>
      <input
        id={inputId}
        type="checkbox"
        className="authConsent__input"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="authConsent__text">
        Я даю отдельное согласие на обработку VIN-кода, государственного номера, фотографий автомобиля, пробега, марки, модели, цвета, года выпуска и города для формирования истории обслуживания и передачи выбранному мной детейлинговому центру
      </span>
    </label>
  )
}

export function Field({ label, hint, error, required, id, children, className = '', insetLabel = false }) {
  const generatedId = useId()
  if (!isValidElement(children)) return null
  const controlId = children.props.id || id || `field-${generatedId}`
  const hintId = `${controlId}-hint`
  const errorId = `${controlId}-error`
  const describedBy = [children.props['aria-describedby'], hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined
  const hasNativeLabel = children.type === 'select' || children.type === Select || children.props.type === 'date'
  const embeddedLabel = hasNativeLabel || insetLabel
  const isRequired = required ?? children.props.required
  const control = cloneElement(children, {
    id: controlId,
    required: isRequired,
    'aria-label': children.props['aria-label'] ?? label,
    'aria-describedby': describedBy,
    'aria-invalid': error ? true : children.props['aria-invalid'],
    ...(hasNativeLabel ? {} : { placeholder: children.props.placeholder ?? (insetLabel ? '' : label) }),
  })
  const labelText = <>{label}{isRequired ? <span aria-hidden="true"> *</span> : null}</>

  return (
    <div className={`field ${className}`.trim()}>
      {embeddedLabel ? (
        <label className={`field__native${insetLabel ? ' field__inset' : ''}`} htmlFor={controlId}>
          <span aria-hidden="true">{labelText}</span>
          {control}
        </label>
      ) : <><label className="field__label" htmlFor={controlId}>{labelText}</label>{control}</>}
      {hint ? <span className="field__hint" id={hintId}>{hint}</span> : null}
      {error ? <span className="field__error" id={errorId}>{error}</span> : null}
    </div>
  )
}

export const Card = forwardRef(function Card({ className = '', ...props }, ref) {
  return <div ref={ref} className={`card ${className}`.trim()} {...props} />
})

export function Pill({ children, tone = 'neutral', className = '' }) {
  return (
    <span className={`pill ${className}`.trim()} data-tone={tone}>
      {children}
    </span>
  )
}

function HeroCoverStatIcon({ kind }) {
  if (kind === 'services') {
    return (
      <svg
        className="heroCoverStat__svg"
        viewBox="0 0 24 24"
        width="22"
        height="22"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m14.5 4.5 4.5 4.5a2 2 0 010 2.8l-6.2 6.2a2 2 0 01-2.8 0l-4.5-4.5a2 2 0 010-2.8l6.2-6.2a2 2 0 012.8 0z" />
        <path d="M3 21l3.5-3.5M8 16l-1.5-1.5" />
      </svg>
    )
  }
  /* Заливочный силуэт авто (24dp), контрастнее прежнего однотонного контура */
  return (
    <svg className="heroCoverStat__svg heroCoverStat__svg--glyph" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        fill="currentColor"
        d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16C5.67 16 5 15.33 5 14.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"
      />
    </svg>
  )
}

/**
 * Счётчик на обложке (гараж / детейлинг) или компактно в карточке.
 * `variant="overlay"` — стекло поверх фото; `variant="card"` — на светлом фоне.
 * `layout="inline"` — одна строка (например под заголовком списка).
 * `to` + не `linkDisabled` — ведёт на маршрут (например создание авто), при этом показывается число.
 */
export function HeroCoverStat({
  value,
  label,
  kind = 'car',
  variant = 'overlay',
  layout = 'stack',
  title,
  className = '',
  to,
  linkDisabled = false,
  'aria-label': ariaLabel,
}) {
  const v = value == null ? '—' : String(value)
  const labelStr = label != null && String(label).trim() ? String(label).trim() : ''
  const defaultAria = (title ?? (labelStr ? `${v} ${labelStr}` : `${v}`)).trim()
  const valueWide = v.length >= 3
  const mods = [
    'heroCoverStat',
    variant === 'card' ? 'heroCoverStat--card' : 'heroCoverStat--overlay',
    layout === 'inline' ? 'heroCoverStat--inline' : '',
    !labelStr ? 'heroCoverStat--noLabel' : '',
    to ? 'heroCoverStat--link' : '',
    to && linkDisabled ? 'heroCoverStat--inactive' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  const body = (
    <>
      <span className="heroCoverStat__icon" aria-hidden="true">
        <HeroCoverStatIcon kind={kind} />
      </span>
      <div className="heroCoverStat__body">
        <span className={`heroCoverStat__valueBox${valueWide ? ' heroCoverStat__valueBox--wide' : ''}`}>
          <span className="heroCoverStat__value">{v}</span>
        </span>
        {labelStr ? <span className="heroCoverStat__label">{labelStr}</span> : null}
      </div>
    </>
  )

  if (to && !linkDisabled) {
    const linkAria = ariaLabel ?? (title ? `Добавить автомобиль. ${title}` : 'Добавить автомобиль')
    return (
      <Link to={to} className={mods} aria-label={linkAria} title={title}>
        {body}
      </Link>
    )
  }
  if (to && linkDisabled) {
    const inactiveAria = ariaLabel ?? defaultAria
    return (
      <span className={mods} role="group" aria-label={inactiveAria} title={title}>
        {body}
      </span>
    )
  }
  const aria = ariaLabel ?? defaultAria
  return (
    <div className={mods} role="group" aria-label={aria}>
      {body}
    </div>
  )
}

/** Переход «вперёд»: шеврон вправо (зеркально «Назад»), цвет `var(--open-action)`. `asSpan` — внутри внешнего `<Link>`. */
export function OpenAction({ to, asSpan, className = '', title = 'Открыть', 'aria-label': ariaLabel, ...rest }) {
  const cn = `openAction ${className}`.trim()
  const label = ariaLabel ?? title
  const svg = (
    <svg className="openAction__svg" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 18l6-6-6-6"
      />
    </svg>
  )
  if (asSpan) {
    return (
      <span className={cn} aria-hidden="true" title={title} {...rest}>
        {svg}
      </span>
    )
  }
  return (
    <Link className={cn} to={to} title={title} aria-label={label} {...rest}>
      {svg}
    </Link>
  )
}

/** Назад: шеврон влево. С `to` — `<Link>`; без `to` — шаг по истории. При `idx <= 0` сначала `location.state[stateFromKey]` (безопасный путь), иначе `fallbackTo`. */
export function BackNav({ className = '', title = 'Назад', to, fallbackTo, stateFromKey, linkState }) {
  const navigate = useNavigate()
  const location = useLocation()
  const cn = `backNav ${className}`.trim()
  const svg = (
    <svg className="backNav__svg" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 18l-6-6 6-6"
      />
    </svg>
  )
  if (to) {
    return (
      <Link to={to} state={linkState} className={cn} aria-label={title} title={title}>
        {svg}
      </Link>
    )
  }
  const goBack = () => {
    if (typeof window !== 'undefined') {
      const idx = window.history.state?.idx
      if (typeof idx === 'number' && idx > 0) {
        navigate(-1)
        return
      }
    }
    if (stateFromKey) {
      const raw = location.state?.[stateFromKey]
      const f = typeof raw === 'string' ? raw.trim() : ''
      if (f.startsWith('/') && !f.startsWith('//') && !f.includes('..')) {
        navigate(f)
        return
      }
    }
    if (fallbackTo) {
      navigate(fallbackTo, { replace: true })
      return
    }
    navigate(-1)
  }
  return (
    <button type="button" className={cn} aria-label={title} title={title} onClick={goBack}>
      {svg}
    </button>
  )
}

function BellIcon({ className = 'nav__notifySvg' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"
      />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M10 21h4"
      />
    </svg>
  )
}

function GearIcon({ className = 'nav__notifySvg' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="2" />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
      />
    </svg>
  )
}

/** Выпадающее меню шестерёнки в кабинете детейлинга: вторичные разделы (Компания, Техкарты).
 *  Закрытие по клику вне/Esc обрабатывается в TopNav на обёртке .nav__toolsWrap (чтобы повторный клик по шестерне закрывал меню). */
function PartnerToolsMenu({ open, onClose, onLogout }) {
  const nav = useNavigate()
  if (!open) return null
  const go = (to) => {
    onClose()
    nav(to)
  }
  return (
    <div className="partnerToolsMenu" role="menu">
      <button type="button" className="partnerToolsMenu__item" role="menuitem" onClick={() => go('/detailing/landing')}>
        Компания
      </button>
      <button type="button" className="partnerToolsMenu__item" role="menuitem" onClick={() => go('/detailing/tech-cards')}>
        Техкарты
      </button>
      {onLogout ? (
        <>
          <div className="partnerToolsMenu__sep" />
          <button type="button" className="partnerToolsMenu__item partnerToolsMenu__item--logout" role="menuitem" onClick={() => { onClose(); onLogout() }}>
            Выйти
          </button>
        </>
      ) : null}
    </div>
  )
}

function PartnerActivityOverlay({ open, pendingClaims, unreadNotifications, onClose }) {
  const nav = useNavigate()
  const dialogRef = useModalFocus(open, onClose)

  if (!open) return null

  const go = (to) => {
    onClose()
    nav(to)
  }

  const content = (
    <div ref={dialogRef} tabIndex={-1} className="profileCenter partnerActivity" role="dialog" aria-modal="true" aria-label="Центр активности">
      <div className="profileCenter__sheet partnerActivity__sheet">
        <div className="profileCenter__head">
          <div className="profileCenter__profile">
            <span className="partnerActivity__bell" aria-hidden="true">
              <BellIcon />
            </span>
            <div>
              <h2 className="profileCenter__title">Центр активности</h2>
              <p className="profileCenter__subtitle">
                {pendingClaims || unreadNotifications
                  ? `Заявки: ${pendingClaims || 0} · уведомления: ${unreadNotifications || 0}`
                  : 'Новых событий нет'}
              </p>
            </div>
          </div>
          <button type="button" className="profileCenter__close" onClick={onClose} aria-label="Закрыть">
            ×
          </button>
        </div>

        <div className="profileCenter__list partnerActivity__list" aria-live="polite">
          <button type="button" className="profileCenter__item partnerActivity__item" onClick={() => go('/requests')}>
            <span className="profileCenter__itemTop">
              <span className="notificationsItem__kind">Заявки</span>
              {pendingClaims ? <span className="nav__notifyBadge partnerActivity__rowBadge">{pendingClaims}</span> : null}
            </span>
            <span className="profileCenter__itemTitle">Заявки на привязку авто</span>
            <span className="profileCenter__itemBody">
              Новые запросы владельцев на привязку автомобиля к вашему кабинету.
            </span>
            <span className="profileCenter__itemHint">Открыть заявки</span>
          </button>

          <button type="button" className="profileCenter__item partnerActivity__item" onClick={() => go('/notifications')}>
            <span className="profileCenter__itemTop">
              <span className="notificationsItem__kind">Уведомления</span>
              {unreadNotifications ? (
                <span className="nav__notifyBadge partnerActivity__rowBadge">{unreadNotifications}</span>
              ) : null}
            </span>
            <span className="profileCenter__itemTitle">Уведомления сервиса</span>
            <span className="profileCenter__itemBody">
              Сообщения от админки, статусы отправки пушей и сервисные события.
            </span>
            <span className="profileCenter__itemHint">Открыть уведомления</span>
          </button>
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content
}

export function TopNav() {
  const nav = useNavigate()
  const loc = useLocation()
  const r = useRepo()
  const { detailingId, mode, detailing, owner } = useDetailing()
  const detailingOnboarding =
    mode === 'detailing' && detailing && detailing.profileCompleted === false
  /** Публичные страницы /d/: в шапке «Войти» (прозрачная кнопка с обводкой). */
  const isPublicDetailingPage = /^\/d\/[^/]+\/?$/.test(loc.pathname)
  const isPublicShowcasePage = isPublicDetailingPage
  const isDetailingCabinet = mode === 'detailing' && !isPublicDetailingPage
  const [pendingClaims, setPendingClaims] = useState(0)
  const [notificationsUnread, setNotificationsUnread] = useState(0)
  const profileDialogRef = useRef(null)
  const [partnerActivityOpen, setPartnerActivityOpen] = useState(false)
  const [partnerToolsOpen, setPartnerToolsOpen] = useState(false)
  const partnerToolsWrapRef = useRef(null)
  useEffect(() => {
    if (!partnerToolsOpen) return undefined
    const onDown = (e) => {
      if (partnerToolsWrapRef.current && !partnerToolsWrapRef.current.contains(e.target)) {
        setPartnerToolsOpen(false)
      }
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setPartnerToolsOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [partnerToolsOpen])
  useEffect(() => {
    if (!isDetailingCabinet || !detailingId) {
      setPendingClaims(0)
      return
    }
    let c = false
    const load = async () => {
      try {
        const list = await r.listClaimsForDetailing()
        if (!c && Array.isArray(list)) {
          setPendingClaims(list.filter((x) => x.status === 'pending').length)
        }
      } catch {
        if (!c) setPendingClaims(0)
      }
    }
    void load()
    const pollId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      void load()
    }, 30_000)
    return () => {
      c = true
      window.clearInterval(pollId)
    }
  }, [isDetailingCabinet, detailingId, r, r._version])
  useEffect(() => {
    const canLoad = hasOwnerSession() || mode === 'detailing'
    if (!canLoad || isPublicShowcasePage) {
      setNotificationsUnread(0)
      return
    }
    let cancelled = false
    const load = async () => {
      try {
        const res = await getApi().notificationsUnreadCount()
        if (!cancelled) {
          const count = Number(res?.unread_count || 0)
          setNotificationsUnread(count)
          syncNotificationBadge(count)
        }
      } catch {
        if (!cancelled) setNotificationsUnread(0)
      }
    }
    void load()
    const pollId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      void load()
    }, 30_000)
    return () => {
      cancelled = true
      window.clearInterval(pollId)
    }
  }, [loc.pathname, mode, isPublicShowcasePage])
  const profileOwner = owner || getSessionOwner()
  const ownerName = String(profileOwner?.name || '').trim()
  const ownerEmail = String(profileOwner?.email || '').trim()
  const ownerAvatar = profileOwner?.garageAvatar ? (
    <img alt="" src={resolvePublicMediaUrl(profileOwner.garageAvatar)} className="nav__ownerGarageImg" />
  ) : (
    <DefaultAvatar email={ownerEmail} fallback={ownerName} alt="" className="nav__ownerGarageDefaultImg" />
  )
  const logout = useLogout()
  const partnerActivityCount = Math.max(0, Number(pendingClaims || 0) + Number(notificationsUnread || 0))
  const partnerActivityActive = loc.pathname.startsWith('/requests') || loc.pathname.startsWith('/notifications')
  return (
    <header className="nav container">
      <div className="nav__inner">
        <NavLink end className="nav__brand" to="/" aria-label="КарПас — главная страница сервиса">
          <span className="navBrandLockup">
            <span className="navLogoFrame">
              <Logo size={30} tagline={false} markWrapperClassName="brandLogoMarkAlign" />
            </span>
          </span>
        </NavLink>
        <nav className="nav__links">
          <div className={`nav__linksScroll${isDetailingCabinet ? ' nav__linksScroll--partnerTools' : ''}`}>
            {isDetailingCabinet ? (
              <>
                {!detailingOnboarding ? (
                  <>
                    {loc.pathname.replace(/\/$/, '') !== '/detailing/clients' ? (
                      <NavLink
                        to="/detailing/clients"
                        className="btn nav__clientsLink"
                        data-variant="outline"
                        aria-label="Клиенты"
                        title="Клиенты"
                      >
                        Клиенты
                      </NavLink>
                    ) : null}
                    <button
                      type="button"
                      className={`nav__notifyLink nav__activityButton${partnerActivityActive ? ' is-active' : ''}`}
                      onClick={() => nav('/notifications')}
                      aria-label={`Центр активности${partnerActivityCount ? `: ${partnerActivityCount}` : ''}`}
                      title="Центр активности"
                    >
                      <BellIcon />
                      {partnerActivityCount ? <span className="nav__notifyBadge">{partnerActivityCount > 99 ? '99+' : partnerActivityCount}</span> : null}
                    </button>
                    <div className="nav__toolsWrap" ref={partnerToolsWrapRef}>
                      <button
                        type="button"
                        className={`nav__notifyLink nav__activityButton${partnerToolsOpen || loc.pathname.startsWith('/detailing/landing') || loc.pathname.startsWith('/detailing/tech-cards') ? ' is-active' : ''}`}
                        onClick={() => setPartnerToolsOpen((v) => !v)}
                        aria-label="Меню: компания и техкарты"
                        aria-haspopup="menu"
                        aria-expanded={partnerToolsOpen}
                        title="Компания и техкарты"
                      >
                        <GearIcon />
                      </button>
                      <PartnerToolsMenu
                        open={partnerToolsOpen}
                        onClose={() => setPartnerToolsOpen(false)}
                        onLogout={logout}
                      />
                    </div>
                  </>
                ) : null}
              </>
            ) : null}
          </div>
          <div className="nav__linksPersist">
            {isPublicShowcasePage ? (
              <>
                <Link className="nav__action nav__action--showcaseLogin" to="/auth">
                  Войти
                </Link>
              </>
            ) : (
              <>
                {hasOwnerSession() ? (
                  <>
                    {mode === 'owner' ? (
                      <>
                        <NavLink
                          to="/notifications"
                          className={({ isActive }) =>
                            `nav__notifyLink nav__notifyLink--owner nav__activityButton${isActive ? ' is-active' : ''}`
                          }
                          aria-label={notificationsUnread ? `Уведомления: ${notificationsUnread} непрочитанных` : 'Уведомления'}
                          title="Уведомления"
                        >
                          <BellIcon />
                          {notificationsUnread ? (
                            <span className="nav__notifyBadge" aria-hidden="true">{notificationsUnread > 99 ? '99+' : notificationsUnread}</span>
                          ) : null}
                        </NavLink>
                        <button
                          type="button"
                          className="nav__ownerGarageLink"
                          onClick={(event) => {
                            const dialog = profileDialogRef.current
                            if (!dialog || dialog.open) return
                            const avatar = event.currentTarget.getBoundingClientRect()
                            dialog.style.top = `${avatar.bottom + 8}px`
                            dialog.style.right = `${Math.max(8, document.documentElement.clientWidth - avatar.right)}px`
                            dialog.showModal()
                          }}
                          aria-label="Открыть меню профиля"
                          aria-haspopup="dialog"
                          title="Профиль"
                        >
                          {ownerAvatar}
                        </button>
                      </>
                    ) : null}
                  </>
                ) : null}
              </>
            )}
          </div>
        </nav>
      </div>
      {mode === 'owner' ? (
        <dialog
          ref={profileDialogRef}
          className="navProfileDialog"
          tabIndex={-1}
          onKeyDown={trapDialogTab}
          aria-label="Меню профиля"
          onClick={(event) => {
            if (event.target === event.currentTarget) event.currentTarget.close()
          }}
        >
          <div className="navProfileDialog__actions">
            <div className="navProfileDialog__identity">
              <span className="navProfileDialog__avatar" aria-hidden="true">{ownerAvatar}</span>
              <strong>{ownerName || ownerEmail || 'Личный гараж'}</strong>
            </div>
            <Link
              className="navProfileDialog__item"
              to="/garage/settings"
              onClick={() => profileDialogRef.current?.close()}
            >
              Профиль
            </Link>
            <button
              type="button"
              className="navProfileDialog__item navProfileDialog__item--logout"
              onClick={() => {
                profileDialogRef.current?.close()
                logout()
              }}
            >
              Выйти
            </button>
          </div>
        </dialog>
      ) : null}
      {mode === 'detailing' ? (
        <PartnerActivityOverlay
          open={partnerActivityOpen}
          pendingClaims={pendingClaims}
          unreadNotifications={notificationsUnread}
          onClose={() => setPartnerActivityOpen(false)}
        />
      ) : null}
    </header>
  )
}
