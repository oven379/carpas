import appStoreBadge from '../assets/app-store-badge.png'
import { IOS_APP_URL, androidApkUrl } from '../lib/appLinks.js'
import { GOALS, reachGoal } from '../lib/metrika.js'

/** Значок «Скачать APK для Android» в стиле значка App Store: приложения нет в Google Play, файл с нашего сервера. */
function AndroidApkBadge() {
  return (
    <svg viewBox="0 0 345 100" aria-hidden="true">
      <rect width="345" height="100" rx="14" fill="#000" />
      {/* Голова робота Android (Material Symbols «android», Apache 2.0) */}
      <path
        transform="translate(16 86) scale(0.072)"
        fill="#3ddc84"
        fillRule="evenodd"
        d="M40-240q9-107 65.5-197T256-580l-74-128q-6-9-3-19t13-15q8-5 18-2t16 12l74 128q86-36 180-36t180 36l74-128q6-9 16-12t18 2q10 5 13 15t-3 19l-74 128q94 53 150.5 143T920-240H40Zm240-110q21 0 35.5-14.5T330-400q0-21-14.5-35.5T280-450q-21 0-35.5 14.5T230-400q0 21 14.5 35.5T280-350Zm400 0q21 0 35.5-14.5T730-400q0-21-14.5-35.5T680-450q-21 0-35.5 14.5T630-400q0 21 14.5 35.5T680-350Z"
      />
      <text x="99" y="38" fill="#fff" fontSize="21" fontFamily="-apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif">
        Скачать APK для
      </text>
      <text
        x="96"
        y="83"
        fill="#fff"
        fontSize="47"
        fontWeight="500"
        letterSpacing="-0.5"
        fontFamily="-apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif"
      >
        Android
      </text>
    </svg>
  )
}

export function AppDownload({
  title = 'Мобильное приложение',
  storeBadges = false,
}: {
  title?: string | null
  storeBadges?: boolean
}) {
  return (
    <div className={storeBadges ? 'al-appDl al-appDl--storeBadges' : 'al-appDl'}>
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
          {storeBadges ? (
            <span className="al-appDlBtn__ic">
              <svg viewBox="14 21 2158 618" preserveAspectRatio="none" aria-hidden="true">
                <image href={appStoreBadge} width="2195" height="662" />
              </svg>
            </span>
          ) : (
            <span className="al-appDlBtn__copy">
              <span className="al-appDlBtn__top">Скачать в</span>
              <span className="al-appDlBtn__store">App Store</span>
            </span>
          )}
        </a>
        <a
          className="al-appDlBtn"
          href={androidApkUrl()}
          onClick={() => reachGoal(GOALS.androidApkClick)}
          aria-label="Скачать приложение карпас для Android (APK-файл)"
          title={storeBadges ? 'Скачать APK-файл для Android' : undefined}
        >
          {storeBadges ? (
            <span className="al-appDlBtn__ic">
              <AndroidApkBadge />
            </span>
          ) : (
            <span className="al-appDlBtn__copy">
              <span className="al-appDlBtn__top">Скачать для</span>
              <span className="al-appDlBtn__store">Android · APK</span>
            </span>
          )}
        </a>
      </div>
    </div>
  )
}
