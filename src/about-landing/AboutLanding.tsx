import { Link } from 'react-router-dom'
import { PartnerAuthLink } from './PartnerAuthLink.tsx'
import screenGarageSrc from '../assets/app-screen-garage-light.webp?url'
import screenCarCardSrc from '../assets/light-pilot-car-screen.webp?url'
import screenHistoryListSrc from '../assets/app-screen-history-list-light.webp?url'
import screenNewVisitSrc from '../assets/app-screen-new-visit-light.webp?url'
import screenHistoryOwnerSrc from '../assets/app-screen-history-owner-light.webp?url'
import screenHistoryServiceSrc from '../assets/app-screen-history-service-light.webp?url'
import { FadeSection } from './FadeSection.tsx'
import { LandingNav } from './LandingNav.tsx'
import { LandingFooter } from './LandingFooter.tsx'
import { HowStep, FaqAccordion } from './LandingPrimitives.tsx'
import { AppDownload } from './AppDownload.tsx'
import './AboutLanding.css'

/** Реальные скриншоты приложения — для секции «Как выглядит КарПас». */
const appScreens = [
  {
    src: screenGarageSrc,
    alt: 'Экран «Гараж» в приложении КарПас со списком автомобилей',
    title: 'Гараж',
    text: 'Все ваши автомобили в одном месте — с фото, годом и пробегом.',
  },
  {
    src: screenCarCardSrc,
    alt: 'Карточка автомобиля в приложении КарПас с фото и последним визитом',
    title: 'Карточка авто',
    text: 'Фото, госномер, VIN, пробег и последний визит — коротко и по делу.',
  },
  {
    src: screenHistoryListSrc,
    alt: 'Экран истории автомобиля с фильтрами «Все», «От сервиса», «Моя история»',
    title: 'История визитов',
    text: 'Вся история одним списком: ваши записи и визиты подключённых сервисов — с фильтром.',
  },
  {
    src: screenNewVisitSrc,
    alt: 'Форма добавления нового визита в приложении КарПас',
    title: 'Новый визит',
    text: 'Пробег, услуги, фото — черновик сохраняется сам, можно вернуться и дозаполнить.',
  },
  {
    src: screenHistoryOwnerSrc,
    alt: 'Личная запись владельца в истории автомобиля с фотографиями',
    title: 'Ваша запись',
    text: 'Вносите визиты сами: что делали, при каком пробеге, с фото — без привязки к сервису.',
  },
  {
    src: screenHistoryServiceSrc,
    alt: 'Подтверждённый визит от детейлинг-студии с фото до/после и кнопкой «Записаться»',
    title: 'Запись сервиса',
    text: 'Если сервис подключён к КарПас, его визиты с фото до и после появляются в той же истории.',
  },
]

/** FAQ владельца — экспортируется, чтобы HomePage добавил FAQPage в JSON-LD. */
export const ownerFaqItems = [
  {
    question: 'Когда можно поделиться историей с покупателем?',
    answer:
      'Ссылка доступна после 6 сохранённых визитов владельца или через 3 месяца после создания первой записи. По ссылке видны записи владельца и документы, прикреплённые к ним. Визиты сервиса не включаются в публичную историю.',
  },
  {
    question: 'Зачем хранить историю обслуживания автомобиля?',
    answer:
      'Обычно она разделена между сервисами, переписками и заметками, и часть теряется при смене телефона или мастера. Единая история помогает планировать обслуживание и хранить даты визитов, пробег, фотографии, документы и рекомендации мастеров. При продаже записи позволяют объяснить покупателю, какие работы выполнены. Итоговая цена зависит от состояния машины и рынка.',
  },
  {
    question: 'КарПас — это электронная сервисная книжка автомобиля?',
    answer:
      'По сути да. КарПас — цифровой бортовой журнал, в котором хранятся история обслуживания, фотографии, документы и важные события вашего автомобиля. Записи доступны в аккаунте, а визиты подключённых сервисов отображаются отдельно от записей владельца. Оригиналы документов стоит сохранять.',
  },
  {
    question: 'Нужно ли подключение к детейлингу или СТО, чтобы вести историю?',
    answer:
      'Нет. Владелец может полностью самостоятельно вносить визиты: название работ, пробег, фото и документы — без привязки к какому-либо сервису. Подключение партнёра — это дополнительная возможность, а не обязательное условие.',
  },
  {
    question: 'Что будет, если мой детейлинг или СТО подключится к КарПас позже?',
    answer:
      'Записи и фотоотчеты от подключённого сервиса начнут автоматически добавляться в ту же историю автомобиля — рядом с визитами, которые вы уже внесли сами. Переносить ничего не нужно.',
  },
  {
    question: 'Можно ли использовать КарПас как личный гараж?',
    answer:
      'Да. Владелец добавляет автомобили в гараж и хранит по каждому авто историю обслуживания, пробег, документы и фото. При продаже записи помогут показать покупателю, как обслуживалась машина.',
  },
  {
    question: 'Как вести историю обслуживания автомобиля?',
    answer:
      'Добавьте автомобиль в гараж (марка, модель, госномер) и после каждого визита создавайте запись: что делали, дату, пробег, приложите фото и документы. Так историю можно вести самому. Если ваш детейлинг или СТО работает в КарПас, его записи и фотоотчеты добавляются в ту же историю автоматически.',
  },
  {
    question: 'Можно ли вести историю автомобиля по VIN?',
    answer:
      'Да. У каждого авто в КарПас хранится VIN и госномер, и вся история обслуживания привязана к автомобилю — это ваш личный архив по VIN и пробегу. Обратите внимание: КарПас не проверяет авто по VIN и не выдаёт отчёты о ДТП или залоге. Он помогает вести и хранить историю вашей машины.',
  },
  {
    question: 'Как найти детейлинг или СТО в КарПас?',
    answer:
      'У каждого подключённого сервиса есть публичная страница с услугами, фото работ и кнопкой «Позвонить» — её можно найти по ссылке, в соцсетях и на картах. Сервисы, у которых вы обслуживались, отображаются в истории вашего автомобиля.',
  },
]

