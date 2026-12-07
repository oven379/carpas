import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Linking, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BookOpen, Building2, CarFront, Check, ChevronRight, ClipboardList, FileText, ListChecks, NotebookPen, Phone, Plus, Search, ShieldCheck, Trash2, Users, Wrench, X } from 'lucide-react-native'
import { useCarpas } from '../data/CarpasProvider'
import { useWorkspace } from '../data/WorkspaceProvider'
import type { CarRecord } from '../domain/types'
import type { WorkspaceCompany, WorkspaceVisitInput } from '../domain/workspace'
import { colors } from '../design/tokens'
import type { Navigation } from './navigation'
import { BackLink, Badge, Button, Card, Field, IconButton, Input, MenuRow, textStyles } from './primitives'
import { partnerTechCards, partnerTechGroups, partnerTechPhilosophy, partnerTechReference } from './partnerTechCards'

const rub = (value: number | null) => value === null ? '—' : `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(value || 0)} ₽`
const km = (value: number) => `${new Intl.NumberFormat('ru-RU').format(value || 0)} км`
const dateText = (value: string) => {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? 'Визитов пока нет' : parsed.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
}
const errText = (error: unknown) => error instanceof Error ? error.message : 'Не удалось сохранить. Повторите попытку.'
const initials = (value: string) => value.trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase() || 'К'
const numeric = (value: string) => Number(value.replace(/\s/g, '').replace(',', '.'))
const businessTypes = [
  { value: 'detailing', label: 'Детейлинг' }, { value: 'sto', label: 'СТО' }, { value: 'wash', label: 'Автомойка' },
  { value: 'tuning', label: 'Тюнинг-ателье' }, { value: 'prigon', label: 'Пригон авто' },
]

function LocalNotice({ text = 'Изменения сохраняются на этом устройстве. На сервер они пока не отправляются.' }: { text?: string }) {
  return <View style={styles.notice}><ShieldCheck size={18} color={colors.accent} /><Text style={styles.noticeText}>{text}</Text></View>
}
function ErrorNotice({ error }: { error: string }) {
  return error ? <View accessibilityRole="alert" style={styles.error}><Text style={styles.errorText}>{error}</Text></View> : null
}
function Chips<T extends string>({ values, value, onChange }: { values: { value: T; label: string }[]; value: T; onChange(value: T): void }) {
  return <View style={styles.chips}>{values.map(item => <Pressable key={item.value} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: item.value === value }} onPress={() => onChange(item.value)} style={[styles.chip, item.value === value && styles.chipActive]}><Text style={[styles.chipText, item.value === value && styles.chipTextActive]}>{item.label}</Text></Pressable>)}</View>
}
function useDirtyGuard(nav: Navigation, dirty: boolean, save: () => Promise<boolean>) {
  const leave = useCallback((action: () => void) => {
    if (!dirty) { action(); return }
    Alert.alert('Сохранить изменения?', 'В форме есть несохранённые данные.', [
      { text: 'Продолжить', style: 'cancel' },
      { text: 'Не сохранять', style: 'destructive', onPress: () => { nav.setGuard?.(null); action() } },
      { text: 'Сохранить', onPress: () => { void save().then(saved => { if (saved) { nav.setGuard?.(null); action() } }) } },
    ])
  }, [dirty, nav, save])
  useEffect(() => { nav.setGuard?.(dirty ? leave : null); return () => nav.setGuard?.(null) }, [dirty, leave, nav])
  return leave
}
function Metric({ title, value, caption }: { title: string; value: string; caption: string }) {
  return <Card style={styles.metric}><Text style={styles.metricValue}>{value}</Text><Text style={styles.metricTitle}>{title}</Text><Text style={styles.small}>{caption}</Text></Card>
}

