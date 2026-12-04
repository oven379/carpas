import { forwardRef, useId } from 'react'
import '../design/app-dialog.css'

export const AppDialog = forwardRef(function AppDialog(
  { title, closeLabel = 'Закрыть окно', dismissDisabled = false, onClose, children },
  ref,
) {
  const titleId = useId()

  return (
    <dialog
      className="appDialog"
      ref={ref}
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
          className="appDialog__close"
          aria-label={closeLabel}
          disabled={dismissDisabled}
          onClick={event => event.currentTarget.closest('dialog').close()}
        >×</button>
        {children}
      </div>
    </dialog>
  )
})
