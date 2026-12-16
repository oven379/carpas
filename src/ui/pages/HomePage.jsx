import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useInView } from 'framer-motion'
import { CarFront, ChevronDown, Heart, Layers, ShieldCheck, Users, Wrench } from 'lucide-react'
import { Seo } from '../../seo/Seo.jsx'
import { HOME_KEYWORDS, HOME_META_DESCRIPTION, HOME_TITLE } from '../../seo/seoConstants.js'
import { buildHomePageJsonLd } from '../../seo/homePageJsonLd.js'
import { hasDetailingSession, hasOwnerSession } from '../auth.js'
import { SUPPORT_LINK_HREF } from '../supportConfig.js'
import { finishLogout, LOGOUT_STATE_KEY } from '../useLogout.js'
import { detailingOnboardingPending, useDetailing } from '../useDetailing.js'
import { LandingNav } from '../../about-landing/LandingNav.tsx'
import { LandingFooter } from '../../about-landing/LandingFooter.tsx'
import { AppDownload } from '../../about-landing/AppDownload.tsx'
import { HomeHero } from '../../about-landing/HomeHero.jsx'
import { HomeFeatureShowcase } from '../../about-landing/HomeFeatureShowcase.jsx'
import { HomeProcess } from '../../about-landing/HomeProcess.jsx'
import roadPhoto from '../../assets/home-road-honda.webp'
import '../../about-landing/AboutLanding.css'
import '../../design/home-reference.css'
import '../../design/home-sections.css'

const HOME_SECTIONS = [
  { id: 'features', label: 'Возможности' },
  { id: 'how-it-works', label: 'Как это работает' },
  { id: 'faq', label: 'FAQ' },
]

const HOME_FAQ = [
  {
    question: 'Что такое КарПас?',
    answer: 'Это цифровая история автомобиля, которую ведут владелец и сервисы. Владельцу КарПас помогает сохранять историю своей машины, а детейлингу и СТО — вести базу клиентов и автомобилей, фиксировать работы с фотографиями и оставаться на связи после обслуживания.',
  },
  {
    question: 'Что можно хранить в истории автомобиля?',
    answer: 'В карточке автомобиля можно хранить VIN, госномер, пробег, историю обслуживания, фотографии и документы. Записи владельца и подключённых сервисов отображаются отдельно: видно, кто добавил каждую из них.',
  },
  {
    question: 'Откуда берутся данные?',
    answer: 'Владелец сам добавляет сведения об автомобиле и визитах. Подключённые к КарПас сервисы могут добавлять свои записи о работах и фотоотчёты.',
  },
  {
    question: 'Можно ли пользоваться КарПас без подключённого сервиса?',
    answer: 'Да. Вы можете вести историю сами и добавлять записи после каждого обслуживания. Если ваш сервис подключится позже, его визиты появятся в той же истории.',
  },
  {
    question: 'Что КарПас даёт детейлингу или СТО?',
    answer: 'Базу автомобилей и клиентов, историю визитов, фотоотчёты, напоминания о следующем контакте и публичную страницу компании. КарПас можно использовать самостоятельно или вместе с вашей CRM.',
  },
  {
    question: 'Кто может видеть мои данные?',
    answer: 'История автомобиля доступна в вашем аккаунте. Если вы поделитесь публичной ссылкой, по ней будут видны ваши записи и прикреплённые к ним документы. Визиты сервиса отображаются в личной истории.',
  },
]

const AUDIENCE_CARDS = [
  {
    icon: CarFront,
    title: 'Владельцам авто',
    text: 'Цифровой бортовой журнал: история обслуживания, фотографии, документы и важные события вашего автомобиля.',
  },
  {
    icon: Wrench,
    title: 'Сервисам и бизнесу',
    text: 'База автомобилей и клиентов, история работ с фотографиями и связь с клиентом после обслуживания.',
  },
  { icon: ShieldCheck, title: 'Понятный источник', text: 'Видно, кто добавил запись: владелец или сервис.' },
  { icon: Heart, title: 'Автомобиль в центре', text: 'История привязана к машине, а не к одному сервису.' },
]

function HomeSection({ id, variant, children }) {
  const sectionRef = useRef(null)
  const inView = useInView(sectionRef, { once: true, amount: 0.15 })

  return (
    <section ref={sectionRef} id={id} className={`homeSection homeSection--${variant}`}>
      <div className={inView ? 'homeContainer' : 'homeContainer homeContainer--pending'}>
        {children}
      </div>
    </section>
  )
}

