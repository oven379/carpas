import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Alert, Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView,
  StyleSheet, Switch, Text, View, Image,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  ArrowDownLeft, ArrowUpRight, Bell, CalendarDays, CarFront, Check, CheckCheck, ChevronDown,
  ChevronUp, CircleHelp, ClipboardList, Fingerprint, Gauge, LockKeyhole, MessageSquare,
  Plus, Save, ShieldCheck, Wrench, X,
} from 'lucide-react-native'
import * as LocalAuthentication from 'expo-local-authentication'
import * as ImagePicker from 'expo-image-picker'
import { useWorkspace } from '../data/WorkspaceProvider'
import { useCarpas } from '../data/CarpasProvider'
import type { CarRecord } from '../domain/types'
import type { MaintenanceItem, Request } from '../domain/workspace'
import type { LeaveGuard, Navigation } from './navigation'
import { colors } from '../design/tokens'
import { BackLink, Badge, Button, Card, Field, Input, MenuRow, textStyles } from './primitives'

const integer = (value: number) => new Intl.NumberFormat('ru-RU').format(value)
const dateText = (value: string) => {
  const date = new Date(value)
  return value && Number.isFinite(date.getTime()) ? date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Не указано'
}
const today = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const dayInput = (value: string) => {
  if (!value) return ''
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : ''
}
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Не удалось сохранить данные. Повторите попытку.'

function Feedback({ error, success }: { error?: string; success?: string }) {
  if (!error && !success) return null
  return <View accessibilityRole={error ? 'alert' : undefined} accessibilityLiveRegion="polite" style={[styles.feedback, { backgroundColor: error ? colors.dangerSoft : colors.successSoft }]}><Text style={[styles.feedbackText, { color: error ? colors.danger : colors.success }]}>{error || success}</Text></View>
}
function LocalNote({ children = 'Изменения сохраняются на этом устройстве. Серверные данные не изменяются.' }: { children?: string }) {
  return <View style={styles.localNote}><ShieldCheck size={17} color={colors.accent} /><Text style={styles.localNoteText}>{children}</Text></View>
}
function Title({ nav, title, caption, backTitle }: { nav: Navigation; title: string; caption?: string; backTitle?: string }) {
  return <><BackLink title={backTitle} onPress={nav.back} /><Text accessibilityRole="header" style={textStyles.title}>{title}</Text>{caption ? <Text style={styles.subtitle}>{caption}</Text> : null}</>
}
function Chip({ label, selected, onPress, testID }: { label: string; selected: boolean; onPress(): void; testID?: string }) {
  return <Pressable testID={testID} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}><Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text></Pressable>
}
function Empty({ title, text, icon: Icon = ClipboardList }: { title: string; text: string; icon?: typeof ClipboardList }) {
  return <Card style={styles.empty}><Icon color={colors.muted} size={36} strokeWidth={1.3} /><Text style={textStyles.heading}>{title}</Text><Text style={styles.emptyText}>{text}</Text></Card>
}
function useFormGuard(nav: Navigation, dirty: boolean, busy: boolean, save?: () => Promise<boolean>) {
  const leave = useCallback<LeaveGuard>((next) => {
    if (busy) return
    if (!dirty) { next(); return }
    Alert.alert('Сохранить изменения?', 'В форме есть несохранённые изменения.', [
      { text: 'Продолжить редактирование', style: 'cancel' },
      { text: 'Не сохранять', style: 'destructive', onPress: next },
      ...(save ? [{ text: 'Сохранить', onPress: () => { void save().then(saved => { if (saved) next() }) } }] : []),
    ])
  }, [busy, dirty, save])
  useEffect(() => { nav.setGuard?.(leave); return () => nav.setGuard?.(null) }, [leave, nav])
  return () => leave(nav.back)
}