export function PartnerDashboardScreen({ nav }: { nav: Navigation }) {
  const { cars } = useCarpas()
  const { company, clients, requests, localCars, localVisits } = useWorkspace()
  const [choosingCar, setChoosingCar] = useState(false)
  const combinedCars = [...new Map([...cars, ...localCars].map(car => [car.id, car])).values()]
  const pending = requests.filter(request => request.status === 'pending').length
  const visits = clients.reduce((sum, client) => sum + client.visitsCount, 0)
  const insets = useSafeAreaInsets()
  return <View testID="partner.dashboard" style={styles.screen}>
    <View style={styles.headingRow}><View style={styles.flex}><Text style={textStyles.title}>Рабочий кабинет</Text><Text style={styles.subtitle}>{company.name || 'Ваш сервис в Carpas'}</Text></View><Badge>Партнёр</Badge></View>
    <View style={styles.metrics}><Metric title="Клиенты" value={String(clients.length)} caption="в клиентской базе" /><Metric title="Автомобили" value={String(combinedCars.length)} caption="доступны сервису" /><Metric title="Визиты" value={String(visits)} caption="в истории клиентов" /><Metric title="Заявки" value={String(pending)} caption="ожидают решения" /></View>
    <Button title="Новый визит" icon={Plus} onPress={() => { if (!combinedCars.length) nav.push({ name: 'car-create' }); else setChoosingCar(true) }} />
    <Card style={styles.menuCard}>
      <MenuRow testID="partner.clients" icon={Users} title="Клиенты и автомобили" caption="Поиск, история и личные заметки" onPress={() => nav.push({ name: 'crm' })} />
      <View style={styles.line} /><MenuRow icon={CarFront} title="Все автомобили" caption={`${combinedCars.length} в вашем кабинете`} onPress={() => nav.push({ name: 'garage' })} />
      <View style={styles.line} /><MenuRow icon={ClipboardList} title="Заявки" caption={pending ? `${pending} ожидают решения` : 'Привязки и обращения владельцев'} onPress={() => nav.push({ name: 'requests' })} />
      <View style={styles.line} /><MenuRow icon={Building2} title="Компания" caption="Профиль, контакты и услуги" onPress={() => nav.push({ name: 'company' })} />
      <View style={styles.line} /><MenuRow icon={BookOpen} title="Техкарты" caption="Процессы и контроль результата" onPress={() => nav.push({ name: 'tech-cards' })} />
    </Card>
    {localVisits.length ? <Card><View style={styles.headingRow}><NotebookPen size={20} color={colors.accent} /><Text style={[textStyles.heading, styles.flex]}>Локальные записи</Text><Badge kind="warning">{localVisits.length}</Badge></View><Text style={textStyles.muted}>Черновики визитов сохранены на устройстве. Они доступны в истории соответствующего автомобиля.</Text></Card> : null}
    <LocalNotice />
    <Modal visible={choosingCar} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setChoosingCar(false)}>
      <View style={[styles.modal, { paddingTop: Math.max(insets.top, 20) }]}><View style={styles.headingRow}><Text style={[textStyles.heading, styles.flex]}>Для какого автомобиля?</Text><IconButton icon={X} label="Закрыть выбор автомобиля" onPress={() => setChoosingCar(false)} /></View><ScrollView contentContainerStyle={styles.modalContent}>{combinedCars.map(car => <Card key={car.id}><MenuRow icon={CarFront} title={`${car.make} ${car.model}`} caption={[car.plate, car.plateRegion].filter(Boolean).join(' ') || km(car.mileageKm)} onPress={() => { setChoosingCar(false); nav.push({ name: 'work-order', carId: car.id }) }} /></Card>)}</ScrollView></View>
    </Modal>
  </View>
}

export function ClientsScreen({ nav }: { nav: Navigation }) {
  const { clients, company } = useWorkspace()
  const { cars } = useCarpas()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'today' | 'stale'>('all')
  const dayStart = new Date().setHours(0, 0, 0, 0)
  const staleDays = ['detailing', 'wash'].includes(company.businessType) ? 19 : 25
  const rows = clients.filter(client => {
    const car = cars.find(item => item.id === client.carId)
    const hay = [client.name, client.phone, client.carName, car?.vin, car?.plate, car?.plateRegion].filter(Boolean).join(' ').toLowerCase()
    const q = query.trim().toLowerCase()
    const digits = q.replace(/\D/g, '')
    if (q && !hay.includes(q) && !(digits.length >= 3 && client.phone.replace(/\D/g, '').includes(digits))) return false
    const time = Date.parse(client.lastVisitAt)
    if (filter === 'today') return Number.isFinite(time) && time >= dayStart && time < dayStart + 86400000
    if (filter === 'stale') return Number.isFinite(time) && time < dayStart - staleDays * 86400000
    return true
  }).sort((a, b) => (Date.parse(b.lastVisitAt) || 0) - (Date.parse(a.lastVisitAt) || 0))
  return <View testID="partner.clients" style={styles.screen}>
    <BackLink title="Рабочий кабинет" onPress={nav.back} /><Text style={textStyles.title}>Клиенты</Text><Text style={styles.subtitle}>Автомобили, визиты и заметки — в одном месте</Text>
    <View style={styles.search}><Search size={19} color={colors.muted} /><Input testID="crm.search" accessibilityLabel="Поиск клиентов по имени, телефону, VIN или номеру" placeholder="Имя, телефон, VIN или номер" value={query} onChangeText={setQuery} autoCorrect={false} style={styles.searchInput} /></View>
    <Chips<'all' | 'today' | 'stale'> values={[{ value: 'all', label: 'Все' }, { value: 'today', label: 'Сегодня' }, { value: 'stale', label: 'Давно не были' }]} value={filter} onChange={setFilter} />
    <Text style={styles.small}>{rows.length} из {clients.length} клиентов{filter === 'stale' ? ` · более ${staleDays} дней без визита` : ''}</Text>
    {rows.length ? rows.map(client => <Pressable key={client.id} testID={`client.${client.id}`} accessibilityRole="button" accessibilityLabel={`Открыть клиента ${client.name}, ${client.carName}`} onPress={() => nav.push({ name: 'client', clientId: client.id })}>
      <Card><View style={styles.clientTop}><View style={styles.avatar}><Text style={styles.avatarText}>{initials(client.name)}</Text></View><View style={styles.flex}><Text style={styles.clientName}>{client.name || 'Клиент'}</Text><Text style={textStyles.muted}>{client.phone || 'Телефон не указан'}</Text></View><ChevronRight size={18} color={colors.muted} /></View>
        <View style={styles.clientCar}><CarFront size={17} color={colors.accent} /><Text style={[styles.body, styles.flex]}>{client.carName}</Text><Text style={styles.small}>{km(client.mileageKm)}</Text></View>
        <View style={styles.summaryRow}><Text style={styles.small}>Последний визит</Text><Text style={styles.small}>{dateText(client.lastVisitAt)}</Text></View><View style={styles.summaryRow}><Text style={styles.small}>{client.visitsCount} визитов</Text><Text style={styles.small}>{rub(client.totalRub)}</Text></View>
      </Card>
    </Pressable>) : <Card style={styles.empty}><Users size={36} color={colors.muted} strokeWidth={1.3} /><Text style={textStyles.heading}>{query || filter !== 'all' ? 'Клиенты не найдены' : 'Клиентская база пока пуста'}</Text><Text style={styles.centerMuted}>{query || filter !== 'all' ? 'Измените запрос или выберите другой фильтр.' : 'После загрузки данных клиенты вашего сервиса появятся здесь.'}</Text></Card>}
  </View>
}

