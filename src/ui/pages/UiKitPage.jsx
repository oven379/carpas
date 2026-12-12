import { useRef, useState } from 'react'
import { Alert, Button, Card, Checkbox, ComboBox, EmptyState, Field, IconButton, Input, PasswordInput, PhoneRuInput, Pill, Radio, Select, Switch, Textarea } from '../components.jsx'
import { AppDialog } from '../AppDialog.jsx'
import { SectionTabs } from '../SectionTabs.jsx'
import './UiKitPage.css'

const colors = [
  ['Фон', 'bg-base'], ['Поверхность', 'bg-surface'], ['Вторичная поверхность', 'bg-elevated'], ['Поле', 'bg-field'],
  ['Основной текст', 'text-primary'], ['Вторичный текст', 'text-secondary'], ['Приглушённый текст', 'text-muted'],
  ['Акцент', 'accent-solid'], ['Акцент при наведении', 'accent-hover'], ['На акценте', 'on-accent'],
  ['Успех', 'success'], ['Предупреждение', 'warning'], ['Ошибка', 'danger'], ['Информация', 'info'],
]
const tabs = [{ key: 'all', label: 'Все записи' }, { key: 'planned', label: 'Запланировано' }, { key: 'done', label: 'Выполнено' }]

function KitSection({ id, title, children, description }) {
  return <section className="uiKit__section" id={id} aria-labelledby={`${id}-title`}><div className="uiKit__sectionHead"><h2 id={`${id}-title`}>{title}</h2>{description && <p>{description}</p>}</div>{children}</section>
}