export function MaintenanceScreen({ car, nav }: { car: CarRecord; nav: Navigation }) {
  const { maintenanceByCar, saveMaintenance } = useWorkspace()
  const insets = useSafeAreaInsets()
  const storedItems = maintenanceByCar[car.id] || []
  const categories = { oil: 'Замена масла / ТО', inspection: 'Тех. осмотр', wash: 'Мойка / Детейлинг' }
  const items: MaintenanceItem[] = Object.entries(categories).map(([category, title]) => storedItems.find(item => item.category === category) || { category, title, completedAt: '', completedMileageKm: 0, intervalKm: category === 'oil' ? 7500 : null, remainingKm: null, remainingDays: null, progress: 0, status: 'ok' })
  const [selected, setSelected] = useState<MaintenanceItem | null>(null)
  const [editBaseline, setEditBaseline] = useState('')
  const [date, setDate] = useState('')
  const [mileage, setMileage] = useState('')
  const [interval, setInterval] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const edit = (item: MaintenanceItem) => {
    const initialDate = dayInput(item.completedAt) || today()
    const initialMileage = String(item.completedAt ? item.completedMileageKm : car.mileageKm)
    const initialInterval = String(item.intervalKm || 7500)
    setError(''); setSelected(item); setDate(initialDate); setMileage(initialMileage); setInterval(initialInterval)
    setEditBaseline(JSON.stringify([initialDate, initialMileage, initialInterval]))
  }
  const save = async (completedToday = false) => {
    if (!selected || busy) return
    const dateValue = completedToday ? today() : date.trim()
    const parsedDate = new Date(`${dateValue}T12:00:00`)
    const km = completedToday ? car.mileageKm : Number(mileage)
    const intervalKm = Number(interval)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue) || !Number.isFinite(parsedDate.getTime()) || dayInput(parsedDate.toISOString()) !== dateValue || dateValue > today()) { setError('Укажите дату обслуживания не позднее сегодняшней.'); return }
    if ((!completedToday && !mileage.trim()) || !Number.isInteger(km) || km < 0 || km > 100000000) { setError('Укажите пробег целым числом от 0 до 100 000 000 км.'); return }
    if (selected.category === 'oil' && (!Number.isInteger(intervalKm) || intervalKm < 100 || intervalKm > 100000)) { setError('Интервал замены масла — от 100 до 100 000 км.'); return }
    setBusy(true); setError(''); Keyboard.dismiss()
    try {
      await saveMaintenance(car.id, selected.category, { completedAt: parsedDate.toISOString(), completedMileageKm: km, ...(selected.category === 'oil' ? { intervalKm } : {}) })
      setSelected(null); setSuccess('Данные обслуживания сохранены на устройстве.')
    } catch (caught) { setError(errorText(caught)) } finally { setBusy(false) }
  }
  const closeEditor = () => {
    if (busy) return
    if (JSON.stringify([date, mileage, interval]) === editBaseline) { setSelected(null); return }
    Alert.alert('Сохранить обслуживание?', 'Вы изменили данные обслуживания.', [
      { text: 'Продолжить', style: 'cancel' }, { text: 'Не сохранять', style: 'destructive', onPress: () => setSelected(null) },
      { text: 'Сохранить', onPress: () => { void save() } },
    ])
  }
  return <View testID="owner.maintenance" style={styles.screen}>
    <Title nav={nav} title="Обслуживание" caption={`${car.make} ${car.model} · ${integer(car.mileageKm)} км`} />
    <Feedback success={success} />
    {items.length ? items.map(item => {
      const recorded = Boolean(item.completedAt)
      const tint = !recorded ? colors.muted : item.status === 'overdue' ? colors.danger : item.status === 'soon' ? colors.warning : colors.success
      const progress = Math.max(0, Math.min(1, item.progress || 0))
      return <Card key={item.category} testID={`maintenance.${item.category}`}><View style={styles.headingRow}><View style={styles.iconTitle}><Wrench size={20} color={colors.accent} /><Text style={[textStyles.heading, styles.flex]}>{item.title}</Text></View><Badge kind={!recorded ? 'neutral' : item.status === 'overdue' || item.status === 'soon' ? 'warning' : 'success'}>{!recorded ? 'Нет отметки' : item.status === 'overdue' ? 'Пора пройти' : item.status === 'soon' ? 'Скоро' : 'В порядке'}</Badge></View>
        <Text style={[styles.remaining, { color: tint }]}>{item.remainingKm !== null ? item.remainingKm > 0 ? `Осталось ${integer(item.remainingKm)} км` : 'Пора обновить обслуживание' : item.remainingDays !== null ? item.remainingDays > 0 ? `Осталось ${integer(item.remainingDays)} дней` : 'Срок обслуживания подошёл' : 'Укажите последнее обслуживание'}</Text>
        <View accessibilityRole="progressbar" accessibilityLabel={`Ресурс: ${item.title}`} accessibilityValue={recorded ? { min: 0, max: 100, now: Math.round(progress * 100) } : { text: 'Ресурс не рассчитан' }} style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%`, backgroundColor: tint }]} /></View>
        <View style={styles.metaRows}><Text style={textStyles.muted}>Последнее обслуживание: {dateText(item.completedAt)}</Text>{item.category === 'oil' ? <Text style={textStyles.muted}>{integer(item.completedMileageKm || 0)} км · интервал {integer(item.intervalKm || 7500)} км</Text> : <Text style={textStyles.muted}>{item.category === 'inspection' ? 'Каждые 3 месяца' : 'Каждые 14 дней'}</Text>}</View>
        <Button title="Обновить данные" variant="outline" icon={CalendarDays} testID={`maintenance.edit.${item.category}`} onPress={() => edit(item)} />
      </Card>
    }) : <Empty icon={Gauge} title="Данные обслуживания не загружены" text="Подключитесь к интернету и обновите гараж. Сохранённые сроки будут доступны без сети." />}
    <LocalNote />
    <Modal visible={selected !== null} transparent animationType="slide" onRequestClose={closeEditor}>
      <View style={styles.modalScrim}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalKeyboard}><View accessibilityViewIsModal style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, 20) }]}><View style={styles.headingRow}><Text accessibilityRole="header" style={[textStyles.heading, styles.flex]}>{selected?.title || 'Обслуживание'}</Text><Pressable disabled={busy} accessibilityRole="button" accessibilityLabel="Закрыть обслуживание" onPress={closeEditor} style={styles.close}><X size={23} color={colors.secondary} /></Pressable></View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalBody}>
          <Field label="Дата последнего обслуживания"><Input testID="maintenance.date" accessibilityLabel="Дата последнего обслуживания" value={date} onChangeText={setDate} placeholder="ГГГГ-ММ-ДД" maxLength={10} keyboardType="numbers-and-punctuation" editable={!busy} /></Field>
          <Field label="Пробег на тот момент, км"><Input testID="maintenance.mileage" accessibilityLabel="Пробег последнего обслуживания" value={mileage} onChangeText={setMileage} keyboardType="number-pad" editable={!busy} /></Field>
          {selected?.category === 'oil' ? <Field label="Интервал замены масла, км"><Input accessibilityLabel="Интервал замены масла" value={interval} onChangeText={setInterval} keyboardType="number-pad" editable={!busy} /></Field> : null}
          <Feedback error={error} /><Button testID="maintenance.save" title="Сохранить на устройстве" icon={Save} disabled={busy} onPress={() => save()} /><Button title="Выполнено сегодня" variant="outline" icon={Check} disabled={busy} onPress={() => save(true)} /><Text style={textStyles.muted}>Отметка использует текущий пробег автомобиля. Серверная история не изменяется.</Text>
        </ScrollView>
      </View></KeyboardAvoidingView></View>
    </Modal>
  </View>
}

const zones: Record<string, string> = { engine: 'Под капотом', front: 'Передняя часть', rear: 'Задняя часть', left: 'Левая сторона', right: 'Правая сторона', roof: 'Крыша', cabin: 'Салон', wheels: 'Колёса и тормоза', whole: 'Весь автомобиль', other: 'Другое' }
export function WishlistScreen({ car, nav }: { car: CarRecord; nav: Navigation }) {
  const { wishlistByCar, addWishlist, completeWishlist } = useWorkspace()
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [zone, setZone] = useState('whole')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const items = wishlistByCar[car.id] || []
  const active = items.filter(item => !item.completed)
  const completed = items.filter(item => item.completed)
  const save = useCallback(async () => {
    if (!title.trim()) { setError('Введите название работы.'); return false }
    setBusy(true); setError('')
    try { await addWishlist({ carId: car.id, title: title.trim(), zone, note: note.trim() }); setAdding(false); setTitle(''); setNote(''); setSuccess('План сохранён на устройстве.'); Keyboard.dismiss(); return true }
    catch (caught) { setError(errorText(caught)); return false } finally { setBusy(false) }
  }, [addWishlist, car.id, note, title, zone])
  const back = useFormGuard(nav, adding && Boolean(title.trim() || note.trim()), busy, save)
  const complete = async (id: string) => {
    if (busy) return
    setBusy(true); setError('')
    try { await completeWishlist(id); setSuccess('Работа отмечена выполненной на устройстве.') } catch (caught) { setError(errorText(caught)) } finally { setBusy(false) }
  }
  return <View testID="owner.wishlist" style={styles.screen}>
    <BackLink title={`${car.make} ${car.model}`} onPress={back} /><Text accessibilityRole="header" style={textStyles.title}>Планы работ</Text><Text style={styles.subtitle}>Что хочется сделать для автомобиля</Text>
    <Feedback error={error} success={success} />
    <Card><View style={styles.iconTitle}><CarFront size={35} color={colors.primary} strokeWidth={1.3} /><View style={styles.flex}><Text style={textStyles.heading}>{car.make} {car.model}</Text><Text style={textStyles.muted}>{active.length ? `${active.length} работ в планах` : 'Ваши планы по автомобилю'}</Text></View></View><Image source={require('../../assets/wishlist-car-top.png')} resizeMode="contain" style={{ width: '100%', aspectRatio: 1068 / 590 }} accessibilityLabel="Схема автомобиля для планирования работ" /><Button testID="wishlist.add" title="Запланировать работу" icon={Plus} variant="outline" onPress={() => { setAdding(true); setSuccess(''); setError('') }} /></Card>
    {adding ? <Card><Text style={textStyles.heading}>Новая работа</Text><Field label="Название"><Input testID="wishlist.title" accessibilityLabel="Название работы" value={title} onChangeText={setTitle} maxLength={120} placeholder="Например, обновить защиту кузова" editable={!busy} /></Field><Field label="Область автомобиля"><View style={styles.chips}>{Object.entries(zones).map(([key, label]) => <Chip key={key} label={label} selected={zone === key} onPress={() => setZone(key)} />)}</View></Field><Field label="Комментарий"><Input accessibilityLabel="Комментарий к плану" value={note} onChangeText={setNote} multiline maxLength={500} placeholder="Детали, материалы или пожелания" editable={!busy} /></Field><Button testID="wishlist.save" title="Сохранить план" icon={Check} onPress={save} disabled={busy} /></Card> : null}
    {active.length ? active.map(item => <Card key={item.id}><Text style={styles.itemTitle}>{item.title}</Text><Text style={textStyles.muted}>{zones[item.zone] || item.zone || 'Весь автомобиль'}</Text>{item.note ? <Text style={textStyles.body}>{item.note}</Text> : null}<Button testID={`wishlist.complete.${item.id}`} title="Отметить выполненной" icon={Check} variant="outline" disabled={busy} onPress={() => complete(item.id)} /></Card>) : !adding ? <Empty icon={Wrench} title="Свободное место для новых планов" text="Добавьте работу, выберите область автомобиля и сохраните пожелания. План останется на устройстве без интернета." /> : null}
    {completed.length ? <View style={styles.list}><Text style={styles.sectionLabel}>Выполнено</Text>{completed.map(item => <Card key={item.id}><View style={styles.iconTitle}><Check size={19} color={colors.success} /><Text style={[styles.itemTitle, styles.flex]}>{item.title}</Text></View><Text style={textStyles.muted}>{zones[item.zone] || 'Весь автомобиль'}</Text></Card>)}</View> : null}
    <LocalNote />
  </View>
}

export function CarFormScreen({ car, nav }: { car?: CarRecord; nav: Navigation }) {
  const { saveCar } = useWorkspace()
  const initial = useRef({ make: car?.make || '', model: car?.model || '', year: car?.year ? String(car.year) : '', mileage: car?.mileageKm !== undefined ? String(car.mileageKm) : '', vin: car?.vin || '', plate: car?.plate || '', plateRegion: car?.plateRegion || '', color: car?.color || '', hero: car?.hero || '' }).current
  const [values, setValues] = useState(initial)
  const [baseline, setBaseline] = useState(JSON.stringify(initial))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const savedCar = useRef<CarRecord | null>(null)
  const field = (key: keyof typeof initial, value: string) => { setValues(previous => ({ ...previous, [key]: value })); setError('') }
  const choosePhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [16, 10], quality: .85 })
      if (!result.canceled && result.assets[0]?.uri) field('hero', result.assets[0].uri)
    } catch { setError('Не удалось открыть медиатеку. Разрешите доступ к фото в настройках устройства и повторите попытку.') }
  }
  const save = useCallback(async () => {
    if (!values.make.trim() || !values.model.trim()) { setError('Укажите марку и модель автомобиля.'); return false }
    const year = Number(values.year)
    const mileageKm = Number(values.mileage)
    const vin = values.vin.trim().toUpperCase()
    if (!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear() + 1) { setError('Укажите корректный год выпуска.'); return false }
    if (!values.mileage.trim() || !Number.isInteger(mileageKm) || mileageKm < 0 || mileageKm > 100000000) { setError('Укажите пробег целым числом, не меньше нуля.'); return false }
    if (vin && !/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) { setError('VIN должен состоять из 17 латинских букв и цифр, без I, O и Q.'); return false }
    if (values.plateRegion.trim() && !/^\d{2,3}$/.test(values.plateRegion.trim())) { setError('Регион номера должен содержать 2 или 3 цифры.'); return false }
    setBusy(true); setError(''); Keyboard.dismiss()
    try { const result = await saveCar({ ...car, make: values.make.trim(), model: values.model.trim(), year, mileageKm, vin, plate: values.plate.trim().toUpperCase(), plateRegion: values.plateRegion.trim(), color: values.color.trim(), hero: values.hero }); savedCar.current = result; setBaseline(JSON.stringify(values)); return true }
    catch (caught) { setError(errorText(caught)); return false } finally { setBusy(false) }
  }, [car, saveCar, values])
  const back = useFormGuard(nav, JSON.stringify(values) !== baseline, busy, save)
  const saveAndOpen = async () => {
    if (await save()) {
      const record = savedCar.current
      if (record) nav.replace({ name: 'car', carId: record.id })
    }
  }
  return <View testID="owner.car-form" style={styles.screen}>
    <BackLink title={car ? 'К автомобилю' : 'В гараж'} onPress={back} /><Text accessibilityRole="header" style={textStyles.title}>{car ? 'Редактировать автомобиль' : 'Новый автомобиль'}</Text><Text style={styles.subtitle}>Основные данные и характеристики</Text>
    <Feedback error={error} />
    <Card>{values.hero ? <Image source={{ uri: values.hero }} style={{ width: '100%', aspectRatio: 1.6, borderRadius: 14 }} resizeMode="cover" accessibilityLabel="Обложка автомобиля" /> : <View style={{ alignItems: 'center', paddingVertical: 22, gap: 10 }}><CarFront size={42} strokeWidth={1.2} color={colors.muted} /><Text style={textStyles.muted}>Фотография автомобиля</Text></View>}<Button testID="car-form.photo" title={values.hero ? 'Выбрать другое фото' : 'Выбрать фото'} variant="outline" icon={Plus} disabled={busy} onPress={choosePhoto} /><Text style={textStyles.muted}>Фотография сохранится на устройстве вместе с автомобилем.</Text></Card>
    <Card><Field label="Марка"><Input testID="car-form.make" accessibilityLabel="Марка автомобиля" value={values.make} onChangeText={value => field('make', value)} maxLength={80} placeholder="Lexus" editable={!busy} /></Field><Field label="Модель"><Input testID="car-form.model" accessibilityLabel="Модель автомобиля" value={values.model} onChangeText={value => field('model', value)} maxLength={100} placeholder="RX 350" editable={!busy} /></Field><View style={styles.twoFields}><View style={styles.flex}><Field label="Год выпуска"><Input testID="car-form.year" accessibilityLabel="Год выпуска" value={values.year} onChangeText={value => field('year', value)} keyboardType="number-pad" maxLength={4} placeholder="2019" editable={!busy} /></Field></View><View style={styles.flex}><Field label="Пробег, км"><Input testID="car-form.mileage" accessibilityLabel="Пробег автомобиля" value={values.mileage} onChangeText={value => field('mileage', value)} keyboardType="number-pad" maxLength={9} placeholder="0" editable={!busy} /></Field></View></View><Field label="VIN" hint="17 символов. Можно оставить пустым."><Input testID="car-form.vin" accessibilityLabel="VIN автомобиля" value={values.vin} onChangeText={value => field('vin', value.toUpperCase())} autoCapitalize="characters" autoCorrect={false} maxLength={17} placeholder="Введите VIN" editable={!busy} /></Field><View style={styles.twoFields}><View style={[styles.flex, { flex: 2 }]}><Field label="Госномер"><Input accessibilityLabel="Государственный номер" value={values.plate} onChangeText={value => field('plate', value.toUpperCase())} autoCapitalize="characters" maxLength={12} placeholder="А123АА" editable={!busy} /></Field></View><View style={styles.flex}><Field label="Регион"><Input accessibilityLabel="Регион номера" value={values.plateRegion} onChangeText={value => field('plateRegion', value)} keyboardType="number-pad" maxLength={3} placeholder="77" editable={!busy} /></Field></View></View><Field label="Цвет"><Input accessibilityLabel="Цвет автомобиля" value={values.color} onChangeText={value => field('color', value)} maxLength={50} placeholder="Например, белый" editable={!busy} /></Field><Button testID="car-form.save" title={car ? 'Сохранить изменения' : 'Добавить в гараж'} icon={Check} disabled={busy} onPress={saveAndOpen} /></Card>
    <LocalNote>Автомобиль сохраняется в локальном гараже. Добавление или привязка на сервере этой операцией не выполняется.</LocalNote>
  </View>
}

export function ProfileEditScreen({ nav }: { nav: Navigation }) {
  const { profile, saveProfile } = useWorkspace()
  const initial = useRef({ name: profile.name, phone: profile.phone, city: profile.city, garagePrivate: profile.garagePrivate }).current
  const [values, setValues] = useState(initial)
  const [baseline, setBaseline] = useState(JSON.stringify(initial))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const save = useCallback(async () => {
    if (!values.name.trim()) { setError('Укажите имя.'); return false }
    const digits = values.phone.replace(/\D/g, '')
    if (digits && (digits.length < 10 || digits.length > 15)) { setError('Проверьте номер телефона. Укажите от 10 до 15 цифр.'); return false }
    setBusy(true); setError(''); setSuccess(''); Keyboard.dismiss()
    try { await saveProfile({ ...values, name: values.name.trim(), phone: values.phone.trim(), city: values.city.trim() }); setBaseline(JSON.stringify(values)); setSuccess('Профиль сохранён на устройстве.'); return true }
    catch (caught) { setError(errorText(caught)); return false } finally { setBusy(false) }
  }, [saveProfile, values])
  const back = useFormGuard(nav, JSON.stringify(values) !== baseline, busy, save)
  return <View testID="owner.profile" style={styles.screen}>
    <BackLink onPress={back} /><Text accessibilityRole="header" style={textStyles.title}>Профиль</Text><Text style={styles.subtitle}>Ваши данные и приватность гаража</Text><Feedback error={error} success={success} />
    <Card><Field label="Имя"><Input testID="profile.name" accessibilityLabel="Ваше имя" value={values.name} onChangeText={name => setValues(previous => ({ ...previous, name }))} maxLength={100} editable={!busy} /></Field><Field label="Почта" hint="Используется для входа в аккаунт"><Input accessibilityLabel="Почта аккаунта, только чтение" value={profile.email} editable={false} autoCapitalize="none" /></Field><Field label="Телефон"><Input testID="profile.phone" accessibilityLabel="Номер телефона" value={values.phone} onChangeText={phone => setValues(previous => ({ ...previous, phone }))} keyboardType="phone-pad" maxLength={24} placeholder="+7 999 123-45-67" editable={!busy} /></Field><Field label="Город"><Input testID="profile.city" accessibilityLabel="Город гаража" value={values.city} onChangeText={city => setValues(previous => ({ ...previous, city }))} maxLength={100} placeholder="Ваш город" editable={!busy} /></Field></Card>
    <Card><View style={styles.switchRow}><View style={styles.flex}><Text style={styles.itemTitle}>Закрытый гараж</Text><Text style={textStyles.muted}>Сохраняет ваш выбор приватности в приложении. Публичный доступ на сайте этой настройкой не изменяется.</Text></View><Switch accessibilityLabel="Закрытый гараж на устройстве" value={values.garagePrivate} onValueChange={garagePrivate => setValues(previous => ({ ...previous, garagePrivate }))} disabled={busy} trackColor={{ false: colors.border, true: colors.primary }} thumbColor={colors.surface} /></View></Card>
    <Button testID="profile.save" title="Сохранить профиль" icon={Check} disabled={busy} onPress={save} /><LocalNote />
  </View>
}

const requestStatus = { pending: 'Ожидает решения', accepted: 'Принято на устройстве', rejected: 'Отклонено на устройстве' }
export function RequestsScreen({ nav }: { nav: Navigation }) {
  const { requests, reviewRequest } = useWorkspace()
  const [filter, setFilter] = useState<'incoming' | 'outgoing' | 'all'>('incoming')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const visible = requests.filter(request => filter === 'all' || request.direction === filter).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const review = (request: Request, status: 'accepted' | 'rejected') => Alert.alert(status === 'accepted' ? 'Принять заявку на устройстве?' : 'Отклонить заявку на устройстве?', 'Решение сохранится локально. Другой участник не получит его, пока оно не отправлено на сервер.', [
    { text: 'Отмена', style: 'cancel' }, { text: status === 'accepted' ? 'Сохранить принятие' : 'Сохранить отклонение', style: status === 'rejected' ? 'destructive' : 'default', onPress: () => { void (async () => { setBusy(request.id); setError(''); try { await reviewRequest(request.id, status); setSuccess('Решение по заявке сохранено на устройстве.') } catch (caught) { setError(errorText(caught)) } finally { setBusy('') } })() } },
  ])
  return <View testID="owner.requests" style={styles.screen}><Title nav={nav} title="Заявки" caption="Подключение автомобилей и доступ к истории" /><View style={styles.chips}>{([{ key: 'incoming', label: 'Входящие' }, { key: 'outgoing', label: 'Исходящие' }, { key: 'all', label: 'Все' }] as const).map(item => <Chip key={item.key} label={item.label} selected={filter === item.key} onPress={() => setFilter(item.key)} />)}</View><Feedback error={error} success={success} />
    {visible.length ? visible.map(request => <Card key={request.id}><View style={styles.headingRow}><View style={styles.iconTitle}>{request.direction === 'incoming' ? <ArrowDownLeft size={18} color={colors.accent} /> : <ArrowUpRight size={18} color={colors.accent} />}<Text style={[styles.itemTitle, styles.flex]}>{request.title}</Text></View><Badge kind={request.status === 'accepted' ? 'success' : request.status === 'rejected' ? 'warning' : 'neutral'}>{requestStatus[request.status]}</Badge></View><Text style={styles.itemTitle}>{request.carName}</Text><Text style={textStyles.body}>{request.description}</Text><Text style={textStyles.muted}>{dateText(request.createdAt)}</Text>{request.direction === 'incoming' && request.status === 'pending' ? <View style={styles.actionRow}><Button title="Принять" testID={`request.accept.${request.id}`} icon={Check} onPress={() => review(request, 'accepted')} disabled={Boolean(busy)} style={styles.flex} /><Button title="Отклонить" variant="outline" onPress={() => review(request, 'rejected')} disabled={Boolean(busy)} style={styles.flex} /></View> : null}</Card>) : <Empty icon={ClipboardList} title={filter === 'outgoing' ? 'Исходящих заявок нет' : 'Заявок пока нет'} text="Заявки на подключение и передачу доступа появятся здесь после обновления данных." />}
    <LocalNote>Решения по заявкам сохраняются на устройстве и пока не меняют права доступа на сервере.</LocalNote>
  </View>
}

export function NotificationsScreen({ nav }: { nav: Navigation }) {
  const { notifications, markNotificationRead } = useWorkspace()
  const [filter, setFilter] = useState<'new' | 'all'>('new')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const unread = notifications.filter(item => !item.readAt)
  const items = notifications.filter(item => filter === 'all' || !item.readAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const read = async (id?: string) => {
    if (busy) return
    setBusy(true); setError('')
    try { for (const item of id ? notifications.filter(notice => notice.id === id && !notice.readAt) : unread) await markNotificationRead(item.id); setSuccess('Отметки о прочтении сохранены на устройстве.') }
    catch (caught) { setError(errorText(caught)) } finally { setBusy(false) }
  }
  return <View testID="owner.notifications" style={styles.screen}><Title nav={nav} title="Уведомления" caption={unread.length ? `${unread.length} непрочитанных` : 'Всё важное о вашем автомобиле'} /><View style={styles.headingRow}><View style={styles.chips}><Chip label={`Новые${unread.length ? ` · ${unread.length}` : ''}`} selected={filter === 'new'} onPress={() => setFilter('new')} /><Chip label="Все" selected={filter === 'all'} onPress={() => setFilter('all')} /></View>{unread.length ? <Button testID="notifications.read-all" title="Прочитать все" variant="quiet" icon={CheckCheck} disabled={busy} onPress={() => read()} style={styles.compact} /> : null}</View><Feedback error={error} success={success} />
    {items.length ? items.map(item => <Card key={item.id}><View style={styles.iconTitle}><Bell size={20} color={item.readAt ? colors.muted : colors.accent} /><Text style={[styles.itemTitle, styles.flex]}>{item.title}</Text>{!item.readAt ? <View accessible accessibilityLabel="Новое уведомление" style={styles.unreadDot} /> : null}</View><Text style={textStyles.body}>{item.body}</Text><Text style={textStyles.muted}>{dateText(item.createdAt)}</Text>{!item.readAt ? <Button testID={`notification.read.${item.id}`} title="Отметить прочитанным" variant="outline" icon={Check} disabled={busy} onPress={() => read(item.id)} /> : <Text style={styles.localCaption}>Прочитано на устройстве</Text>}</Card>) : <Empty icon={Bell} title={filter === 'new' ? 'Новых уведомлений нет' : 'Уведомлений пока нет'} text={filter === 'new' ? 'Все сохранённые уведомления прочитаны. Можно открыть вкладку «Все».' : 'Обновите данные при подключении к интернету, чтобы увидеть новые события.'} />}
  </View>
}

const faq = [
  { title: 'Что доступно без интернета?', body: 'Ранее загруженные автомобили и история доступны без сети. Можно сохранять личные записи, планы работ и изменения профиля на устройстве. У документов без локального файла для открытия нужна сеть.' },
  { title: 'Когда обновится история?', body: 'Приложение запрашивает новые данные при возвращении интернета и при открытии. Можно также потянуть экран вниз. Сохранённые локальные изменения остаются на устройстве.' },
  { title: 'Чем демо отличается от моего аккаунта?', body: 'В деморежиме используются тестовые автомобили. Их данные изолированы от настоящего аккаунта и не отправляются на сервер.' },
  { title: 'Где хранится обращение?', body: 'Форма ниже сохраняет текст обращения на устройстве. Сохранение не означает отправку в поддержку: вы увидите явную отметку локального черновика.' },
]
export function SupportScreen({ nav }: { nav: Navigation }) {
  const { saveSupport, supportDrafts } = useWorkspace()
  const [expanded, setExpanded] = useState<number | null>(0)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const save = useCallback(async () => {
    if (subject.trim().length < 3 || body.trim().length < 10) { setError('Укажите тему от 3 символов и опишите вопрос не короче 10 символов.'); return false }
    setBusy(true); setError(''); setSuccess(''); Keyboard.dismiss()
    try { await saveSupport({ subject: subject.trim(), body: body.trim() }); setSubject(''); setBody(''); setSuccess('Обращение сохранено на устройстве. В поддержку не отправлено.'); return true }
    catch (caught) { setError(errorText(caught)); return false } finally { setBusy(false) }
  }, [body, saveSupport, subject])
  const back = useFormGuard(nav, Boolean(subject.trim() || body.trim()), busy, save)
  return <View testID="owner.support" style={styles.screen}><BackLink onPress={back} /><Text accessibilityRole="header" style={textStyles.title}>Помощь и поддержка</Text><Text style={styles.subtitle}>Ответы на вопросы и обращение в Carpas</Text><View style={styles.list}>{faq.map((item, index) => <Card key={item.title} style={styles.faqCard}><Pressable accessibilityRole="button" accessibilityLabel={item.title} accessibilityState={{ expanded: expanded === index }} onPress={() => setExpanded(current => current === index ? null : index)} style={styles.faqHeading}><CircleHelp size={18} color={colors.accent} /><Text style={[styles.itemTitle, styles.flex]}>{item.title}</Text>{expanded === index ? <ChevronUp size={18} color={colors.muted} /> : <ChevronDown size={18} color={colors.muted} />}</Pressable>{expanded === index ? <Text style={textStyles.body}>{item.body}</Text> : null}</Card>)}</View><Feedback error={error} success={success} />
    <Card><View style={styles.iconTitle}><MessageSquare size={22} color={colors.accent} /><Text style={textStyles.heading}>Новое обращение</Text></View><Field label="Тема"><Input testID="support.subject" accessibilityLabel="Тема обращения" value={subject} onChangeText={setSubject} maxLength={255} placeholder="С чем нужна помощь?" editable={!busy} /></Field><Field label="Сообщение"><Input testID="support.body" accessibilityLabel="Сообщение в поддержку" value={body} onChangeText={setBody} multiline maxLength={10000} placeholder="Опишите ситуацию и что вы ожидали увидеть" editable={!busy} /></Field><Button testID="support.save" title="Сохранить обращение" icon={Save} disabled={busy} onPress={save} /></Card><LocalNote>Текст обращения сохраняется как локальный черновик. Сообщение не отправляется автоматически.</LocalNote>
    {supportDrafts.length ? <View style={styles.list}><Text style={styles.sectionLabel}>Сохранённые обращения</Text>{[...supportDrafts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(draft => <Card key={draft.id} testID={`support.saved.${draft.id}`}><View style={styles.headingRow}><Text style={[styles.itemTitle, styles.flex]}>{draft.subject}</Text><Badge>На устройстве</Badge></View><Text selectable style={textStyles.body}>{draft.body}</Text><Text style={textStyles.muted}>{dateText(draft.createdAt)} · В поддержку не отправлено</Text></Card>)}</View> : null}
  </View>
}

export function SecurityScreen({ nav }: { nav: Navigation }) {
  const { session, mode, offlineSimulation, syncStatus } = useCarpas()
  const [biometrics, setBiometrics] = useState<string>('Проверяем возможности устройства…')
  const [available, setAvailable] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  useEffect(() => { let alive = true; void (async () => { try { const [hardware, enrolled] = await Promise.all([LocalAuthentication.hasHardwareAsync(), LocalAuthentication.isEnrolledAsync()]); if (alive) { setAvailable(hardware && enrolled); setBiometrics(hardware && enrolled ? 'Биометрия настроена на устройстве' : hardware ? 'Добавьте Face ID или отпечаток в настройках устройства' : 'Биометрия недоступна на этом устройстве') } } catch { if (alive) setBiometrics('Не удалось проверить биометрию устройства') } })(); return () => { alive = false } }, [])
  const authenticate = async () => {
    setBusy(true); setError(''); setSuccess('')
    try { const result = await LocalAuthentication.authenticateAsync({ promptMessage: 'Проверка биометрии Carpas', cancelLabel: 'Отмена', fallbackLabel: 'Код устройства' }); if (result.success) setSuccess('Личность подтверждена устройством. Постоянная блокировка приложения этой проверкой не включается.'); else if (result.error !== 'user_cancel' && result.error !== 'app_cancel') setError('Проверка не завершена. Можно повторить её или использовать код устройства.') }
    catch (caught) { setError(errorText(caught)) } finally { setBusy(false) }
  }
  const openPassword = async () => {
    setError('')
    if (offlineSimulation || syncStatus === 'offline') { setError('Для смены пароля требуется подключение к интернету.'); return }
    try { await Linking.openURL(`https://carpasss.ru${session?.role === 'partner' ? '/detailing/landing' : '/garage/settings'}`) } catch { setError('Не удалось открыть защищённую страницу. Повторите попытку.') }
  }
  return <View testID="owner.security" style={styles.screen}><Title nav={nav} title="Безопасность" caption="Вход в Carpas и защита данных" /><Feedback error={error} success={success} /><Card><View style={styles.iconTitle}><LockKeyhole size={23} color={colors.accent} /><Text style={textStyles.heading}>Пароль аккаунта</Text></View><Text style={textStyles.body}>Смена пароля выполняется на защищённой странице Carpas при подключении к интернету. Новый пароль в локальном черновике не сохраняется.</Text><Button testID="security.password" title={mode === 'demo' ? 'Открыть страницу входа' : 'Сменить пароль на сайте'} variant="outline" icon={ArrowUpRight} onPress={openPassword} /></Card><Card><View style={styles.iconTitle}><Fingerprint size={24} color={colors.accent} /><Text style={textStyles.heading}>Биометрия устройства</Text></View><Text style={textStyles.body}>{biometrics}</Text>{available ? <Button testID="security.biometrics" title={Platform.OS === 'ios' ? 'Проверить Face ID / Touch ID' : 'Проверить биометрию'} variant="outline" icon={Fingerprint} disabled={busy} onPress={authenticate} /> : <Button title="Настройки приложения" variant="outline" onPress={() => { void Linking.openSettings().catch(() => setError('Не удалось открыть настройки устройства.')) }} />}</Card><Card><View style={styles.iconTitle}><ShieldCheck size={23} color={colors.accent} /><Text style={textStyles.heading}>Локальные данные</Text></View><Text style={textStyles.body}>Каждый аккаунт использует отдельное хранилище. Пароль не записывается в SQLite. При выходе черновики остаются в области своего аккаунта.</Text><MenuRow icon={MessageSquare} title="Вопрос о безопасности" caption="Открыть поддержку Carpas" onPress={() => nav.push({ name: 'support' })} /></Card></View>
}

const styles = StyleSheet.create({
  screen: { gap: 16, paddingTop: 6 }, flex: { flex: 1 }, subtitle: { fontSize: 13, lineHeight: 21, color: colors.muted, marginTop: -8 },
  list: { gap: 12 }, headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  iconTitle: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }, itemTitle: { fontSize: 16, lineHeight: 23, color: colors.text, fontWeight: '500' },
  localNote: { backgroundColor: colors.elevated, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 9 }, localNoteText: { flex: 1, fontSize: 12, lineHeight: 19, color: colors.secondary },
  feedback: { borderRadius: 12, padding: 13 }, feedbackText: { fontSize: 13, lineHeight: 20 },
  empty: { alignItems: 'center', gap: 14, paddingVertical: 30 }, emptyText: { fontSize: 14, lineHeight: 22, color: colors.muted, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 13, paddingVertical: 9, borderRadius: 11, borderWidth: 1, borderColor: colors.border }, chipSelected: { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft }, chipText: { fontSize: 12, lineHeight: 18, color: colors.muted }, chipTextSelected: { color: colors.accent, fontWeight: '500' },
  remaining: { fontSize: 21, lineHeight: 29, fontWeight: '400' }, progressTrack: { height: 7, borderRadius: 4, backgroundColor: colors.elevated, overflow: 'hidden' }, progressFill: { height: 7, borderRadius: 4 }, metaRows: { gap: 4 },
  modalScrim: { flex: 1, backgroundColor: '#231F1B99', justifyContent: 'flex-end' }, modalKeyboard: { maxHeight: '94%' }, modalSheet: { backgroundColor: colors.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 12 }, modalBody: { gap: 16, paddingTop: 10, paddingBottom: 8 }, close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  twoFields: { flexDirection: 'row', gap: 12 }, switchRow: { flexDirection: 'row', alignItems: 'center', gap: 15 }, sectionLabel: { fontSize: 12, lineHeight: 18, color: colors.muted, fontWeight: '500', paddingHorizontal: 4 }, actionRow: { flexDirection: 'row', gap: 10 },
  compact: { minHeight: 38, paddingHorizontal: 8, paddingVertical: 6 }, unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary }, localCaption: { fontSize: 12, lineHeight: 18, color: colors.success }, faqCard: { gap: 12 }, faqHeading: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 10 },
})
