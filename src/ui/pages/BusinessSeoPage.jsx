import { Link } from 'react-router-dom'
import { PartnerAuthLink } from '../../about-landing/PartnerAuthLink.tsx'
import { Seo } from '../../seo/Seo.jsx'
import { buildBreadcrumbJsonLd, buildFaqJsonLd, buildSoftwareJsonLd, BUSINESS_OFFER } from '../../seo/marketingJsonLd.js'
import { LandingNav } from '../../about-landing/LandingNav.tsx'
import { LandingFooter } from '../../about-landing/LandingFooter.tsx'
import { FadeSection } from '../../about-landing/FadeSection.tsx'
import { HowStep, FaqAccordion } from '../../about-landing/LandingPrimitives.tsx'
import { AppDownload } from '../../about-landing/AppDownload.tsx'
import crmPanelSrc from '../../assets/crm-panel-light.webp?url'
import partnerLandingSrc from '../../assets/partner-landing-light.webp?url'
import productOverviewSrc from '../../assets/product-overview-light.webp?url'
import { businessCities } from './businessCities.js'
import '../../about-landing/AboutLanding.css'

// Структура и тексты страницы — docs/BUSINESS_PAGES.md.

const title = 'CRM для детейлинга, СТО и автосервисов — КарПас'
const description =
  'КарПас помогает детейлингу и СТО вести базу автомобилей и клиентов, сохранять историю работ с фото и поддерживать связь после обслуживания.'

const features = [
  {
    title: 'База автомобилей и клиентов',
    text: 'Храните информацию о клиентах и их автомобилях. Находите нужную запись по имени, телефону, VIN или госномеру.',
  },
  {
    title: 'История визитов',
    text: 'Фиксируйте каждое обращение: выполненные услуги, пробег, заметки и рекомендации.',
  },
  {
    title: 'Фотоотчёты',
    text: 'Сохраняйте фотографии до и после и показывайте клиенту результат вашего труда.',
  },
  {
    title: 'Напоминания',
    text: 'Планируйте следующий контакт и находите через фильтр «Давно не были» клиентов, которым пора предложить обслуживание.',
  },
  {
    title: 'Заявки и обращения',
    text: 'Клиент нажимает «Записаться» в истории автомобиля — вы получаете заявку и связываетесь с ним.',
  },
  {
    title: 'Страница вашего бизнеса',
    text: 'Расскажите о компании, услугах и контактах на публичной странице. Она входит в подключение.',
  },
]

const faqItems = [
  {
    question: 'КарПас заменяет нашу CRM?',
    answer:
      'Не обязательно. КарПас может быть самостоятельным инструментом или дополнять вашу CRM. Его основная задача — вести историю автомобиля и объединять информацию бизнеса и владельца. Складской и бухгалтерский учёт он не заменяет.',
  },
  {
    question: 'Сколько стоит КарПас?',
    answer:
      'Стоимость подключения для бизнеса — 3 000 рублей в месяц. Условия тестового периода и подключения уточняются при демонстрации.',
  },
  {
    question: 'Нужно ли клиенту устанавливать приложение?',
    answer:
      'Вести базу и визиты вы можете и без этого. Чтобы видеть историю своего автомобиля, клиенту нужен аккаунт в приложении или на сайте. Лучше всего рассказать об этом при выдаче автомобиля, когда есть что показать: фото, список работ и рекомендации.',
  },
  {
    question: 'Можем ли мы добавлять фотографии и выполненные работы?',
    answer: 'Да. Подключённый бизнес фиксирует визиты, работы и фотоотчёты в карточке автомобиля — с телефона или компьютера.',
  },
  {
    question: 'Может ли клиент видеть все записи по автомобилю?',
    answer:
      'В личной истории владелец видит свои записи и визиты подключённых сервисов — они отображаются отдельно, с указанием источника. По публичной ссылке доступны только записи владельца и прикреплённые к ним документы.',
  },
  {
    question: 'Как связать автомобиль клиента с моим сервисом?',
    answer:
      'Создайте карточку автомобиля. Если машина уже есть в личном гараже владельца, КарПас отправит ему заявку: после одобрения вы сможете добавлять визиты в историю этого автомобиля.',
  },
  {
    question: 'Для каких компаний подходит КарПас?',
    answer:
      'Для детейлинг-центров, автосервисов и СТО, автомоек, тюнинг-ателье, студий оклейки и компаний по пригону авто — всем, кому важно сохранить результат работы и связь с клиентом.',
  },
  {
    question: 'Как начать пользоваться?',
    answer: 'Оставьте заявку. Мы покажем систему, поможем подключиться и объясним основные сценарии работы.',
  },
]

