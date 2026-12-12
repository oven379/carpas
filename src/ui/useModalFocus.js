import { useEffect, useRef } from 'react'

const modalStack = []
const focusableSelector = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

function dialogControls(dialog) {
  return [...dialog.querySelectorAll(focusableSelector)].filter(element => {
    if (element.tabIndex < 0 || element.closest('[inert]')) return false
    if (element.closest('details:not([open])') && !element.closest('summary')) return false
    return typeof element.checkVisibility === 'function'
      ? element.checkVisibility()
      : element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden'
  })
}

/** Keep Tab inside both native dialogs and portal sheets, including older WebViews. */
export function trapDialogTab(event, dialog = event.currentTarget) {
  if (event.key !== 'Tab' || event.defaultPrevented) return
  const controls = dialogControls(dialog)
  const first = controls[0]
  const last = controls[controls.length - 1]
  if (!first) { event.preventDefault(); dialog.focus(); return }
  if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
    event.preventDefault(); last.focus()
  } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
    event.preventDefault(); first.focus()
  }
}

/** Keyboard containment and focus restoration for existing portal sheets. Native dialogs use showModal(). */
export function useModalFocus(open, onClose) {
  const dialogRef = useRef(null)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose }, [onClose])

  useEffect(() => {
    if (!open) return undefined
    const dialog = dialogRef.current
    if (!dialog) return undefined
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    modalStack.push(dialog)
    const controls = () => dialogControls(dialog)
    const focusFirst = () => (controls()[0] || dialog).focus()
    const frame = requestAnimationFrame(focusFirst)
    const onKeyDown = event => {
      if (modalStack.at(-1) !== dialog) return
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault()
        closeRef.current?.()
      }
      trapDialogTab(event, dialog)
    }
    const onFocus = event => {
      if (modalStack.at(-1) === dialog && !dialog.contains(event.target)) focusFirst()
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('focusin', onFocus)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('focusin', onFocus)
      const index = modalStack.indexOf(dialog)
      if (index >= 0) modalStack.splice(index, 1)
      document.body.style.overflow = previousOverflow
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [open])
  return dialogRef
}
