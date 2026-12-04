import { Share } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { invalidateRepo, useRepo } from './useRepo.js'
import { useAsyncActionLock } from './useAsyncActionLock.js'
import { showToast } from './toast.jsx'
import { absoluteUrl } from '../lib/siteOrigin.js'
import { shareEligibilityHint } from '../lib/shareEligibility.js'

/**
 * Кнопка «Поделиться» в шапке карточки владельца: публичная ссылка /share/:token на историю.
 * Доступность определяет бэкенд (6 своих визитов или 3 месяца ведения истории).
 */
export function OwnerShareButton({ carId }) {
  const r = useRepo()
  const lock = useAsyncActionLock()
  const dialog = useRef(null)
  const [state, setState] = useState({ loading: false, error: false, eligibility: null, share: null })

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: false }))
    try {
      const [eligibility, shares] = await Promise.all([r.getShareEligibility(carId), r.listShares(carId)])
      const share = Array.isArray(shares) ? shares.find((s) => !s.revokedAt) || null : null
      setState({ loading: false, error: false, eligibility, share })
    } catch {
      setState({ loading: false, error: true, eligibility: null, share: null })
    }
  }, [r, carId])

  const open = () => {
    dialog.current?.showModal()
    void load()
  }

  const { loading, error, eligibility, share } = state
  const url = share ? absoluteUrl(`/share/${share.token}`) : ''

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text)
      showToast('Ссылка скопирована', 'success')
    } catch {
      window.prompt('Скопируйте ссылку', text)
    }
  }

  function onShare() {
    void lock.run(async () => {
      try {
        const next = share || (await r.createShare(carId))
        invalidateRepo()
        setState((s) => ({ ...s, share: next }))
        await copy(absoluteUrl(`/share/${next.token}`))
      } catch {
        showToast('Не получилось создать ссылку. Попробуйте ещё раз.')
      }
    })
  }

  function onRevoke() {
    void lock.run(async () => {
      try {
        await r.revokeShare(share.token)
        invalidateRepo()
        setState((s) => ({ ...s, share: null }))
        showToast('Ссылка отключена', 'success')
      } catch {
        showToast('Не получилось отключить ссылку. Попробуйте ещё раз.')
      }
    })
  }

  return (
    <>
      <button type="button" className="btn carPage__shareBtn" data-variant="ghost" aria-label="Поделиться историей автомобиля" aria-haspopup="dialog" title="Поделиться" onClick={open}>
        <Share size={20} aria-hidden="true" />
      </button>
      <dialog className="carMaintenanceDialog" ref={dialog} aria-labelledby={`share-title-${carId}`}>
        <div className="carMaintenanceDialog__body">
          <div className="row spread gap">
            <h2 className="h2" id={`share-title-${carId}`}>Поделиться историей</h2>
            <button type="button" className="carMaintenanceDialog__close" aria-label="Закрыть" onClick={() => dialog.current?.close()}>×</button>
          </div>
          {loading ? <p className="muted small" role="status">Проверяем доступность ссылки…</p> : error ? (
            <div className="row gap wrap" role="status">
              <span className="muted small">Не получилось загрузить данные.</span>
              <button type="button" className="link" onClick={load}>Попробовать снова</button>
            </div>
          ) : eligibility?.eligible ? (
            <>
              <p className="muted small">
                Ссылка откроет историю автомобиля любому, у кого она есть, например покупателю: даты, пробег, работы и фото.
                VIN, госномер и контакты остаются скрытыми. Отключить ссылку можно в любой момент.
              </p>
              {share ? <p className="muted small mono" style={{ wordBreak: 'break-all' }}>{url}</p> : null}
              <div className="formActions">
                {share ? <button type="button" className="btn" data-variant="ghost" disabled={lock.pending} onClick={onRevoke}>Отключить ссылку</button> : null}
                <button type="button" className="btn" data-variant="primary" disabled={lock.pending} onClick={onShare}>
                  {share ? 'Скопировать ссылку' : 'Создать и скопировать ссылку'}
                </button>
              </div>
            </>
          ) : eligibility ? (
            <p className="muted small">{shareEligibilityHint(eligibility)}</p>
          ) : null}
        </div>
      </dialog>
    </>
  )
}