export default function HomePage() {
  const { detailing } = useDetailing()
  const loc = useLocation()
  const nav = useNavigate()
  const loggingOut = Boolean(loc.state?.[LOGOUT_STATE_KEY])
  const [hadOwnerSession] = useState(() => !loggingOut && hasOwnerSession())
  const homeJsonLd = useMemo(() => buildHomePageJsonLd(), [])

  // Выход из кабинета: сессию очищаем уже на главной, иначе защита кабинета уводит на /auth/owner.
  useLayoutEffect(() => {
    if (!loggingOut) return
    finishLogout()
    nav('/', { replace: true, state: null })
  }, [loggingOut, nav])

  // Новый вход из окна сам выбирает маршрут, включая настройки после регистрации.
  if (hadOwnerSession) return <Navigate to="/garage" replace />
  if (!loggingOut && hasDetailingSession()) {
    if (detailingOnboardingPending('detailing', detailing)) return <Navigate to="/detailing/landing" replace />
    return <Navigate to="/detailing" replace />
  }

  return (
    <div className="aboutLanding homeLight">
      <Seo title={HOME_TITLE} description={HOME_META_DESCRIPTION} keywords={HOME_KEYWORDS} canonicalPath="/" jsonLd={homeJsonLd} />
      <LandingNav sections={HOME_SECTIONS} />
      <div className="homeOpening"><HomeHero /></div>

      <HomeSection id="how-it-works" variant="process">
        <HomeProcess />
      </HomeSection>

      <HomeSection id="features" variant="features">
        <HomeFeatureShowcase />
      </HomeSection>

      <HomeSection variant="audiences">
        <div className="homeSection__split">
          <header className="homeSection__header">
            <h2 className="homeSection__title">Две стороны. <br /><em>Одна история автомобиля.</em></h2>
            <p className="homeSection__intro">Владелец сохраняет историю своей машины, а бизнес фиксирует результат работы и остаётся на связи с клиентом.</p>
            <ul className="homeAudienceHighlights" aria-label="Преимущества КарПас">
              <li><CarFront strokeWidth={1.7} aria-hidden="true" />Один сервис</li>
              <li><Layers strokeWidth={1.7} aria-hidden="true" />Единая история</li>
              <li><Users strokeWidth={1.7} aria-hidden="true" />Для владельцев и сервисов</li>
            </ul>
          </header>
          <div className="homeAudience">
            {AUDIENCE_CARDS.map(({ icon, title, text }) => {
              const Icon = icon
              return (
                <article className="homeAudience__item" key={title}>
                  <Icon size={27} strokeWidth={1.6} aria-hidden="true" />
                  <h3>{title}</h3>
                  <p>{text}</p>
                </article>
              )
            })}
          </div>
        </div>
      </HomeSection>

      <HomeSection id="faq" variant="faq">
        <div className="homeSection__split">
          <header className="homeSection__header">
            <h2 className="homeSection__title">Ответы на популярные <em>вопросы</em></h2>
            <p className="homeSection__intro">Собрали ответы на самые частые вопросы о работе КарПас. Если остались вопросы, напишите нам.</p>
            <a className="al-btnPrimarySolid" href={SUPPORT_LINK_HREF} target="_blank" rel="noopener noreferrer">
              Задать вопрос
            </a>
          </header>
          <div className="homeFaq">
            {HOME_FAQ.map(({ question, answer }, index) => (
              <details key={question} className="homeLight__faqItem" name="home-faq" open={index === 0}>
                <summary>
                  <span>{question}</span>
                  <ChevronDown className="homeFaq__chevron" size={22} aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </HomeSection>

      <HomeSection id="download" variant="download">
        <div className="homeDownload">
          <img className="homeDownload__photo" src={roadPhoto} alt="" width="1440" height="960" loading="lazy" decoding="async" />
          <div className="homeDownload__copy">
            <h2 className="homeSection__title">У каждого автомобиля <em>своя история</em></h2>
            <p className="homeSection__intro">Теперь её можно сохранить. Начните с одной записи.</p>
            <AppDownload title="Скачать приложение" storeBadges />
          </div>
        </div>
        <LandingFooter />
      </HomeSection>
    </div>
  )
}
