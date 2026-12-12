import { Bell, ChevronDown, ChevronLeft, Gauge, Search, Share } from 'lucide-react'
import { useId } from 'react'
import carPhoto from '../assets/home-mountain-honda-small.webp'
import Logo from '../ui/Logo.jsx'

const visits = [
  { date: '24 окт 2026', title: 'Плановое ТО', cost: '9 600 ₽' },
  { date: '21 сент 2026', title: 'Полировка и защита кузова', cost: '12 000 ₽' },
  { date: '15 авг 2026', title: 'Мойка и уход', cost: '2 400 ₽' },
]

const tabs = ['История', 'Документы', 'Вишлист']

function ScreenTabs() {
  return (
    <div className="homePhone__tabs">
      {tabs.map((tab, index) => <span key={tab} data-current={index === 0}>{tab}</span>)}
    </div>
  )
}

function ScreenHeader() {
  return (
    <>
      <div className="homePhone__bar">
        <Logo size={21} tagline={false} />
        <span className="homePhone__icon"><Bell size={14} /></span>
        <span className="homePhone__avatar">А</span>
      </div>
      <div className="homePhone__crumb">Гараж / Карточка авто</div>
      <div className="homePhone__heading">
        <span className="homePhone__icon"><ChevronLeft size={15} /></span>
        <strong>Honda Prelude</strong>
        <span className="homePhone__icon"><Share size={15} /></span>
      </div>
    </>
  )
}

function CarScreen() {
  return (
    <div className="homePhone homePhone--car">
      <ScreenHeader />
      <img className="homePhone__cover" src={carPhoto} alt="" loading="lazy" decoding="async" />
      <div className="homePhone__specCard">
        <dl className="homePhone__specs">
          <div><dt><Gauge size={11} /> Пробег</dt><dd>48 620 км</dd></div>
          <div><dt>Год</dt><dd>1990</dd></div>
          <div><dt>Цвет</dt><dd>Серебристый</dd></div>
          <div><dt>VIN</dt><dd>DEMO0000000000001</dd></div>
          <div><dt>Госномер</dt><dd>А123ВС77</dd></div>
        </dl>
        <span className="homePhone__edit">Редактировать</span>
      </div>
      <div className="homePhone__service">
        <div><strong>Замена масла / ТО</strong><strong>70,9 %</strong></div>
        <span className="homePhone__progress" />
        <small>До замены: 6 380 км</small>
      </div>
      {['Тех. осмотр', 'Мойка / Детейлинг'].map(title => (
        <div className="homePhone__service" key={title}>
          <div><strong>{title}</strong></div>
          <small>Указать информацию</small>
        </div>
      ))}
      <ScreenTabs />
    </div>
  )
}

function HistoryScreen() {
  return (
    <div className="homePhone homePhone--history">
      <ScreenHeader />
      <ScreenTabs />
      <div className="homePhone__history">
        <div className="homePhone__historyHead">
          <strong>История авто</strong>
          <span className="homePhone__icon"><Search size={13} /></span>
          <span className="homePhone__sort">Новые <ChevronDown size={10} /></span>
        </div>
        <div className="homePhone__visits">
          {visits.map(visit => (
            <div className="homePhone__visit" key={visit.date}>
              <small>{visit.date}</small>
              <strong>{visit.title}</strong>
              <span>{visit.cost}</span>
              <span className="homePhone__more">Подробнее</span>
            </div>
          ))}
        </div>
        <div className="homePhone__pagination"><span>1–3 из 3</span><span>‹  1 / 1  ›</span></div>
      </div>
    </div>
  )
}

// Координаты дисплеев привязаны к исходному кадру 1672 × 941.
export function HomeShowcaseScreens() {
  const carClip = useId()
  const historyClip = useId()
  return (
    <svg className="homeShowcase__screens" viewBox="0 0 1672 941" aria-hidden="true">
      <defs>
        <clipPath id={carClip}>
          <path d="M874 177 1125 151 1130 720Q1130 758 1095 766L906 757Q862 756 861 720Z" />
        </clipPath>
        <clipPath id={historyClip}>
          <path d="M1181 239 1395 261 1417 697Q1418 731 1390 739L1232 751Q1197 754 1191 718Z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${carClip})`}>
        <rect x="850" y="145" width="290" height="630" fill="var(--bg-base)" />
        <foreignObject width="1672" height="941">
          <CarScreen />
        </foreignObject>
      </g>
      <g clipPath={`url(#${historyClip})`}>
        <rect x="1170" y="232" width="255" height="525" fill="var(--bg-base)" />
        <foreignObject width="1672" height="941">
          <HistoryScreen />
        </foreignObject>
      </g>
    </svg>
  )
}
