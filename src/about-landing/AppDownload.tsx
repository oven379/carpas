import { IOS_APP_URL, androidApkUrl } from '../lib/appLinks.js'
import { GOALS, reachGoal } from '../lib/metrika.js'

/** Логотип Apple (Simple Icons, CC0). */
function AppleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"
      />
    </svg>
  )
}

/** Голова робота Android (Material Symbols «android», Apache 2.0). */
function AndroidIcon() {
  return (
    <svg viewBox="0 -800 960 640" aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M40-240q9-107 65.5-197T256-580l-74-128q-6-9-3-19t13-15q8-5 18-2t16 12l74 128q86-36 180-36t180 36l74-128q6-9 16-12t18 2q10 5 13 15t-3 19l-74 128q94 53 150.5 143T920-240H40Zm240-110q21 0 35.5-14.5T330-400q0-21-14.5-35.5T280-450q-21 0-35.5 14.5T230-400q0 21 14.5 35.5T280-350Zm400 0q21 0 35.5-14.5T730-400q0-21-14.5-35.5T680-450q-21 0-35.5 14.5T630-400q0 21 14.5 35.5T680-350Z"
      />
    </svg>
  )
}

/**
 * Кнопки скачивания приложения: iOS — App Store, Android — APK с нашего сервера (в Google Play приложения нет).
 * `storeBadges` — серые кнопки в стиле «Войти» (главная); без него — светлые с рамкой.
 */
export function AppDownload({
  title = 'Мобильное приложение',
  storeBadges = false,
  className = '',
}: {
  title?: string | null
  storeBadges?: boolean
  className?: string
}) {
  const classes = ['al-appDl', storeBadges ? 'al-appDl--storeBadges' : '', className].filter(Boolean).join(' ')
  return (
    <div className={classes}>
      {title ? <p className="al-appDl__title">{title}</p> : null}
      <div className="al-appDl__grid">
        <a
          className="al-appDlBtn"
          href={IOS_APP_URL}
          target="_blank"
          rel="noreferrer"
          onClick={() => reachGoal(GOALS.appStoreClick)}
          aria-label="Скачать приложение карпас для iOS в App Store"
        >
          <span className="al-appDlBtn__ic al-appDlBtn__ic--apple">
            <AppleIcon />
          </span>
          <span className="al-appDlBtn__copy">
            <span className="al-appDlBtn__top">Скачать в</span>
            <span className="al-appDlBtn__store">App Store</span>
          </span>
        </a>
        <a
          className="al-appDlBtn"
          href={androidApkUrl()}
          onClick={() => reachGoal(GOALS.androidApkClick)}
          aria-label="Скачать приложение карпас для Android (APK-файл)"
          title="Скачать APK-файл для Android"
        >
          <span className="al-appDlBtn__ic al-appDlBtn__ic--android">
            <AndroidIcon />
          </span>
          <span className="al-appDlBtn__copy">
            <span className="al-appDlBtn__top">Скачать APK</span>
            <span className="al-appDlBtn__store">Android</span>
          </span>
        </a>
      </div>
    </div>
  )
}