export function ClientScreen({ clientId, nav }: { clientId: string; nav: Navigation }) {
  const { clients, saveClientNote } = useWorkspace()
  const client = clients.find(item => item.id === clientId)
  const [note, setNote] = useState(client?.note || '')
  const [discount, setDiscount] = useState(String(client?.discountPercent || 0))
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (!dirty) { setNote(client?.note || ''); setDiscount(String(client?.discountPercent || 0)) } }, [client?.note, client?.discountPercent, dirty])
  const save = useCallback(async () => {
    const value = numeric(discount)
    if (!Number.isFinite(value) || value < 0 || value > 100) { setError('Скидка должна быть от 0 до 100%.'); return false }
    if (!client) return false
    setError('')
    try { await saveClientNote(client.id, note.trim(), value); setDirty(false); return true } catch (caught) { setError(errText(caught)); return false }
  }, [client, discount, note, saveClientNote])
  const leave = useDirtyGuard(nav, dirty, save)
  if (!client) return <View style={styles.screen}><BackLink onPress={nav.back} /><Card><Text style={textStyles.heading}>Клиент недоступен</Text><Text style={textStyles.muted}>Обновите клиентскую базу и попробуйте снова.</Text></Card></View>
  return <View testID="partner.client" style={styles.screen}>
    <BackLink title="Клиенты" onPress={() => leave(nav.back)} />
    <Card><View style={styles.clientTop}><View style={styles.avatarLarge}><Text style={styles.avatarLargeText}>{initials(client.name)}</Text></View><View style={styles.flex}><Text style={textStyles.title}>{client.name}</Text><Text style={textStyles.muted}>{client.phone || 'Телефон не указан'}</Text></View></View>
      {client.phone ? <Button title="Позвонить клиенту" icon={Phone} variant="outline" onPress={async () => { try { await Linking.openURL(`tel:${client.phone.replace(/[^\d+]/g, '')}`) } catch { Alert.alert('Звонок недоступен', 'Номер можно выделить и скопировать: ' + client.phone) } }} /> : null}
      <View style={styles.line} /><View style={styles.clientCar}><CarFront size={21} color={colors.accent} /><Text style={[textStyles.heading, styles.flex]}>{client.carName}</Text></View>
      <View style={styles.summaryRow}><Text style={textStyles.muted}>Пробег</Text><Text style={styles.body}>{km(client.mileageKm)}</Text></View><View style={styles.summaryRow}><Text style={textStyles.muted}>Последний визит</Text><Text style={styles.body}>{dateText(client.lastVisitAt)}</Text></View><View style={styles.summaryRow}><Text style={textStyles.muted}>Всего визитов / сумма</Text><Text style={styles.body}>{client.visitsCount} / {rub(client.totalRub)}</Text></View>
      <Button title="Новый визит" icon={Plus} onPress={() => leave(() => nav.push({ name: 'work-order', carId: client.carId }))} /><Button title="История автомобиля" icon={BookOpen} variant="outline" onPress={() => leave(() => nav.push({ name: 'history', carId: client.carId }))} /><Button title="Открыть автомобиль" icon={CarFront} variant="quiet" onPress={() => leave(() => nav.push({ name: 'car', carId: client.carId }))} />
    </Card>
    <Card><Text style={textStyles.heading}>Заметка о клиенте</Text><Text style={textStyles.muted}>Внутренняя информация вашего сервиса</Text><Field label="Заметка"><Input accessibilityLabel="Внутренняя заметка о клиенте" value={note} onChangeText={value => { setNote(value); setDirty(true) }} multiline maxLength={5000} placeholder="Предпочтения, договорённости, особенности" /></Field><Field label="Скидка клиента, %"><Input accessibilityLabel="Скидка клиента в процентах" value={discount} onChangeText={value => { setDiscount(value); setDirty(true) }} keyboardType="decimal-pad" maxLength={5} /></Field><ErrorNotice error={error} /><Button testID="client.note.save" title="Сохранить на устройстве" icon={Check} onPress={async () => { if (await save()) Alert.alert('Сохранено', 'Заметка и скидка сохранены на этом устройстве.') }} /></Card>
    <LocalNotice />
  </View>
}

