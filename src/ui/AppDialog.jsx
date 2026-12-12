import { forwardRef, useId, useImperativeHandle, useRef } from 'react'
import '../design/app-dialog.css'
import { trapDialogTab } from './useModalFocus.js'

export const AppDialog = forwardRef(function AppDialog(
  { title, closeLabel = 'Закрыть окно', dismissDisabled = false, onClose, className = '', children },
  ref,
) {
  const titleId = useId()
  const dialogRef = useRef(null)
  useImperativeHandle(ref, () => dialogRef.current, [])

  return (
    <dialog
      className={`appDialog ${className}`.trim()}
      ref={dialogRef}
      tabIndex={-1}
      onKeyDown={trapDialogTab}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={event => {
        if (dismissDisabled) event.preventDefault()
      }}
    >
      <div className="appDialog__body">
        <h2 className="h2 appDialog__title" id={titleId}>{title}</h2>
        <button
          type="button"
          className="appDialog__close iconButton"
          aria-label={closeLabel}
          disabled={dismissDisabled}
          onClick={event => event.currentTarget.closest('dialog').close()}
        >×</button>
        {children}
      </div>
    </dialog>
  )
})