export default function AboutLanding() {
  return (
    <div className="aboutLanding">
      <LandingNav />

      <div className="al-main">
        <div className="al-shell">
        <FadeSection className="al-hero">
          <div className="al-eyebrow">
            <span className="al-eyebrow__text">Цифровой бортовой журнал</span>
          </div>
          <h1 className="al-hero__h1">
            Каждый автомобиль имеет свою историю. <b>Теперь её можно сохранить.</b>
          </h1>
          <p className="al-hero__sub">
            КарПас хранит историю обслуживания, фотографии, документы и важные события вашего автомобиля.
            Ведите её сами или вместе с сервисами, которые его обслуживают.
          </p>
          <div className="al-hero__ctaRow">
            <Link to="/auth/owner" className="al-btnPrimarySolid">
              Добавить авто
            </Link>
            <Link to="/business" className="al-btnOutline">
              Я детейлинг / СТО
            </Link>
          </div>
          <p className="al-heroNote">
            Добавляйте визиты и фото где удобно: <b>мобильное приложение</b> (iOS и Android), <b>мобильная</b> и{' '}
            <b>веб-версия</b> сайта — история везде одна.
          </p>
          <AppDownload />
        </FadeSection>

        <FadeSection className="al-timeline">
          <h2 className="al-sectionTitle">
            Один автомобиль. <b>Одна история.</b>
          </h2>
          <p className="al-sectionSub">Сервисы могут меняться, а записи о машине остаются у вас.</p>

          <div className="al-showcase al-showcase--top">
            <div className="al-showcase__text">
              <ul className="al-featureList">
                <li>
                  <b>Каждый визит — новая запись с фото.</b> Что делали, при каком пробеге, с фотоотчётом и документами.
                </li>
                <li>
                  <b>Свои записи и визиты сервиса — одной лентой.</b> Фильтр «Все», «От сервиса», «Моя история».
                </li>
                <li>
                  <b>У визитов сервиса указан источник.</b> Видно, что записали вы, а что добавил детейлинг или СТО.
                </li>
                <li>
                  <b>Пригодится при продаже.</b> Ваши записи и документы к ним можно показать покупателю по ссылке.
                </li>
              </ul>
            </div>
            <div className="al-phoneShot">
              <img
                src={screenHistoryListSrc}
                alt="История визитов автомобиля в приложении КарПас: свои записи и подтверждённые визиты сервиса одной лентой"
                loading="lazy"
              />
            </div>
          </div>
        </FadeSection>

        <FadeSection className="al-screens">
          <h2 className="al-sectionTitle">
            Как это выглядит <b>в приложении</b>
          </h2>
          <p className="al-sectionSub">Реальные экраны КарПас — гараж, карточка авто и история визитов.</p>
          <div className="al-screensGrid">
            {appScreens.map((s) => (
              <figure className="al-screen" key={s.title}>
                <div className="al-screen__photo">
                  <img src={s.src} alt={s.alt} loading="lazy" />
                </div>
                <figcaption className="al-screen__caption">
                  <span className="al-screen__title">{s.title}</span>
                  <span className="al-screen__text">{s.text}</span>
                </figcaption>
              </figure>
            ))}
          </div>
          <div className="al-screens__dl">
            <AppDownload title="Скачать приложение" />
          </div>
        </FadeSection>

        <FadeSection className="al-how">
          <h2 className="al-sectionTitle">
            Что даёт <b>КарПас</b>
          </h2>
          <p className="al-sectionSub">Чем больше сохранено, тем проще понимать, что происходило с машиной.</p>
          <div className="al-benefits">
            <article className="al-benefitCard">
              <h3 className="al-benefitCard__title">Работает без подключённого сервиса</h3>
              <p className="al-benefitCard__text">
                Детейлинг или СТО не обязаны использовать КарПас, чтобы вы вели историю. Вносите визиты сами: ТО,
                мойка, шиномонтаж, ремонт — что угодно, с пробегом, фото и документами.
              </p>
            </article>
            <article className="al-benefitCard">
              <h3 className="al-benefitCard__title">Сервис может добавлять записи сам</h3>
              <p className="al-benefitCard__text">
                Работы и фотографии до и после от подключённого сервиса появляются в той же истории — рядом с
                визитами, которые вы внесли сами.
              </p>
            </article>
            <article className="al-benefitCard">
              <h3 className="al-benefitCard__title">Всегда знаете, что делали</h3>
              <p className="al-benefitCard__text">
                Что меняли, когда и при каком пробеге — вся история под рукой. Не нужно вспоминать, когда была
                последняя замена масла или какие работы уже делали.
              </p>
            </article>
            <article className="al-benefitCard">
              <h3 className="al-benefitCard__title">Покажите покупателю выполненные работы</h3>
              <p className="al-benefitCard__text">
                Покупатель может сопоставить даты, пробег, фотографии и документы. Записи сервиса отображаются
                с указанием источника; при проверке автомобиля сохраняйте и оригиналы заказ-нарядов.
              </p>
            </article>
            <article className="al-benefitCard">
              <h3 className="al-benefitCard__title">Что можно хранить</h3>
              <p className="al-benefitCard__text">
                Визиты, дату обслуживания, пробег, фотоотчеты, документы, рекомендации, VIN, госномер и заметки по
                автомобилю.
              </p>
            </article>
            <article className="al-benefitCard">
              <h3 className="al-benefitCard__title">Для каких авто</h3>
              <p className="al-benefitCard__text">
                Для личных автомобилей, машин энтузиастов, семейных авто и клиентов детейлингов, СТО и автосервисов.
              </p>
            </article>
          </div>
        </FadeSection>

        <FadeSection id="how-it-works" className="al-timeline">
          <h2 className="al-sectionTitle">
            Как это <b>работает</b>
          </h2>
          <p className="al-sectionSub">Три шага — и история вашего автомобиля под рукой.</p>
          <div className="al-how__list">
            <HowStep n="01" title="Добавьте автомобиль" desc="Укажите марку, модель и номер — и ваш гараж готов." showStem />
            <HowStep
              n="02"
              title="Ведите визиты сами или через сервис"
              desc="Записывайте пробег, фото и работы вручную — сервис не обязателен. Если детейлинг или СТО подключены к КарПас, их записи и фотоотчеты добавляются в ту же историю автоматически."
              showStem
            />
            <HowStep n="03" title="Пользуйтесь историей" desc="Проверяйте, что и когда делали, перед следующим обслуживанием. При продаже покажите покупателю свои записи по ссылке — она откроется после 6 визитов или через 3 месяца после первой записи." showStem={false} />
          </div>
        </FadeSection>

        <FadeSection className="al-how">
          <h2 className="al-sectionTitle">
            Частые <b>вопросы</b>
          </h2>
          <p className="al-sectionSub">О записях, доступе и подключённых сервисах.</p>
          <FaqAccordion items={ownerFaqItems} />
        </FadeSection>

        <FadeSection className="al-det">
          <div className="al-det__inner">
            <div className="al-det__eyebrow">Для детейлинга и СТО</div>
            <h2 className="al-det__title">Ваш клиент уехал. Отношения с ним — нет.</h2>
            <p className="al-det__sub">
              КарПас помогает вести базу автомобилей и клиентов, сохранять историю работ с фотографиями и поддерживать
              связь с клиентами после обслуживания.
            </p>
            <div className="row gap wrap" style={{ alignItems: 'center' }}>
              <Link to="/business" className="al-det__link">
                КарПас для бизнеса
              </Link>
              <PartnerAuthLink to="/auth/partner/apply" className="al-det__link al-det__link--secondary">
                Подключить сервис
              </PartnerAuthLink>
            </div>
          </div>
        </FadeSection>

        <FadeSection className="al-final">
          <div className="al-final__line" aria-hidden />
          <h2 className="al-final__h2">
            Начните вести <b>историю своего автомобиля.</b>
          </h2>
          <p className="al-final__sub">Бесплатно для владельцев. Достаточно одной записи.</p>
          <Link to="/auth/owner" className="al-btnPrimarySolid">
            Добавить авто
          </Link>
          <p className="al-final__note">
            Уже есть аккаунт?{' '}
            <Link to="/auth">Войти</Link>
          </p>
        </FadeSection>

        <LandingFooter />
        </div>
      </div>
    </div>
  )
}