export function CompanyScreen({ nav }: { nav: Navigation }) {
  const { company, saveCompany } = useWorkspace()
  const [form, setForm] = useState<WorkspaceCompany>({ ...company, services: [...company.services] })
  const [servicesText, setServicesText] = useState(company.services.join('\n'))
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (!dirty) { setForm({ ...company, services: [...company.services] }); setServicesText(company.services.join('\n')) } }, [company, dirty])
  const update = <K extends keyof WorkspaceCompany>(key: K, value: WorkspaceCompany[K]) => { setForm(previous => ({ ...previous, [key]: value })); setDirty(true) }
  const save = useCallback(async () => {
    if (!form.name.trim()) { setError('Укажите название компании.'); return false }
    if (form.inn && !/^\d{10}(?:\d{2})?$/.test(form.inn)) { setError('ИНН должен содержать 10 или 12 цифр.'); return false }
    if (form.website && !/^https?:\/\/[^\s]+$/i.test(form.website)) { setError('Укажите адрес сайта, начиная с https://'); return false }
    setError('')
    try {
      await saveCompany({ ...form, name: form.name.trim(), services: [...new Set(servicesText.split('\n').map(value => value.trim()).filter(Boolean))] })
      setDirty(false)
      return true
    } catch (caught) { setError(errText(caught)); return false }
  }, [form, servicesText, saveCompany])
  const leave = useDirtyGuard(nav, dirty, save)
  return <View testID="partner.company" style={styles.screen}>
    <BackLink title="Рабочий кабинет" onPress={() => leave(nav.back)} /><Text style={textStyles.title}>Компания</Text><Text style={styles.subtitle}>Профиль сервиса и информация для клиентов</Text>
    <Card><Text style={textStyles.heading}>Основная информация</Text>
      <Field label="Название компании"><Input accessibilityLabel="Название компании" value={form.name} onChangeText={value => update('name', value)} maxLength={120} placeholder="Название вашего сервиса" /></Field>
      <Field label="Тип бизнеса"><Chips values={businessTypes} value={form.businessType} onChange={value => update('businessType', value)} /></Field>
      <Field label="О компании"><Input accessibilityLabel="Описание компании" value={form.description} onChangeText={value => update('description', value)} multiline maxLength={5000} placeholder="Расскажите о специализации сервиса" /></Field>
    </Card>
    <Card><Text style={textStyles.heading}>Контакты</Text>
      <Field label="Контактное лицо"><Input accessibilityLabel="Контактное лицо" value={form.contactName} onChangeText={value => update('contactName', value)} textContentType="name" /></Field>
      <Field label="Телефон"><Input accessibilityLabel="Телефон компании" value={form.phone} onChangeText={value => update('phone', value)} keyboardType="phone-pad" textContentType="telephoneNumber" /></Field>
      <Field label="Почта аккаунта" hint="Почта используется для входа в Carpas"><Input accessibilityLabel="Почта компании, только чтение" value={form.email} editable={false} autoCapitalize="none" /></Field>
      <Field label="Город"><Input accessibilityLabel="Город компании" value={form.city} onChangeText={value => update('city', value)} /></Field>
      <Field label="Адрес"><Input accessibilityLabel="Адрес компании" value={form.address} onChangeText={value => update('address', value)} textContentType="fullStreetAddress" /></Field>
      <Field label="Режим работы"><Input accessibilityLabel="Режим работы компании" value={form.workingHours} onChangeText={value => update('workingHours', value)} placeholder="Пн–Сб, 09:00–20:00" /></Field>
      <Field label="Сайт"><Input accessibilityLabel="Сайт компании" value={form.website} onChangeText={value => update('website', value)} keyboardType="url" autoCapitalize="none" autoCorrect={false} placeholder="https://" /></Field>
    </Card>
    <Card><Text style={textStyles.heading}>Услуги</Text><Field label="По одной услуге в строке"><Input accessibilityLabel="Услуги компании" value={servicesText} onChangeText={value => { setServicesText(value); setDirty(true) }} multiline maxLength={5000} placeholder={'Мойка кузова\nПолировка\nЗамена масла'} /></Field></Card>
    <Card><Text style={textStyles.heading}>Реквизиты и заказ-наряд</Text>
      <Field label="Юридическое наименование"><Input accessibilityLabel="Юридическое наименование" value={form.legalName} onChangeText={value => update('legalName', value)} /></Field>
      <Field label="ИНН"><Input accessibilityLabel="ИНН компании" value={form.inn} onChangeText={value => update('inn', value.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={12} /></Field>
      <View style={styles.switchRow}><View style={styles.flex}><Text style={styles.body}>Заказ-наряд</Text><Text style={styles.small}>Работы, материалы и гарантия в записи визита</Text></View><Switch accessibilityLabel="Использовать заказ-наряды" value={form.workOrderEnabled} onValueChange={value => update('workOrderEnabled', value)} trackColor={{ true: colors.primary, false: colors.border }} /></View>
      <Field label="Гарантийные условия"><Input accessibilityLabel="Гарантийные условия сервиса" value={form.warrantyText} onChangeText={value => update('warrantyText', value)} multiline maxLength={5000} placeholder="Условия гарантии и рекомендации клиенту" /></Field>
    </Card>
    <ErrorNotice error={error} /><Button testID="company.save" title="Сохранить на устройстве" icon={Check} onPress={async () => { if (await save()) Alert.alert('Профиль компании сохранён', 'Изменения доступны на этом устройстве и пока не отправлены на сервер.') }} /><LocalNotice />
  </View>
}

export function TechCardsScreen({ nav }: { nav: Navigation }) {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('all')
  const cards = partnerTechCards.filter(card => (group === 'all' || card.group === group) && `${card.title} ${card.summary}`.toLowerCase().includes(query.trim().toLowerCase()))
  return <View testID="partner.tech-cards" style={styles.screen}>
    <BackLink title="Рабочий кабинет" onPress={nav.back} /><Text style={textStyles.title}>Техкарты</Text><Text style={styles.subtitle}>Понятная последовательность. Стабильный результат.</Text>
    <Input accessibilityLabel="Поиск технологических карт" placeholder="Найти процесс" value={query} onChangeText={setQuery} autoCorrect={false} />
    <Chips values={[{ value: 'all', label: 'Все' }, ...partnerTechGroups.map(item => ({ value: item.id, label: item.id === 'reference' ? 'Основы' : item.title }))]} value={group} onChange={setGroup} />
    {cards.length ? cards.map(card => <Pressable key={card.slug} accessibilityRole="button" accessibilityLabel={`Открыть техкарту ${card.title}`} onPress={() => nav.push({ name: 'tech-card', slug: card.slug })}><Card><View style={styles.headingRow}><View style={styles.techIcon}>{card.type === 'reference' ? <BookOpen size={22} color={colors.accent} /> : <Wrench size={22} color={colors.accent} />}</View><View style={styles.flex}><Text style={styles.clientName}>{card.title}</Text><Text style={styles.small}>{partnerTechGroups.find(item => item.id === card.group)?.title}</Text></View><ChevronRight size={18} color={colors.muted} /></View><Text style={textStyles.muted}>{card.summary}</Text></Card></Pressable>) : <Card style={styles.empty}><BookOpen size={36} color={colors.muted} /><Text style={textStyles.heading}>Ничего не найдено</Text><Text style={styles.centerMuted}>Попробуйте другое название процесса.</Text></Card>}
    <LocalNotice text="Все техкарты доступны без интернета. Материалы из действующего справочника Carpas." />
  </View>
}

function BulletList({ items }: { items: string[] }) {
  return <View style={styles.bullets}>{items.map((item, index) => <View key={index} style={styles.bulletRow}><View style={styles.bulletDot} /><Text style={[styles.body, styles.flex]}>{item}</Text></View>)}</View>
}
export function TechCardScreen({ slug, nav }: { slug: string; nav: Navigation }) {
  const card = partnerTechCards.find(item => item.slug === slug)
  const [checked, setChecked] = useState<number[]>([])
  if (!card) return <View style={styles.screen}><BackLink onPress={nav.back} /><Card><Text style={textStyles.heading}>Техкарта не найдена</Text><Button title="Все техкарты" variant="outline" onPress={() => nav.replace({ name: 'tech-cards' })} /></Card></View>
  const steps = (card.steps || []).flatMap(step => typeof step === 'string' ? [step] : step.items.map(item => `${step.group}: ${item}`))
  return <View testID="partner.tech-card" style={styles.screen}>
    <BackLink title="Техкарты" onPress={nav.back} /><Badge>{partnerTechGroups.find(item => item.id === card.group)?.title}</Badge><Text style={textStyles.title}>{card.title}</Text><Text style={styles.subtitle}>{card.summary}</Text>
    {card.type === 'reference' ? <>
      <Card><Text style={textStyles.heading}>Системный подход</Text><Text style={styles.body}>{partnerTechPhilosophy}</Text></Card>
      <Card><Text style={textStyles.heading}>Шкала pH</Text><Text style={styles.body}>{partnerTechReference.ph.note}</Text><BulletList items={partnerTechReference.ph.rows} /><Text style={textStyles.muted}>{partnerTechReference.ph.hint}</Text></Card>
      <Card><Text style={textStyles.heading}>{partnerTechReference.dilution.title}</Text><View style={styles.tableRow}>{partnerTechReference.dilution.head.map(label => <Text key={label} style={[styles.tableCell, styles.tableHead]}>{label}</Text>)}</View>{partnerTechReference.dilution.rows.map((row, index) => <View key={index} style={styles.tableRow}>{row.map((cell, cellIndex) => <Text key={cellIndex} style={styles.tableCell}>{String(cell)}</Text>)}</View>)}</Card>
      <Card><Text style={textStyles.heading}>Температура и безопасность</Text><Text style={styles.body}>{partnerTechReference.rules.vantHoff}</Text><Text style={styles.clientName}>{partnerTechReference.rules.factorsTitle}</Text>{partnerTechReference.rules.factors.map(([title, detail]) => <View key={title} style={styles.bullets}><Text style={styles.clientName}>{title}</Text><Text style={textStyles.muted}>{detail}</Text></View>)}</Card>
    </> : <>
      {card.goal ? <Card><Text style={textStyles.heading}>Задача</Text><Text style={styles.body}>{card.goal}</Text></Card> : null}
      {card.tools?.length ? <Card><View style={styles.headingRow}><Wrench size={20} color={colors.accent} /><Text style={textStyles.heading}>Инструменты</Text></View><BulletList items={card.tools} /></Card> : null}
      {card.chemistry?.length ? <Card><Text style={textStyles.heading}>Составы</Text><BulletList items={card.chemistry} /></Card> : null}
      {steps.length ? <Card><View style={styles.headingRow}><Text style={[textStyles.heading, styles.flex]}>Порядок работы</Text><Badge>{checked.length} / {steps.length}</Badge></View><Text style={textStyles.muted}>Отмечайте выполненные шаги во время работы.</Text>{steps.map((step, index) => <Pressable key={index} accessibilityRole="checkbox" accessibilityLabel={`Шаг ${index + 1}. ${step}`} accessibilityState={{ checked: checked.includes(index) }} onPress={() => setChecked(previous => previous.includes(index) ? previous.filter(value => value !== index) : [...previous, index])} style={styles.step}><View style={[styles.stepNumber, checked.includes(index) && styles.stepDone]}>{checked.includes(index) ? <Check size={16} color={colors.onPrimary} /> : <Text style={styles.stepNumberText}>{index + 1}</Text>}</View><Text style={[styles.body, styles.flex, checked.includes(index) && styles.completedText]}>{step}</Text></Pressable>)}</Card> : null}
      {card.when?.length ? <Card><Text style={textStyles.heading}>Когда применять</Text><BulletList items={card.when} /></Card> : null}
      {card.control?.length ? <Card><View style={styles.headingRow}><ListChecks size={20} color={colors.success} /><Text style={textStyles.heading}>Контроль результата</Text></View><BulletList items={card.control} /></Card> : null}
    </>}
  </View>
}

type OrderLine = { id: string; title: string; qty: string; price: string; discount: string }
const newLine = (): OrderLine => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, title: '', qty: '1', price: '', discount: '0' })
function OrderLines({ lines, onChange, kind }: { lines: OrderLine[]; onChange(lines: OrderLine[]): void; kind: 'work' | 'part' }) {
  const update = (id: string, key: keyof OrderLine, value: string) => onChange(lines.map(line => line.id === id ? { ...line, [key]: value } : line))
  return <View style={styles.orderLines}>{lines.map((line, index) => <View key={line.id} style={styles.orderLine}>
    <View style={styles.headingRow}><Text style={styles.small}>{kind === 'work' ? 'Работа' : 'Материал'} {index + 1}</Text><View style={styles.flex} /><IconButton icon={Trash2} label={`Удалить ${kind === 'work' ? 'работу' : 'материал'} ${index + 1}`} onPress={() => onChange(lines.filter(item => item.id !== line.id))} /></View>
    <Input accessibilityLabel={`${kind === 'work' ? 'Название работы' : 'Название материала'} ${index + 1}`} value={line.title} onChangeText={value => update(line.id, 'title', value)} placeholder={kind === 'work' ? 'Например, полировка кузова' : 'Например, масло двигателя'} maxLength={255} />
    <View style={styles.fieldsRow}><View style={styles.flex}><Field label="Количество"><Input accessibilityLabel={`Количество, строка ${index + 1}`} value={line.qty} onChangeText={value => update(line.id, 'qty', value)} keyboardType="decimal-pad" /></Field></View><View style={styles.flex}><Field label="Цена, ₽"><Input accessibilityLabel={`Цена, строка ${index + 1}`} value={line.price} onChangeText={value => update(line.id, 'price', value)} keyboardType="decimal-pad" placeholder="0" /></Field></View></View>
    {kind === 'part' ? <Field label="Скидка на строку, ₽"><Input accessibilityLabel={`Скидка на материал ${index + 1}`} value={line.discount} onChangeText={value => update(line.id, 'discount', value)} keyboardType="decimal-pad" /></Field> : null}
  </View>)}<Button title={kind === 'work' ? 'Добавить работу' : 'Добавить материал'} icon={Plus} variant="outline" onPress={() => onChange([...lines, newLine()])} /></View>
}