export default function UiKitPage() {
  const dialog = useRef(null)
  const [phone, setPhone] = useState('')
  const [city, setCity] = useState('')
  const [selectedTab, setSelectedTab] = useState('all')
  const [saved, setSaved] = useState(false)
  const [enabled, setEnabled] = useState(true)
  const [errorValue, setErrorValue] = useState('')
  return (
    <div className="container uiKit">
      <header className="uiKit__intro">
        <Pill tone="accent">КарПас · UI-кит</Pill>
        <h1>Один язык интерфейса</h1>
        <p>Тёплые поверхности, спокойная типографика и понятные действия. Эти компоненты используются в сервисе, кабинетах и на публичных страницах.</p>
        <nav className="uiKit__nav" aria-label="Разделы UI-кита">
          {[['colors', 'Цвета'], ['type', 'Шрифты'], ['buttons', 'Кнопки'], ['forms', 'Формы'], ['states', 'Состояния'], ['patterns', 'Композиции']].map(([id, label]) => <a href={`#${id}`} key={id}>{label}</a>)}
        </nav>
      </header>
      <KitSection id="colors" title="Цвета" description="Семантические роли сохраняют одинаковый смысл на всех экранах.">
        <div className="uiKit__colors">{colors.map(([label, token]) => <Card className="uiKit__swatch" key={token}><div className="uiKit__color" style={{ background: `var(--${token})` }} /><div><strong>{label}</strong><code>--{token}</code></div></Card>)}</div>
      </KitSection>
      <KitSection id="type" title="Шрифты" description="Системный шрифт устройства. Заголовки — 400, элементы управления — 600.">
        <Card className="uiKit__typeList">
          {[['display', 'Большая история автомобиля', '32–56'], ['title-lg', 'Всё важное — рядом', '32'], ['title', 'Мой гараж', '28'], ['title-sm', 'История обслуживания', '20'], ['lead', 'Забота об автомобиле начинается с деталей', '18'], ['body', 'Записи, документы и рекомендации в одном месте.', '15'], ['label', 'Название услуги', '14'], ['caption', 'Обновлено сегодня', '12']].map(([name, text, size]) => <div key={name}><span className="uiKit__typeMeta">{name} · {size} px</span><p style={{ fontSize: `var(--font-size-${name})` }}>{text}</p></div>)}
        </Card>
      </KitSection>
      <KitSection id="buttons" title="Кнопки" description="Одно основное действие на смысловой блок. Подпись объясняет результат нажатия.">
        <Card className="uiKit__panel"><div className="uiKit__row"><Button>Сохранить</Button><Button variant="secondary">Подробнее</Button><Button variant="outline">Клиенты</Button><Button variant="outline">Поддержка</Button><Button variant="secondary">Отменить</Button><Button variant="danger">Удалить</Button><IconButton label="Добавить запись"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14" /></svg></IconButton></div>
          <div className="uiKit__row"><Button size="sm">Компактная</Button><Button size="md">Обычная</Button><Button size="lg">Крупная</Button><Button disabled>Недоступно</Button><Button loading>Сохранение</Button></div>
          <div className="uiKit__row"><Button onClick={() => new Promise(resolve => setTimeout(() => { setSaved(true); resolve() }, 1000))}>Проверить загрузку</Button><span aria-live="polite">{saved ? 'Готово. Повторное нажатие во время загрузки заблокировано.' : 'Нажмите, чтобы увидеть состояние загрузки.'}</span></div>
        </Card>
      </KitSection>
      <KitSection id="forms" title="Формы" description="Видимая подпись, подсказка и ошибка рядом с полем. Размер текста ввода — 16 px на любом экране.">
        <Card className="uiKit__panel"><div className="uiKit__formGrid">
          <Field label="Имя" required hint="Как к вам обращаться"><Input autoComplete="given-name" placeholder="Александр" /></Field>
          <Field label="Пароль" hint="Можно показать введённые символы"><PasswordInput autoComplete="new-password" /></Field>
          <Field label="Телефон"><PhoneRuInput value={phone} onChange={event => setPhone(event.target.value)} /></Field>
          <Field label="Тип автомобиля"><Select defaultValue="passenger"><option value="passenger">Легковой автомобиль</option><option value="suv">Внедорожник</option></Select></Field>
          <Field label="Город" hint="Введите название или выберите из списка"><ComboBox value={city} onChange={setCity} options={['Москва', 'Санкт-Петербург', 'Казань', 'Екатеринбург', 'Нижний Новгород']} /></Field>
          <Field label="Email" error={errorValue.includes('@') ? undefined : 'Укажите email в формате name@example.ru'}><Input type="email" value={errorValue} onChange={event => setErrorValue(event.target.value)} placeholder="name@example.ru" /></Field>
          <Field label="Номер записи" hint="Только для чтения"><Input value="КП-2026-001" readOnly /></Field>
          <Field label="Недоступное поле"><Input value="Нет доступа к редактированию" disabled readOnly /></Field>
          <Field className="uiKit__full" label="Комментарий" hint="Дополнительные пожелания к обслуживанию"><Textarea placeholder="Расскажите, что нужно сделать" /></Field>
        </div><div className="uiKit__choices"><Checkbox label="Получать напоминания" defaultChecked /><Checkbox label="Недоступный выбор" disabled /><fieldset className="uiKit__radioGroup"><legend>Когда напоминать</legend><div className="uiKit__row"><Radio name="kit-reminder" label="За день" defaultChecked /><Radio name="kit-reminder" label="За неделю" /></div></fieldset><Switch label="Уведомления включены" checked={enabled} onChange={event => setEnabled(event.target.checked)} /></div></Card>
      </KitSection>
      <KitSection id="states" title="Состояния" description="Статус передаётся словами и цветом.">
        <div className="uiKit__statusGrid"><Alert tone="info" title="Всё под рукой">Документы и записи доступны в карточке автомобиля.</Alert><Alert tone="success" title="Изменения сохранены">История автомобиля обновлена.</Alert><Alert tone="warning" title="Проверьте данные">Для записи на обслуживание добавьте телефон.</Alert><Alert tone="danger" title="Не удалось загрузить">Проверьте соединение и повторите попытку.</Alert></div>
        <div className="uiKit__row"><Pill>Черновик</Pill><Pill tone="accent">В работе</Pill><Pill tone="success">Готово</Pill><Pill tone="warning">Требует внимания</Pill><Pill tone="danger">Отменено</Pill></div>
      </KitSection>
      <KitSection id="patterns" title="Композиции" description="Карточка, вкладки, пустое состояние и диалог используют ту же основу.">
        <Card className="uiKit__panel"><SectionTabs tabsId="kit-history" label="Записи автомобиля" tabs={tabs} selectedTab={selectedTab} onSelect={setSelectedTab} /><div role="tabpanel" id={`kit-history-panel-${selectedTab}`} aria-labelledby={`kit-history-tab-${selectedTab}`} tabIndex={0}><EmptyState title={selectedTab === 'done' ? 'Пока нет завершённых работ' : 'Здесь появятся записи'} action={<Button variant="outline" onClick={() => dialog.current?.showModal()}>Открыть диалог</Button>}>Добавляйте обслуживание, чтобы сохранить историю автомобиля.</EmptyState></div></Card>
        <AppDialog ref={dialog} title="История начинается с первой записи"><p>Диалог удерживает фокус внутри окна. Нажмите Escape или кнопку закрытия, чтобы вернуться.</p><Button onClick={() => dialog.current?.close()}>Понятно</Button></AppDialog>
      </KitSection>
      <p className="uiKit__footnote">Источник значений: src/design/theme.css. Компоненты: src/ui/components.jsx. Правила применения: design-system/MASTER.md.</p>
    </div>
  )
}