export default function BusinessSeoPage() {
  const jsonLd = [
    buildBreadcrumbJsonLd([
      { name: 'Главная', path: '/' },
      { name: 'CRM для детейлинга и СТО', path: '/business' },
    ]),
    buildSoftwareJsonLd({
      path: '/business',
      name: 'КарПас для детейлинга и СТО',
      description,
      audience: 'Детейлинг-центры, СТО, автосервисы',
      offer: BUSINESS_OFFER,
    }),
    buildFaqJsonLd(faqItems),
  ]

  return (
    <div className="aboutLanding">
      <Seo title={title} description={description} canonicalPath="/business" jsonLd={jsonLd} />
      <LandingNav />

      <div className="al-main">
        <div className="al-shell">
          <FadeSection className="al-hero">
            <div className="al-eyebrow">
              <span className="al-eyebrow__text">CRM для детейлинга, СТО и автосервисов</span>
            </div>
            <h1 className="al-hero__h1">Ваш клиент уехал. Отношения с ним — нет.</h1>
            <p className="al-hero__sub">
              КарПас — платформа цифровой истории автомобиля, которая помогает детейлинг-центрам и автосервисам
              сохранять историю выполненных работ, показывать результат клиентам и поддерживать связь после
              обслуживания.
            </p>
            <div className="al-hero__ctaRow">
              <Link to="/partner/consultation" className="al-btnPrimarySolid">
                Записаться на демонстрацию
              </Link>
              <a href="#how-it-works" className="al-btnOutline">
                Как работает КарПас
              </a>
            </div>
            <p className="al-heroNote">
              Для детейлингов, автосервисов и других компаний автомобильной сферы.
            </p>
          </FadeSection>

          <FadeSection className="al-timeline">
            <h2 className="al-sectionTitle">
              Работа выполнена. <b>А что остаётся после визита?</b>
            </h2>
            <p className="al-sectionSub">
              Фотографии хранятся в телефоне мастера. Информация об услугах теряется в переписках. Рекомендации
              забываются, а следующий контакт с клиентом зависит от администратора.
            </p>
            <div className="al-showcase al-showcase--wide al-showcase--reverse">
              <div className="al-showcase__text">
                <p className="al-showcase__lead">
                  КарПас помогает собрать эту информацию в единую систему и сохранить её в истории автомобиля.
                </p>
                <ul className="al-featureList">
                  <li>История выполненных работ не теряется в переписках</li>
                  <li>Фотоотчёты остаются привязаны к автомобилю</li>
                  <li>Информация о клиентах и визитах доступна бизнесу</li>
                  <li>У клиента появляется удобная история обслуживания своей машины</li>
                </ul>
              </div>
              <div className="al-frame">
                <div className="al-frame__bar" aria-hidden="true">
                  <span className="al-frame__dot" />
                  <span className="al-frame__dot" />
                  <span className="al-frame__dot" />
                </div>
                <img
                  className="al-frame__img"
                  src={crmPanelSrc}
                  alt="Панель сервиса КарПас: список клиентов и автомобилей с поиском и карточкой клиента"
                  loading="lazy"
                />
              </div>
            </div>
          </FadeSection>

          <FadeSection id="how-it-works" className="al-timeline">
            <h2 className="al-sectionTitle">
              От первого визита <b>до следующего обращения</b>
            </h2>
            <p className="al-sectionSub">Как работает КарПас.</p>
            <div className="al-how__list">
              <HowStep
                n="01"
                title="Добавьте автомобиль"
                desc="Создайте карточку автомобиля и привяжите её к клиенту. Используйте VIN, госномер и другие доступные данные."
                showStem
              />
              <HowStep
                n="02"
                title="Зафиксируйте выполненные работы"
                desc="Сохраняйте услуги, фотографии до и после, заметки, рекомендации и документы."
                showStem
              />
              <HowStep
                n="03"
                title="Передайте информацию клиенту"
                desc="Клиент сохраняет историю своего автомобиля в КарПас и возвращается к информации о выполненных работах."
                showStem
              />
              <HowStep
                n="04"
                title="Продолжайте общение"
                desc="Используйте историю визитов, заметки и напоминания, чтобы не терять контакт и вовремя предлагать дальнейшее обслуживание."
                showStem={false}
              />
            </div>
          </FadeSection>

          <FadeSection className="al-how">
            <h2 className="al-sectionTitle">
              Всё необходимое <b>для работы с автомобилями и клиентами</b>
            </h2>
            <p className="al-sectionSub">В приложении, на сайте и в мобильной версии — данные везде одни.</p>
            <div className="al-benefits">
              {features.map((feature) => (
                <article className="al-benefitCard" key={feature.title}>
                  <h3 className="al-benefitCard__title">{feature.title}</h3>
                  <p className="al-benefitCard__text">{feature.text}</p>
                </article>
              ))}
            </div>
            <div className="al-showcase al-showcase--wide al-shot">
              <div className="al-showcase__text">
                <p className="al-showcase__lead">
                  Публичная страница рассказывает о вашей компании. Ссылку можно указать в соцсетях, на картах и в
                  визитке.
                </p>
                <ul className="al-featureList">
                  <li>Логотип, баннер и описание</li>
                  <li>Услуги, адрес и режим работы</li>
                  <li>Фото работ из визитов, которые вы разрешили публиковать</li>
                  <li>Телефон, сайт и соцсети</li>
                </ul>
              </div>
              <div className="al-frame">
                <div className="al-frame__bar" aria-hidden="true">
                  <span className="al-frame__dot" />
                  <span className="al-frame__dot" />
                  <span className="al-frame__dot" />
                </div>
                <img
                  className="al-frame__img"
                  src={partnerLandingSrc}
                  alt="Публичная страница детейлинг-студии в КарПас: услуги, фото работ и кнопка «Позвонить»"
                  loading="lazy"
                />
              </div>
            </div>
          </FadeSection>

          <FadeSection className="al-timeline">
            <h2 className="al-sectionTitle">
              Клиент получает не просто услугу. <b>Он сохраняет историю своего автомобиля.</b>
            </h2>
            <p className="al-sectionSub">
              После посещения вашего центра клиент может вести цифровую историю машины. Она продолжается и после
              визитов в другие сервисы.
            </p>
            <div className="al-showcase al-showcase--wide al-showcase--reverse">
              <div className="al-showcase__text">
                <p className="al-showcase__lead">В ней можно хранить:</p>
                <ul className="al-featureList">
                  <li>Историю обслуживания</li>
                  <li>Фотографии выполненных работ</li>
                  <li>Пробег и важные события</li>
                  <li>Документы и рекомендации</li>
                  <li>Другие посещения и работы, которые владелец добавляет сам</li>
                </ul>
              </div>
              <img
                className="al-frame__img"
                src={productOverviewSrc}
                alt="Приложение КарПас: гараж клиента, карточка автомобиля и история визитов"
                loading="lazy"
              />
            </div>
            <AppDownload title="Приложение КарПас" />
          </FadeSection>

          <FadeSection className="al-how">
            <h2 className="al-sectionTitle">
              Не просто CRM. <b>История автомобиля, которая остаётся с владельцем.</b>
            </h2>
            <p className="al-sectionSub">
              CRM обычно помогает компании управлять собственной клиентской базой. КарПас объединяет два сценария.
            </p>
            <div className="al-benefits">
              <article className="al-benefitCard">
                <h3 className="al-benefitCard__title">Для бизнеса</h3>
                <p className="al-benefitCard__text">
                  Управление клиентами, автомобилями, визитами и выполненными работами.
                </p>
              </article>
              <article className="al-benefitCard">
                <h3 className="al-benefitCard__title">Для владельца</h3>
                <p className="al-benefitCard__text">
                  Хранение истории автомобиля, фотографий, документов и информации об обслуживании.
                </p>
              </article>
            </div>
            <p className="al-heroNote">
              В центре КарПас — не отдельная компания, а сам автомобиль. Поэтому его история может быть полезна
              владельцу на протяжении многих лет и при посещении разных сервисов.
            </p>
          </FadeSection>

          <FadeSection className="al-how">
            <h2 className="al-sectionTitle">
              Частые <b>вопросы</b>
            </h2>
            <p className="al-sectionSub">О стоимости, подключении и доступе к записям.</p>
            <FaqAccordion items={faqItems} />
          </FadeSection>

          <FadeSection className="geoCities">
            <h2 className="al-sectionTitle">
              КарПас для бизнеса <b>по городам</b>
            </h2>
            <p className="al-sectionSub">Подключение онлайн — работаем по всей России.</p>
            <div className="geoCities__list">
              {businessCities.map((c) => (
                <Link key={c.slug} to={`/business/${c.slug}`} className="geoCities__link">
                  {c.name}
                </Link>
              ))}
            </div>
          </FadeSection>

          <FadeSection className="al-final">
            <div className="al-final__line" aria-hidden />
            <h2 className="al-final__h2">
              Начните вести цифровую историю автомобилей <b>уже сегодня</b>
            </h2>
            <p className="al-final__sub">
              Мы покажем работу КарПас, поможем разобраться с основными инструментами и ответим на вопросы.
            </p>
            <Link to="/partner/consultation" className="al-btnPrimarySolid">
              Получить демонстрацию
            </Link>
            <p className="al-final__note">
              Оставьте заявку — мы свяжемся с вами и договоримся об удобном времени.
            </p>
            <p className="al-final__note">
              Уже решили? <PartnerAuthLink to="/auth/partner/apply">Подключить сервис</PartnerAuthLink> · Есть
              аккаунт? <PartnerAuthLink to="/auth/partner">Войти</PartnerAuthLink>
            </p>
          </FadeSection>

          <LandingFooter />
        </div>
      </div>
    </div>
  )
}