export function WorkOrderScreen({ car, nav }: { car: CarRecord; nav: Navigation }) {
  const { company, clients, saveVisitDraft } = useWorkspace()
  const insets = useSafeAreaInsets()
  const client = clients.find(item => item.carId === car.id)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(() => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}` })
  const [mileage, setMileage] = useState(String(car.mileageKm))
  const [note, setNote] = useState('')
  const [warranty, setWarranty] = useState(company.warrantyText)
  const [works, setWorks] = useState<OrderLine[]>([newLine()])
  const [parts, setParts] = useState<OrderLine[]>([])
  const [dirty, setDirty] = useState(false)
  const [preview, setPreview] = useState(false)
  const savePending = useRef(false)
  const [error, setError] = useState('')
  const totals = useMemo(() => {
    const worksRub = works.reduce((sum, line) => sum + (numeric(line.qty) || 0) * (numeric(line.price) || 0), 0)
    const partsRub = parts.reduce((sum, line) => sum + Math.max(0, (numeric(line.qty) || 0) * (numeric(line.price) || 0) - (numeric(line.discount) || 0)), 0)
    return { worksRub, partsRub, total: worksRub + partsRub }
  }, [works, parts])
  const save = useCallback(async () => {
    if (!title.trim()) { setError('Укажите название визита.'); return false }
    const at = new Date(`${date}T12:00:00`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(at.getTime()) || at.getFullYear() !== Number(date.slice(0, 4)) || at.getMonth() + 1 !== Number(date.slice(5, 7)) || at.getDate() !== Number(date.slice(8, 10))) { setError('Укажите дату в формате ГГГГ-ММ-ДД.'); return false }
    const mileageKm = numeric(mileage)
    if (!Number.isInteger(mileageKm) || mileageKm < 0 || mileageKm > 100000000) { setError('Укажите корректный пробег.'); return false }
    const nonempty = (line: OrderLine) => Boolean(line.title.trim() || line.price.trim())
    const validLine = (line: OrderLine) => Boolean(line.title.trim()) && Number.isFinite(numeric(line.qty)) && numeric(line.qty) > 0 && Number.isFinite(numeric(line.price)) && numeric(line.price) >= 0
    if (works.filter(nonempty).some(line => !validLine(line)) || parts.filter(nonempty).some(line => !validLine(line) || !Number.isFinite(numeric(line.discount)) || numeric(line.discount) < 0)) { setError('Проверьте строки: название, количество больше нуля и неотрицательная цена.'); return false }
    const workItems = works.filter(nonempty).map(line => ({ title: line.title.trim(), qty: numeric(line.qty), price: numeric(line.price) }))
    const partsItems = parts.filter(nonempty).map(line => ({ title: line.title.trim(), qty: numeric(line.qty), price: numeric(line.price), discount: numeric(line.discount) }))
    if (savePending.current) return false
    const input: WorkspaceVisitInput = { carId: car.id, title: title.trim(), note: note.trim(), mileageKm, at: at.toISOString(), services: workItems.map(line => line.title), workItems, partsItems, warrantyText: warranty.trim() }
    setError('')
    savePending.current = true
    try { await saveVisitDraft(input); setDirty(false); return true } catch (caught) { setError(errText(caught)); return false } finally { savePending.current = false }
  }, [car.id, date, mileage, note, parts, saveVisitDraft, title, warranty, works])
  const leave = useDirtyGuard(nav, dirty, save)
  const edit = (setter: (value: string) => void, value: string) => { setter(value); setDirty(true) }
  return <View testID="partner.work-order" style={styles.screen}>
    <BackLink title={`${car.make} ${car.model}`} onPress={() => leave(nav.back)} /><Text style={textStyles.title}>Новый визит</Text><Text style={styles.subtitle}>{[car.make, car.model, car.plate, car.plateRegion].filter(Boolean).join(' · ')}</Text>
    <Card><View style={styles.headingRow}><FileText size={22} color={colors.accent} /><Text style={textStyles.heading}>Заказ-наряд</Text></View>{client ? <View style={styles.clientCar}><Users size={17} color={colors.muted} /><Text style={styles.body}>{client.name}</Text></View> : null}<Field label="Название визита"><Input testID="work-order.title" accessibilityLabel="Название визита сервиса" value={title} onChangeText={value => edit(setTitle, value)} placeholder="Например, плановое обслуживание" maxLength={255} /></Field><Field label="Дата, ГГГГ-ММ-ДД"><Input accessibilityLabel="Дата визита" value={date} onChangeText={value => edit(setDate, value)} keyboardType="numbers-and-punctuation" maxLength={10} /></Field><Field label="Пробег, км"><Input accessibilityLabel="Пробег при визите" value={mileage} onChangeText={value => edit(setMileage, value)} keyboardType="number-pad" /></Field></Card>
    <Card><Text style={textStyles.heading}>Выполненные работы</Text><OrderLines kind="work" lines={works} onChange={value => { setWorks(value); setDirty(true) }} /></Card>
    <Card><Text style={textStyles.heading}>Материалы и запчасти</Text><OrderLines kind="part" lines={parts} onChange={value => { setParts(value); setDirty(true) }} /></Card>
    <Card><Text style={textStyles.heading}>Комментарий и гарантия</Text><Field label="Комментарий к визиту"><Input accessibilityLabel="Комментарий к визиту сервиса" value={note} onChangeText={value => edit(setNote, value)} multiline maxLength={10000} placeholder="Что важно знать владельцу" /></Field><Field label="Гарантийные условия"><Input accessibilityLabel="Гарантия по заказ-наряду" value={warranty} onChangeText={value => edit(setWarranty, value)} multiline maxLength={5000} /></Field></Card>
    <Card><View style={styles.summaryRow}><Text style={textStyles.muted}>Работы</Text><Text style={styles.body}>{rub(totals.worksRub)}</Text></View><View style={styles.summaryRow}><Text style={textStyles.muted}>Материалы</Text><Text style={styles.body}>{rub(totals.partsRub)}</Text></View><View style={styles.line} /><View style={styles.summaryRow}><Text style={textStyles.heading}>Итого</Text><Text style={styles.total}>{rub(totals.total)}</Text></View><Button title="Предпросмотр заказ-наряда" variant="outline" icon={FileText} onPress={() => setPreview(true)} /></Card>
    <ErrorNotice error={error} /><Button testID="work-order.save" title="Сохранить черновик" icon={Check} onPress={async () => { if (await save()) { nav.setGuard?.(null); Alert.alert('Черновик сохранён', 'Запись и заказ-наряд сохранены на устройстве. На сервер они не отправлены.'); nav.replace({ name: 'history', carId: car.id }) } }} /><LocalNotice />
    <Modal visible={preview} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setPreview(false)}><View style={[styles.modal, { paddingTop: Math.max(insets.top, 20) }]}><View style={styles.headingRow}><Text style={[textStyles.heading, styles.flex]}>Предпросмотр</Text><IconButton icon={X} label="Закрыть заказ-наряд" onPress={() => setPreview(false)} /></View><ScrollView contentContainerStyle={[styles.modalContent, { paddingBottom: insets.bottom + 24 }]}><Card><Text style={textStyles.title}>{company.name || 'Сервис Carpas'}</Text><Text style={styles.small}>{[company.legalName, company.inn && `ИНН ${company.inn}`, company.address, company.phone].filter(Boolean).join('\n')}</Text><View style={styles.line} /><Text style={textStyles.heading}>Заказ-наряд</Text><Badge kind="warning">Локальный черновик</Badge><Text style={styles.body}>{title || 'Название визита не указано'}</Text><Text style={styles.small}>{date} · {km(numeric(mileage))}</Text><Text style={styles.body}>{car.make} {car.model}</Text><Text style={styles.small}>{[car.plate, car.plateRegion].filter(Boolean).join(' ')}{car.vin ? `\nVIN: ${car.vin}` : ''}{client ? `\nКлиент: ${client.name}` : ''}</Text>{works.filter(line => line.title.trim()).length ? <Text style={styles.clientName}>Работы</Text> : null}{works.filter(line => line.title.trim()).map(line => <View key={line.id} style={styles.summaryRow}><Text style={[styles.body, styles.flex]}>{line.title} · {line.qty}</Text><Text style={styles.body}>{rub((numeric(line.qty) || 0) * (numeric(line.price) || 0))}</Text></View>)}{parts.filter(line => line.title.trim()).length ? <Text style={styles.clientName}>Материалы</Text> : null}{parts.filter(line => line.title.trim()).map(line => <View key={line.id} style={styles.summaryRow}><Text style={[styles.body, styles.flex]}>{line.title} · {line.qty}</Text><Text style={styles.body}>{rub(Math.max(0, (numeric(line.qty) || 0) * (numeric(line.price) || 0) - (numeric(line.discount) || 0)))}</Text></View>)}<View style={styles.line} /><View style={styles.summaryRow}><Text style={textStyles.heading}>Итого</Text><Text style={styles.total}>{rub(totals.total)}</Text></View>{note ? <Text style={styles.body}>{note}</Text> : null}{warranty ? <><Text style={styles.clientName}>Гарантия</Text><Text style={textStyles.muted}>{warranty}</Text></> : null}</Card><Text style={styles.centerMuted}>Предпросмотр формы. Документ не опубликован и не отправлен клиенту.</Text></ScrollView></View></Modal>
  </View>
}

const styles = StyleSheet.create({
  screen: { gap: 16, paddingTop: 6 }, flex: { flex: 1 }, headingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }, subtitle: { color: colors.muted, fontSize: 13, lineHeight: 21, marginTop: 3 },
  body: { color: colors.text, fontSize: 14, lineHeight: 22 }, small: { color: colors.muted, fontSize: 12, lineHeight: 19 }, centerMuted: { color: colors.muted, fontSize: 13, lineHeight: 21, textAlign: 'center' },
  notice: { flexDirection: 'row', gap: 10, padding: 14, backgroundColor: colors.elevated, borderRadius: 14, alignItems: 'flex-start' }, noticeText: { flex: 1, color: colors.secondary, fontSize: 12, lineHeight: 19 },
  error: { padding: 13, backgroundColor: colors.dangerSoft, borderRadius: 12 }, errorText: { color: colors.danger, fontSize: 13, lineHeight: 21 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, metric: { flexBasis: '46%', flexGrow: 1, gap: 5, padding: 16, minHeight: 113 }, metricValue: { color: colors.text, fontSize: 30, lineHeight: 37, fontWeight: '400' }, metricTitle: { color: colors.secondary, fontSize: 13, lineHeight: 19 },
  menuCard: { padding: 4, gap: 0 }, line: { height: 1, backgroundColor: colors.borderSubtle }, search: { backgroundColor: colors.field, borderRadius: 12, borderWidth: 1, borderColor: colors.borderSubtle, flexDirection: 'row', alignItems: 'center', paddingLeft: 13, gap: 4 }, searchInput: { flex: 1, backgroundColor: 'transparent', borderWidth: 0, paddingLeft: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { minHeight: 42, borderRadius: 11, paddingHorizontal: 13, paddingVertical: 10, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' }, chipActive: { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft }, chipText: { color: colors.muted, fontSize: 12, lineHeight: 18 }, chipTextActive: { color: colors.accent, fontWeight: '500' },
  clientTop: { flexDirection: 'row', gap: 12, alignItems: 'center' }, avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }, avatarText: { color: colors.primary, fontSize: 16, fontWeight: '500' }, avatarLarge: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }, avatarLargeText: { color: colors.primary, fontSize: 23 }, clientName: { color: colors.text, fontSize: 16, lineHeight: 24, fontWeight: '500' },
  clientCar: { flexDirection: 'row', gap: 9, alignItems: 'center', flexWrap: 'wrap' }, summaryRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }, empty: { alignItems: 'center', gap: 13, paddingVertical: 30 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 15 }, techIcon: { width: 42, height: 42, backgroundColor: colors.elevated, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, bullets: { gap: 9 }, bulletRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' }, bulletDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.accent, marginTop: 9 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, paddingVertical: 7, minHeight: 44 }, stepNumber: { width: 28, height: 28, borderRadius: 9, backgroundColor: colors.elevated, alignItems: 'center', justifyContent: 'center' }, stepNumberText: { color: colors.accent, fontSize: 12, fontWeight: '500' }, stepDone: { backgroundColor: colors.primary }, completedText: { color: colors.muted, textDecorationLine: 'line-through' },
  tableRow: { flexDirection: 'row', gap: 6, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }, tableCell: { flex: 1, color: colors.secondary, fontSize: 12, lineHeight: 19 }, tableHead: { fontWeight: '600', color: colors.text },
  fieldsRow: { flexDirection: 'row', gap: 12 }, orderLines: { gap: 16 }, orderLine: { gap: 11, paddingBottom: 17, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }, total: { color: colors.primary, fontSize: 23, lineHeight: 30 },
  modal: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 16 }, modalContent: { paddingTop: 18, paddingBottom: 28, gap: 14 },
})
