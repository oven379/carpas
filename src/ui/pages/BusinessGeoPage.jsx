import { Link, Navigate, useParams } from 'react-router-dom'
import { PartnerAuthLink } from '../../about-landing/PartnerAuthLink.tsx'
import { Seo } from '../../seo/Seo.jsx'
import { buildBreadcrumbJsonLd, buildFaqJsonLd, buildSoftwareJsonLd, BUSINESS_OFFER } from '../../seo/marketingJsonLd.js'
import { LandingNav } from '../../about-landing/LandingNav.tsx'
import { LandingFooter } from '../../about-landing/LandingFooter.tsx'
import { FadeSection } from '../../about-landing/FadeSection.tsx'
import { HowStep, FaqAccordion } from '../../about-landing/LandingPrimitives.tsx'
import { getCityBySlug, businessCities } from './businessCities.js'
import '../../about-landing/AboutLanding.css'
// .blogCrumbs (хлебные крошки) определён в Blog.css: подключаем явно, иначе при ленивой загрузке блога стили пропадают.
import '../../blog/Blog.css'

export default function BusinessGeoPage() {
  const { city: slug } = useParams()
  const city = getCityBySlug(slug)

  if (!city) return <Navigate to="/business" replace />

  const { name, inCity } = city
  const title = `CRM для детейлинга и СТО ${inCity} — КарПас`
  const description = `КарПас для детейлинга, тюнинга, автомоек и СТО ${inCity}: база автомобилей и клиентов, история работ с фото и связь с клиентом после визита.`

  const faqItems = [
    {
      question: `Работает ли КарПас ${inCity}?`,
      answer: `Да. КарПас работает по всей России, включая ${name}. Демонстрация, подключение и настройка проходят онлайн.`,
    },
    {
      question: `Каким сервисам ${inCity} подходит КарПас?`,
      answer: `Детейлинг-центрам, тюнинг-ателье, студиям оклейки и автозвука, автомойкам, СТО и автосервисам ${inCity} — всем, кому важно сохранить результат работы и связь с клиентом.`,
    },
    {
      question: 'Сколько стоит подключение?',
      answer:
        '3 000 рублей в месяц. Условия тестового периода и подключения уточняются при демонстрации.',
    },
    {
      question: 'КарПас заменит нашу CRM?',
      answer:
        'Не обязательно. КарПас может работать самостоятельно или дополнять вашу CRM: он ведёт историю автомобиля, которой пользуются и сервис, и владелец.',
    },
  ]

  const jsonLd = [
    buildBreadcrumbJsonLd([
      { name: 'Главная', path: '/' },
      { name: 'CRM для детейлинга и СТО', path: '/business' },
      { name, path: `/business/${slug}` },
    ]),
    buildSoftwareJsonLd({
      path: `/business/${slug}`,
      name: `КарПас — CRM для детейлинга и СТО ${inCity}`,
      description,
      audience: `Детейлинг, тюнинг, автомойки, СТО и автосервисы ${inCity}`,
      offer: BUSINESS_OFFER,
    }),
    buildFaqJsonLd(faqItems),
  ]

  const otherCities = businessCities.filter((c) => c.slug !== slug)

  return (
    <div className="aboutLanding">
      <Seo title={title} description={description} canonicalPath={`/business/${slug}`} jsonLd={jsonLd} />
      <LandingNav />

      <div className="al-main">
        <div className="al-shell">
          <FadeSection className="al-hero">
            <nav className="blogCrumbs" aria-label="Хлебные крошки" style={{ marginBottom: 14 }}>
              <Link to="/">Главная</Link> · <Link to="/business">Бизнесу</Link> · {name}
            </nav>
            <div className="al-eyebrow">
              <span className="al-eyebrow__text">КарПас {inCity}</span>
            </div>
            <h1 className="al-hero__h1">CRM для детейлинга, тюнинга и СТО {inCity}</h1>
            <p className="al-hero__sub">
              Ваш клиент уехал. Отношения с ним — нет. КарПас помогает сохранять историю выполненных работ, показывать
              результат клиентам и поддерживать связь после обслуживания.
            </p>
            <div className="al-hero__ctaRow">
              <Link to="/partner/consultation" className="al-btnPrimarySolid">
                Записаться на демонстрацию
              </Link>
              <Link to="/business" className="al-btnOutline">
                Как работает КарПас
              </Link>
            </div>
            <p className="al-heroNote">
              Демонстрация и подключение — онлайн. Стоимость — 3 000 рублей в месяц.
            </p>
          </FadeSection>

          <FadeSection className="al-how">
            <h2 className="al-sectionTitle">
              Что даёт КарПас сервисам {inCity}
            </h2>
            <p className="al-sectionSub">Вся работа с автомобилем и клиентом — в одной истории.</p>
            <div className="al-benefits">
              <article className="al-benefitCard">
                <h3 className="al-benefitCard__title">Клиенты и автомобили</h3>
                <p className="al-benefitCard__text">
                  Единая база с поиском по имени, телефону, VIN и госномеру. Перед визитом видно, какие работы вы уже
                  выполняли.
                </p>
              </article>
              <article className="al-benefitCard">
                <h3 className="al-benefitCard__title">Фотоотчёты</h3>
                <p className="al-benefitCard__text">
                  Фотографии до и после привязаны к автомобилю, а не остаются в телефоне мастера. Клиент видит результат
                  вашего труда.
                </p>
              </article>
              <article className="al-benefitCard">
                <h3 className="al-benefitCard__title">Страница вашего бизнеса</h3>
                <p className="al-benefitCard__text">
                  Услуги, адрес, режим работы и контакты на публичной странице. Ссылку можно указать на картах и в
                  соцсетях, чтобы клиенты {inCity} вас нашли.
                </p>
              </article>
              <article className="al-benefitCard">
                <h3 className="al-benefitCard__title">Связь после визита</h3>
                <p className="al-benefitCard__text">
                  Планируйте следующий контакт и смотрите, кто давно не приезжал. Клиент может сам отправить заявку на
                  запись.
                </p>
              </article>
            </div>
          </FadeSection>

          <FadeSection className="al-timeline">
            <h2 className="al-sectionTitle">Как подключиться {inCity}</h2>
            <p className="al-sectionSub">От демонстрации до первого визита.</p>
            <div className="al-how__list">
              <HowStep
                n="01"
                title="Запишитесь на демонстрацию"
                desc="Покажем КарПас со стороны бизнеса и глазами клиента, ответим на вопросы."
                showStem
              />
              <HowStep
                n="02"
                title="Добавьте автомобили клиентов"
                desc="Создайте карточки по VIN или госномеру. Если машина уже есть в гараже владельца, он подтвердит заявку."
                showStem
              />
              <HowStep
                n="03"
                title="Фиксируйте работы"
                desc="Услуги, фото и рекомендации сохраняются в истории автомобиля — для вас и для клиента."
                showStem={false}
              />
            </div>
          </FadeSection>

          <FadeSection className="al-how">
            <h2 className="al-sectionTitle">
              Частые <b>вопросы</b>
            </h2>
            <p className="al-sectionSub">Коротко о работе КарПас {inCity}.</p>
            <FaqAccordion items={faqItems} />
          </FadeSection>

          <FadeSection className="al-final">
            <div className="al-final__line" aria-hidden />
            <h2 className="al-final__h2">Покажем КарПас вашему сервису {inCity}</h2>
            <p className="al-final__sub">Оставьте заявку — свяжемся и договоримся об удобном времени.</p>
            <div className="al-hero__ctaRow" style={{ justifyContent: 'center' }}>
              <Link to="/partner/consultation" className="al-btnPrimarySolid">
                Получить демонстрацию
              </Link>
            </div>
            <p className="al-final__note">
              Уже решили? <PartnerAuthLink to="/auth/partner/apply">Подключить сервис</PartnerAuthLink>
            </p>
          </FadeSection>

          <FadeSection className="geoCities">
            <h2 className="al-sectionTitle">КарПас в других городах</h2>
            <div className="geoCities__list">
              {otherCities.map((c) => (
                <Link key={c.slug} to={`/business/${c.slug}`} className="geoCities__link">
                  CRM для детейлинга {c.inCity}
                </Link>
              ))}
            </div>
          </FadeSection>

          <LandingFooter />
        </div>
      </div>
    </div>
  )
}
