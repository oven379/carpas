import { X } from 'lucide-react'
import { useId, useState } from 'react'
import welcomePhoto from '../assets/garage-welcome-mercedes.webp'
import { readLS, writeLS } from '../lib/storage.js'
import '../design/garage-welcome-banner.css'

export default function GarageWelcomeBanner({ ownerKey }) {
  const titleId = useId()
  const storageKey = `garage.welcome.v1.dismissed.${ownerKey}`
  const [dismissed, setDismissed] = useState(() => readLS(storageKey, false) === true)

  if (dismissed) return null

  function dismiss() {
    writeLS(storageKey, true)
    setDismissed(true)
  }

  return (
    <section
      className="garageWelcome"
      aria-labelledby={titleId}
      style={{ '--welcome-image': `url("${welcomePhoto}")` }}
    >
      <div className="garageWelcome__copy">
        <h2 className="garageWelcome__title" id={titleId}>У каждого авто своя история</h2>
        <p className="garageWelcome__description">
          От первого километра до последнего обслуживания. Сохраняйте историю своего автомобиля вместе с Карпас.
        </p>
      </div>
      <button
        type="button"
        className="btn garageWelcome__close"
        aria-label="Закрыть приветственный баннер"
        onClick={dismiss}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </section>
  )
}
