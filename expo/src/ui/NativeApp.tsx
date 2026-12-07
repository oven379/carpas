import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator, Alert, BackHandler, Image, Keyboard, KeyboardAvoidingView, Linking, Modal,
  Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, View,
  type ImageSourcePropType,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import * as Clipboard from 'expo-clipboard'
import {
  ArrowUpRight, Bell, BookOpen, CalendarDays, CarFront, Check, ChevronDown, ChevronUp,
  Eye, EyeOff, FileText, Gauge, LogOut, NotebookPen, Plus, RefreshCw, ShieldCheck,
  UserRound, WifiOff, X, ClipboardList, Heart, LifeBuoy, Settings2, Wrench, Users, Building2,
} from 'lucide-react-native'
import { useCarpas } from '../data/CarpasProvider'
import { useWorkspace } from '../data/WorkspaceProvider'
import { AuthFormScreen } from './AuthScreens'
import type { AccountRole, CarRecord, DocumentRecord, VisitRecord } from '../domain/types'
import { localChangeCount, orderTotals, visitMatchesFilter } from '../domain/history'
import { colors } from '../design/tokens'
import { BackLink, Badge, BrandMark, Button, Card, Field, IconButton, Input, MenuRow, textStyles } from './primitives'
import type { AppRoute as Route, LeaveGuard, Navigation } from './navigation'
import { MaintenanceScreen, WishlistScreen, CarFormScreen, ProfileEditScreen, RequestsScreen, NotificationsScreen, SupportScreen, SecurityScreen } from './OwnerScreens'
import { PartnerDashboardScreen, ClientsScreen, ClientScreen, CompanyScreen, TechCardsScreen, TechCardScreen, WorkOrderScreen } from './PartnerScreens'

function useGarageCars() {
  const { cars } = useCarpas()
  const { localCars } = useWorkspace()
  return [...new Map([...cars, ...localCars].map(car => [car.id, car])).values()]
}

const demoImages: Record<string, ImageSourcePropType> = {
  'demo-lexus': require('../../assets/demo/lexus.jpg'),
  'demo-porsche': require('../../assets/demo/porsche.jpg'),
}
const km = (value: number | null | undefined) => `${new Intl.NumberFormat('ru-RU').format(Number(value || 0))} км`
const dateLabel = (value: string) => {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
}
const serviceLabel = (item: unknown) => typeof item === 'string' ? item : item && typeof item === 'object' ? String(('name' in item && item.name) || ('title' in item && item.title) || 'Работа') : 'Работа'
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Не получилось выполнить действие. Повторите попытку.'
const showInfo = (title: string, message: string) => Alert.alert(title, message)
async function openWebsite(path: string) {
  try { await Linking.openURL(`https://carpasss.ru${path}`) } catch { showInfo('Не удалось открыть ссылку', 'Повторите попытку, когда появится интернет.') }
}

const inlineImage = /^data:image\/(?:png|jpe?g|gif|webp|bmp|heic|heif|avif);base64,/i
const localFile = /^file:\/\//i
const remoteFile = /^https?:\/\//i
const imageFileName = /\.(?:png|jpe?g|gif|webp|bmp|heic|heif|avif)(?:[?#]|$)/i

function CarPhoto({ car, hero = false }: { car: CarRecord; hero?: boolean }) {
  const [failedSources, setFailedSources] = useState<string[]>([])
  const remoteHero = 'remoteHero' in car && typeof car.remoteHero === 'string' ? car.remoteHero : ''
  useEffect(() => { setFailedSources([]) }, [car.id, car.hero, remoteHero])
  const bundled = !failedSources.includes('bundled') ? demoImages[car.id] : undefined
  const uri = [car.hero, remoteHero].find(value => value && !failedSources.includes(value) && (remoteFile.test(value) || localFile.test(value) || inlineImage.test(value)))
  const source = uri ? { uri } : bundled || null
  const sourceKey = uri || (bundled ? 'bundled' : '')
  return <View style={[styles.carPhoto, hero && styles.carHero]}>
    {source ? <Image source={source} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} onError={() => setFailedSources(previous => previous.includes(sourceKey) ? previous : [...previous, sourceKey])} accessibilityLabel={`${car.make} ${car.model}`} />
      : <View style={styles.photoFallback}><CarFront size={56} color={colors.muted} strokeWidth={1} /><Text style={textStyles.muted}>Фото автомобиля</Text></View>}
    {!hero && car.year ? <View style={styles.yearPill}><Text style={styles.yearText}>{car.year} г</Text></View> : null}
  </View>
}

function OfflineStatus() {
  const { mode, syncStatus, lastSyncedAt, drafts, offlineSimulation } = useCarpas()
  const { localChanges, localVisits } = useWorkspace()
  const pending = localChangeCount(drafts.length, localVisits.length, localChanges)
  const offline = syncStatus === 'offline' || offlineSimulation
  const syncing = syncStatus === 'syncing'
  const label = mode === 'demo'
    ? offline ? 'Деморежим · без интернета' : 'Деморежим · данные на устройстве'
    : offline ? 'Нет интернета · данные на устройстве'
      : syncing ? 'Обновляем данные…'
        : syncStatus === 'error' ? 'Не удалось обновить · данные сохранены'
          : lastSyncedAt ? `Обновлено в ${new Date(lastSyncedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` : 'Данные на устройстве'
  return <View accessibilityLiveRegion="polite" style={styles.statusLine}>
    {syncing ? <ActivityIndicator size="small" color={colors.muted} /> : offline ? <WifiOff size={12} color={colors.warning} /> : <View style={[styles.statusDot, { backgroundColor: mode === 'demo' ? colors.accent : colors.success }]} />}
    <Text style={styles.statusText}>{label}</Text>
    {pending ? <View style={styles.draftCount}><NotebookPen size={11} color={colors.accent} /><Text style={styles.draftCountText}>{pending}</Text></View> : null}
  </View>
}

function Header({ nav }: { nav: Navigation }) {
  const { session } = useCarpas()
  const home = session?.role === 'partner' ? 'partner-home' : 'garage'
  return <View style={styles.header}>
    <Pressable accessibilityRole="button" accessibilityLabel="Carpas — на главный экран" onPress={() => nav.replace({ name: home })} style={styles.headerBrandButton}>
      <View style={styles.brandMark}><BrandMark size={32} /></View>
      <Text style={styles.headerBrand}>Carpas</Text>
    </Pressable>
    <View style={styles.row}>
      <IconButton icon={ClipboardList} label="Заявки" onPress={() => nav.push({ name: 'requests' })} />
      <IconButton icon={Bell} label="Уведомления" onPress={() => nav.push({ name: 'notifications' })} />
      <IconButton icon={UserRound} label="Личный кабинет" testID="header.settings" onPress={() => nav.push({ name: 'settings' })} />
    </View>
  </View>
}

function Login() {
  const { login, openDemo } = useCarpas()
  const insets = useSafeAreaInsets()
  const [role, setRole] = useState<AccountRole>('owner')
  const [authView, setAuthView] = useState<'login' | 'register' | 'recovery'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const passwordRef = useRef<TextInput>(null)

  const enter = async () => {
    if (!email.trim() || !password) { setError('Укажите почту и пароль.'); return }
    Keyboard.dismiss()
    setError(''); setBusy(true)
    try { await login(email.trim(), password, role) } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  const demo = async () => {
    setError(''); setBusy(true)
    try { await openDemo(role) } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }

  if (authView !== 'login') return <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.loginContent, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 24 }]}><AuthFormScreen mode={authView} role={role} onBack={() => setAuthView('login')} /></ScrollView></KeyboardAvoidingView>

  return <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.loginContent, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.loginBrandBlock}>
        <Text accessibilityRole="header" style={styles.loginBrand}>Carpas</Text>
        <Text style={styles.loginCaption}>История авто в вашем телефоне,{"\n"}для тех кто действительно любит свою машину</Text>
      </View>
      <View style={styles.demoQuickEntry}>
        <Button testID="login.demo" title={role === 'partner' ? 'Посмотреть кабинет сервиса' : 'Посмотреть демо'} variant="outline" icon={CarFront} onPress={demo} disabled={busy} />
        <Text style={styles.centerHint}>Без аккаунта · работает без интернета</Text>
      </View>
      <Card style={styles.loginCard}>
        <View style={styles.segmented}>
          {([{ value: 'owner', label: 'Владелец' }, { value: 'partner', label: 'Партнёр' }] as const).map(item => <Pressable key={item.value} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: role === item.value }} disabled={busy}
            onPress={() => { setRole(item.value); setError('') }} style={[styles.segment, role === item.value && styles.segmentActive]}>
            <Text style={[styles.segmentText, role === item.value && styles.segmentTextActive]}>{item.label}</Text>
          </Pressable>)}
        </View>
        <View style={styles.loginFormHeading}><Text style={textStyles.heading}>{role === 'owner' ? 'Вход в гараж' : 'Кабинет партнёра'}</Text><Text style={textStyles.muted}>Войдите с существующей почтой и паролем</Text></View>
        <Field label="Почта"><Input testID="login.email" accessibilityLabel="Почта" value={email} onChangeText={setEmail} placeholder="name@example.ru" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" returnKeyType="next" onSubmitEditing={() => passwordRef.current?.focus()} editable={!busy} /></Field>
        <Field label="Пароль"><View style={styles.passwordWrap}><TextInput ref={passwordRef} testID="login.password" accessibilityLabel="Пароль" style={styles.passwordInput} value={password} onChangeText={setPassword} placeholder="Введите пароль" placeholderTextColor={colors.muted} secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={() => { if (!busy) void enter() }} editable={!busy} />
          <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Скрыть пароль' : 'Показать пароль'} onPress={() => setVisible(v => !v)} style={styles.passwordEye}>{visible ? <EyeOff size={20} color={colors.muted} /> : <Eye size={20} color={colors.muted} />}</Pressable>
        </View></Field>
        {error ? <View accessibilityRole="alert" style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View> : null}
        <Button testID="login.submit" title={busy ? 'Входим…' : role === 'owner' ? 'В гараж' : 'В кабинет'} onPress={enter} disabled={busy} />
        <Pressable accessibilityRole="link" onPress={() => setAuthView('recovery')} style={styles.centerLink}><Text style={styles.linkText}>Забыли пароль?</Text></Pressable>
        <View style={styles.divider} />
        <Text style={styles.centerHint}>Ещё нет аккаунта?</Text>
        <Button title="Регистрация" variant="outline" icon={ArrowUpRight} disabled={busy} onPress={() => setAuthView('register')} />
      </Card>
      <Text style={styles.legal}>Продолжая, вы принимаете <Text style={styles.legalLink} accessibilityRole="link" onPress={() => { void openWebsite('/terms') }}>правила сервиса</Text>{"\n"}и <Text style={styles.legalLink} accessibilityRole="link" onPress={() => { void openWebsite('/policy') }}>политику конфиденциальности</Text>.</Text>
      <Text style={styles.previewLabel}>Тестовая версия · iPhone и Android</Text>
    </ScrollView>
  </KeyboardAvoidingView>
}

function Garage({ nav }: { nav: Navigation }) {
  const { session, mode, lastSyncedAt } = useCarpas()
  const cars = useGarageCars()
  const { localCars } = useWorkspace()
  return <View testID="garage" style={styles.screen}>
    <View style={styles.pageTitleRow}><Text accessibilityRole="header" style={textStyles.title}>{session?.role === 'partner' ? 'Автомобили' : 'Гараж'}</Text>
      <Button title="Добавить авто" icon={Plus} variant="outline" onPress={() => nav.push({ name: 'car-create' })} style={styles.compactButton} /></View>
    {mode === 'demo' ? <Text style={styles.garageIntro}>Ваши автомобили. Вся история — под рукой.</Text> : session?.role === 'partner' ? <Text style={styles.garageIntro}>Автомобили вашего сервиса</Text> : null}
    {cars.length ? <View style={styles.carList}>{cars.map(car => <View key={car.id} style={styles.garageTile}>
      <Pressable testID={`car.${car.id}`} accessibilityRole="button" accessibilityLabel={`Открыть ${car.make} ${car.model}`} onPress={() => nav.push({ name: 'car', carId: car.id })}><CarPhoto car={car} /></Pressable>
      <View style={styles.garageTileBody}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${car.make} ${car.model}, ${km(car.mileageKm)}`} onPress={() => nav.push({ name: 'car', carId: car.id })} style={styles.carTitleRow}>
          <Text style={styles.carTileTitle}>{car.make} {car.model}</Text><Text style={styles.carMileage}>{km(car.mileageKm)}</Text>
        </Pressable>
        {localCars.some(local => local.id === car.id) ? <Badge kind="warning">Изменения на устройстве</Badge> : null}
        <Button title="Добавить визит" variant="outline" icon={Plus} onPress={() => nav.push({ name: session?.role === 'partner' ? 'work-order' : 'draft', carId: car.id })} />
      </View>
    </View>)}</View> : <Card style={styles.emptyCard}><CarFront size={40} color={colors.muted} strokeWidth={1.2} /><Text style={textStyles.heading}>{lastSyncedAt ? 'В гараже пока нет автомобилей' : 'Данные ещё не загружены'}</Text><Text style={styles.emptyText}>{lastSyncedAt ? 'Добавьте первый автомобиль, чтобы хранить его историю и планировать обслуживание.' : 'Подключитесь к интернету, чтобы загрузить автомобили. После этого они будут доступны и без сети.'}</Text></Card>}
    <View style={styles.garageFootnote}><ShieldCheck size={16} color={colors.muted} /><Text style={styles.garageFootnoteText}>История и личные записи сохраняются на этом устройстве</Text></View>
    <Card style={styles.menuCard}><MenuRow icon={ClipboardList} title="Заявки и доступ" caption="Подключённые сервисы и приглашения" onPress={() => nav.push({ name: 'requests' })} /><View style={styles.menuDivider} /><MenuRow icon={LifeBuoy} title="Помощь и поддержка" onPress={() => nav.push({ name: 'support' })} /></Card>
  </View>
}

function Spec({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return <View style={[styles.spec, !last && styles.specBorder]}><Text style={styles.specLabel}>{label}</Text><Text style={styles.specValue}>{value}</Text></View>
}

function CarScreen({ car, nav }: { car: CarRecord; nav: Navigation }) {
  const { eventsByCar, documentsByCar, drafts, session } = useCarpas()
  const { localVisits, maintenanceByCar, wishlistByCar, localCars } = useWorkspace()
  const events = eventsByCar[car.id] || []
  const latest = events.filter(event => !event.isDraft).sort((a, b) => b.at.localeCompare(a.at))[0]
  const localCount = [...drafts, ...localVisits].filter(d => d.carId === car.id).length
  const maintenance = maintenanceByCar[car.id] || []
  const wishes = (wishlistByCar[car.id] || []).filter(item => !item.completed)
  return <View style={styles.screen} testID="car.screen">
    <BackLink title="В гараж" onPress={nav.back} />
    <View style={styles.carHeading}><Text accessibilityRole="header" style={textStyles.title}>{car.make} {car.model}</Text><View style={styles.carTitleRow}><Text style={textStyles.muted}>Ваш автомобиль. Его полная история.</Text><Button title="Изменить" icon={Settings2} variant="quiet" onPress={() => nav.push({ name: 'car-edit', carId: car.id })} /></View>{localCars.some(item => item.id === car.id) ? <Badge kind="warning">Изменения сохранены на устройстве</Badge> : null}</View>
    <CarPhoto car={car} hero />
    <View style={styles.specs}><Spec label="Пробег" value={km(car.mileageKm)} /><Spec label="Год выпуска" value={car.year ? String(car.year) : '—'} /><Spec label="Цвет" value={car.color || '—'} last /></View>
    <View style={styles.identifiers}>
      <Pressable accessibilityRole="button" accessibilityLabel="Скопировать VIN" disabled={!car.vin} onPress={() => { if (car.vin) void Clipboard.setStringAsync(car.vin).then(() => showInfo('VIN скопирован', car.vin)).catch(() => showInfo('Не удалось скопировать', 'Нажмите на VIN и удерживайте, чтобы выделить текст.')) }} style={styles.identifierBlock}><Text style={styles.specLabel}>VIN · нажмите, чтобы скопировать</Text><Text selectable style={styles.vin}>{car.vin || 'Не указан'}</Text></Pressable>
      <View style={styles.plate}><Text selectable style={styles.plateText}>{[car.plate, car.plateRegion].filter(Boolean).join(' ') || 'Нет номера'}</Text></View>
    </View>
    <Button testID="car.draft" title={session?.role === 'partner' ? 'Добавить визит сервиса' : 'Запись в бортжурнал'} icon={Plus} onPress={() => nav.push({ name: session?.role === 'partner' ? 'work-order' : 'draft', carId: car.id })} />
    {latest ? <Card><View style={styles.cardSectionHeading}><Text style={textStyles.heading}>Последний визит</Text><Badge>{latest.source === 'owner' ? 'Личная запись' : 'Сервис'}</Badge></View>
      <Text style={styles.visitTitle}>{latest.title}</Text><View style={styles.visitMeta}><CalendarDays size={14} color={colors.muted} /><Text style={textStyles.muted}>{dateLabel(latest.at)}</Text><Text style={styles.metaDot}>·</Text><Text style={textStyles.muted}>{km(latest.mileageKm)}</Text></View>
      {latest.note ? <Text style={styles.notePreview} numberOfLines={3}>{latest.note}</Text> : null}
      <Button title="Посмотреть историю" variant="outline" onPress={() => nav.push({ name: 'history', carId: car.id })} />
    </Card> : null}
    <Card style={styles.menuCard}>
      <MenuRow testID="car.history" icon={BookOpen} title="История автомобиля" caption={`${events.length} ${events.length === 1 ? 'запись' : 'записей'}${localCount ? ` · ${localCount} локальных черновиков` : ''}`} onPress={() => nav.push({ name: 'history', carId: car.id })} />
      <View style={styles.menuDivider} /><MenuRow testID="car.docs" icon={FileText} title="Документы" caption={`${(documentsByCar[car.id] || []).length} файлов · личный доступ`} onPress={() => nav.push({ name: 'docs', carId: car.id })} />
    </Card>
    <Card><View style={styles.cardSectionHeading}><View style={styles.sectionIconTitle}><Wrench size={20} color={colors.accent} /><Text style={textStyles.heading}>Обслуживание</Text></View><Badge>{maintenance.length} категорий</Badge></View>
      {maintenance.length ? maintenance.slice(0, 3).map(item => <View key={item.category} style={styles.maintenanceSummary}><View style={styles.carTitleRow}><Text style={styles.profileValue}>{item.title}</Text><Text style={[textStyles.muted, { color: item.status === 'overdue' ? colors.danger : item.status === 'soon' ? colors.warning : colors.success }]}>{item.remainingKm !== null ? `${new Intl.NumberFormat('ru-RU').format(item.remainingKm)} км` : item.remainingDays !== null ? `${item.remainingDays} дн.` : 'Нет отметки'}</Text></View><View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.min(100, Math.max(0, item.progress * 100))}%`, backgroundColor: item.status === 'overdue' ? colors.danger : item.status === 'soon' ? colors.warning : colors.success }]} /></View></View>) : <Text style={textStyles.muted}>Добавьте последнюю дату обслуживания, чтобы видеть сроки и пробег до следующего ТО.</Text>}
      <Button title="Все виды обслуживания" variant="outline" onPress={() => nav.push({ name: 'maintenance', carId: car.id })} />
    </Card>
    <Card style={styles.menuCard}><MenuRow icon={Heart} title="Планы работ" caption={wishes.length ? `${wishes.length} запланировано` : 'Что хочется сделать для автомобиля'} onPress={() => nav.push({ name: 'wishlist', carId: car.id })} /></Card>
  </View>
}

function EventCard({ event, local = false }: { event: VisitRecord; local?: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const services = [...(event.services || []), ...(event.maintenanceServices || [])]
  const works = event.workItems || []
  const parts = event.partsItems || []
  const hasOrder = works.length > 0 || parts.length > 0 || Boolean(event.warrantyText)
  const totals = orderTotals(event)
  const rubles = (value: number) => `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value)} ₽`
  return <Card style={styles.eventCard}>
    <View style={styles.cardSectionHeading}><Text style={styles.eventDate}>{dateLabel(event.at)}</Text><Badge kind={local ? 'warning' : 'neutral'}>{local ? 'На устройстве' : event.source === 'owner' ? 'Личная запись' : 'Визит сервиса'}</Badge></View>
    <Text style={styles.visitTitle}>{event.title || 'Запись в истории'}</Text>
    <View style={styles.visitMeta}><Gauge size={14} color={colors.muted} /><Text style={textStyles.muted}>{km(event.mileageKm)}</Text>{event.isDraft && !local ? <Badge>Черновик</Badge> : null}</View>
    {services.length ? <View style={styles.serviceTags}>{services.slice(0, expanded ? undefined : 3).map((service, index) => <View key={index} style={styles.serviceTag}><Text style={styles.serviceTagText}>{serviceLabel(service)}</Text></View>)}</View> : null}
    {event.note ? <Text style={styles.notePreview} numberOfLines={expanded ? undefined : 2}>{event.note}</Text> : null}
    {hasOrder ? <View style={styles.carTitleRow}><Text style={textStyles.muted}>Работы и материалы</Text><Text style={styles.visitTitle}>{rubles(totals.total)}</Text></View> : null}
    {expanded && hasOrder ? <View style={{ gap: 12 }}>
      {works.length ? <><Text style={textStyles.heading}>Выполненные работы</Text>{works.map((item, index) => <View key={`work-${index}`} style={styles.carTitleRow}><View style={styles.flex}><Text style={textStyles.body}>{item.title}</Text><Text style={textStyles.muted}>{item.qty} × {rubles(item.price)}</Text></View><Text style={textStyles.body}>{rubles(item.qty * item.price)}</Text></View>)}</> : null}
      {parts.length ? <><Text style={textStyles.heading}>Материалы и запчасти</Text>{parts.map((item, index) => <View key={`part-${index}`} style={styles.carTitleRow}><View style={styles.flex}><Text style={textStyles.body}>{item.title}</Text><Text style={textStyles.muted}>{item.qty} × {rubles(item.price)}{item.discount ? ` · скидка ${rubles(item.discount)}` : ''}</Text></View><Text style={textStyles.body}>{rubles(Math.max(0, item.qty * item.price - (item.discount || 0)))}</Text></View>)}</> : null}
      {event.warrantyText ? <><Text style={textStyles.heading}>Гарантия</Text><Text style={textStyles.body}>{event.warrantyText}</Text></> : null}
    </View> : null}
    {local ? <Text style={styles.localNotice}>Черновик сохранён на устройстве. На сервер не отправлен.</Text> : null}
    {(event.note || services.length > 3 || hasOrder) ? <Pressable accessibilityRole="button" accessibilityLabel={expanded ? 'Свернуть запись' : 'Подробнее о записи'} accessibilityState={{ expanded }} onPress={() => setExpanded(v => !v)} style={styles.expandButton}>
      <Text style={styles.linkText}>{expanded ? 'Свернуть' : 'Подробнее'}</Text>{expanded ? <ChevronUp size={15} color={colors.accent} /> : <ChevronDown size={15} color={colors.accent} />}
    </Pressable> : null}
  </Card>
}

function History({ car, nav }: { car: CarRecord; nav: Navigation }) {
  const { eventsByCar, drafts, session } = useCarpas()
  const { localVisits } = useWorkspace()
  const [filter, setFilter] = useState<'all' | 'service' | 'owner'>('all')
  const events: (VisitRecord & { localOnly?: boolean })[] = [...(eventsByCar[car.id] || []), ...[...drafts, ...localVisits].filter(d => d.carId === car.id)]
    .filter(e => visitMatchesFilter(e, filter))
    .sort((a, b) => b.at.localeCompare(a.at))
  return <View style={styles.screen} testID="history">
    <BackLink title={`${car.make} ${car.model}`} onPress={nav.back} />
    <Text accessibilityRole="header" style={textStyles.title}>История автомобиля</Text><Text style={styles.pageSubtitle}>Визиты сервиса и ваши личные записи</Text>
    <Button title="Добавить визит" icon={Plus} onPress={() => nav.push({ name: session?.role === 'partner' ? 'work-order' : 'draft', carId: car.id })} />
    <View style={styles.filters}>{([{ value: 'all', label: 'Все записи' }, { value: 'service', label: 'Сервис' }, { value: 'owner', label: 'Личные' }] as const).map(item => <Pressable key={item.value} accessibilityRole="tab" accessibilityState={{ selected: filter === item.value }} onPress={() => setFilter(item.value)} style={[styles.filterChip, filter === item.value && styles.filterChipSelected]}><Text style={[styles.filterText, filter === item.value && styles.filterTextSelected]}>{item.label}</Text></Pressable>)}</View>
    {events.length ? <View style={styles.events}>{events.map(event => <EventCard key={`${event.localOnly ? 'local' : 'remote'}-${event.id}`} event={event} local={event.localOnly} />)}</View> : <Card style={styles.emptyCard}><BookOpen size={34} color={colors.muted} strokeWidth={1.4} /><Text style={textStyles.heading}>Здесь начнётся история</Text><Text style={styles.emptyText}>Сохраните первую запись о работах, уходе или важном событии.</Text></Card>}
  </View>
}

function Documents({ car, nav }: { car: CarRecord; nav: Navigation }) {
  const { documentsByCar, mode, syncStatus, offlineSimulation } = useCarpas()
  const insets = useSafeAreaInsets()
  const [preview, setPreview] = useState<DocumentRecord | null>(null)
  const [previewError, setPreviewError] = useState(false)
  const docs = documentsByCar[car.id] || []
  const storedLocally = (url: string) => inlineImage.test(url) || localFile.test(url)
  const imageDocument = (doc: DocumentRecord) => inlineImage.test(doc.url) || imageFileName.test(doc.url) || ['image', 'photo', 'png', 'jpeg', 'jpg', 'webp'].includes(doc.kind.toLowerCase())
  const open = async (doc: DocumentRecord) => {
    if (mode === 'demo') { showInfo('Тестовый документ', 'Это демонстрационная карточка документа. Личный файл сюда не загружен.'); return }
    if (!doc.url) { showInfo('Файл недоступен', 'У этого документа пока нет адреса файла. Обновите данные и повторите попытку.'); return }
    if (storedLocally(doc.url) && imageDocument(doc)) { setPreviewError(false); setPreview(doc); return }
    if (/^data:/i.test(doc.url)) { showInfo('Встроенный документ', 'Файл получен вместе с данными и сохранён на устройстве. Просмотр этого формата будет добавлен в следующей тестовой версии.'); return }
    if (localFile.test(doc.url)) { showInfo('Файл на устройстве', 'Документ сохранён локально. Открытие этого формата будет добавлено в следующей тестовой версии.'); return }
    if (!remoteFile.test(doc.url)) { showInfo('Адрес файла не поддерживается', 'Документ настоящий, но его адрес пока нельзя открыть в этой тестовой версии.'); return }
    if (offlineSimulation || syncStatus === 'offline') { showInfo('Файл не сохранён на устройстве', 'Для открытия этого документа нужен интернет. Загрузка файлов для offline-доступа появится в следующем этапе.'); return }
    if (imageDocument(doc)) { setPreviewError(false); setPreview(doc); return }
    try { await Linking.openURL(doc.url) } catch { showInfo('Документ не открылся', 'Проверьте интернет и повторите попытку.') }
  }
  return <View testID="documents" style={styles.screen}>
    <BackLink title={`${car.make} ${car.model}`} onPress={nav.back} /><Text accessibilityRole="header" style={textStyles.title}>Документы</Text><Text style={styles.pageSubtitle}>Ваши файлы доступны только вам</Text>
    <View style={styles.infoStrip}><ShieldCheck size={18} color={colors.accent} /><Text style={styles.infoStripText}>Изображения, сохранённые на устройстве, можно просматривать без интернета. Для файлов по ссылке пока нужна сеть.</Text></View>
    {docs.length ? docs.map(doc => <Card key={doc.id} style={styles.documentCard}><View style={styles.docPreview}><FileText size={34} color={colors.primary} strokeWidth={1.4} /><Text style={styles.docKind}>{doc.kind ? String(doc.kind).toUpperCase() : 'ФАЙЛ'}</Text></View>
      <View style={styles.documentBody}><Text style={styles.visitTitle}>{doc.title || 'Документ'}</Text><Text style={textStyles.muted}>{mode === 'demo' ? 'Пример личного документа' : storedLocally(doc.url) || /^data:/i.test(doc.url) ? 'Файл на устройстве' : 'Файл не сохранён на устройстве'}</Text><Button title={mode === 'demo' ? 'Посмотреть информацию' : 'Открыть файл'} variant="outline" icon={ArrowUpRight} onPress={() => open(doc)} /></View>
    </Card>) : <Card style={styles.emptyCard}><FileText size={34} color={colors.muted} strokeWidth={1.4} /><Text style={textStyles.heading}>Документов пока нет</Text><Text style={styles.emptyText}>Документы, добавленные на сайте, появятся после обновления данных.</Text></Card>}
    <Modal visible={preview !== null} animationType="fade" presentationStyle="fullScreen" onRequestClose={() => setPreview(null)}>
      {preview ? <View accessibilityViewIsModal style={[styles.documentViewer, { paddingTop: insets.top + 10, paddingBottom: Math.max(insets.bottom, 20) }]}>
        <StatusBar style="light" />
        <View style={styles.documentViewerHeader}><Text accessibilityRole="header" style={styles.documentViewerTitle} numberOfLines={2}>{preview.title || 'Документ'}</Text><Pressable testID="documents.preview.close" accessibilityRole="button" accessibilityLabel="Закрыть документ" onPress={() => setPreview(null)} style={styles.documentViewerClose}><X size={25} color={colors.onPrimary} /></Pressable></View>
        {previewError ? <View style={styles.documentViewerError}><FileText size={38} color={colors.onPrimary} /><Text style={styles.documentViewerMessage}>Изображение не открылось. Файл может быть недоступен или иметь неподдерживаемый формат.</Text></View>
          : <Image testID="documents.preview.image" accessible accessibilityLabel={preview.title || 'Изображение документа'} source={{ uri: preview.url }} resizeMode="contain" style={styles.documentViewerImage} onError={() => setPreviewError(true)} />}
      </View> : null}
    </Modal>
  </View>
}

function Draft({ car, nav, setBackGuard }: { car: CarRecord; nav: Navigation; setBackGuard: (guard: LeaveGuard | null) => void }) {
  const { saveVisitDraft: saveDraft } = useWorkspace()
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [mileage, setMileage] = useState(String(car.mileageKm || ''))
  const [date, setDate] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const initialDate = useRef(date).current
  const dirty = Boolean(title.trim() || note.trim() || mileage !== String(car.mileageKm || '') || date !== initialDate)
  const save = useCallback(async () => {
    if (!title.trim()) { setError('Добавьте название записи.'); return }
    const parsedDate = new Date(`${date}T12:00:00`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDate.getTime()) || `${parsedDate.getFullYear()}-${String(parsedDate.getMonth() + 1).padStart(2, '0')}-${String(parsedDate.getDate()).padStart(2, '0')}` !== date) { setError('Укажите дату в формате ГГГГ-ММ-ДД.'); return }
    const mileageValue = Number(mileage.replace(/\s/g, ''))
    if (!Number.isFinite(mileageValue) || mileageValue < 0 || !Number.isInteger(mileageValue)) { setError('Пробег должен быть целым положительным числом.'); return }
    if (date > initialDate) { setError('Дата записи не может быть в будущем.'); return }
    setError(''); setSaving(true); Keyboard.dismiss()
    try {
      await saveDraft({ carId: car.id, title: title.trim(), note: note.trim(), mileageKm: mileageValue, at: parsedDate.toISOString() })
      setBackGuard(null)
      nav.replace({ name: 'history', carId: car.id })
    } catch (e) { setError(errorText(e)) } finally { setSaving(false) }
  }, [car.id, date, initialDate, mileage, nav, note, saveDraft, setBackGuard, title])
  const leave = useCallback((next: () => void) => {
    if (saving) return
    if (!dirty) { next(); return }
    Alert.alert('Сохранить запись?', 'В записи есть изменения. Их можно сохранить на устройстве.', [
      { text: 'Продолжить', style: 'cancel' }, { text: 'Не сохранять', style: 'destructive', onPress: next }, { text: 'Сохранить', onPress: () => { void save() } },
    ])
  }, [dirty, nav, save, saving])
  useEffect(() => { setBackGuard(leave); return () => setBackGuard(null) }, [leave, setBackGuard])
  return <View testID="draft" style={styles.screen}>
    <BackLink title={`${car.make} ${car.model}`} onPress={() => leave(nav.back)} /><Text accessibilityRole="header" style={textStyles.title}>Запись в бортжурнал</Text><Text style={styles.pageSubtitle}>Работы, уход и важные события</Text>
    <Card>
      <Field label="Название"><Input testID="draft.title" accessibilityLabel="Название записи" value={title} onChangeText={setTitle} placeholder="Например, замена масла" maxLength={255} editable={!saving} /></Field>
      <View style={styles.twoFields}><View style={styles.flex}><Field label="Дата"><Input testID="draft.date" accessibilityLabel="Дата записи в формате год месяц день" value={date} onChangeText={setDate} placeholder="ГГГГ-ММ-ДД" maxLength={10} keyboardType="numbers-and-punctuation" editable={!saving} /></Field></View><View style={styles.flex}><Field label="Пробег, км"><Input testID="draft.mileage" accessibilityLabel="Пробег в километрах" value={mileage} onChangeText={setMileage} placeholder="0" keyboardType="number-pad" editable={!saving} /></Field></View></View>
      <Field label="Комментарий"><Input testID="draft.note" accessibilityLabel="Комментарий к записи" value={note} onChangeText={setNote} placeholder="Что сделали и что важно запомнить" multiline maxLength={10000} editable={!saving} /></Field>
      {error ? <View accessibilityRole="alert" style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View> : null}
      <Button testID="draft.save" title={saving ? 'Сохраняем…' : 'Сохранить черновик'} icon={Check} disabled={saving} onPress={save} />
    </Card>
    <View style={styles.infoStrip}><NotebookPen size={19} color={colors.accent} /><Text style={styles.infoStripText}>Черновик сохранится на этом устройстве, даже без интернета. В этой тестовой версии он не отправляется на сервер.</Text></View>
  </View>
}

function Settings({ nav }: { nav: Navigation }) {
  const { session, mode, logout, drafts, offlineSimulation, setOfflineSimulation, lastSyncedAt, refresh } = useCarpas()
  const { profile, localVisits, localChanges } = useWorkspace()
  const exit = () => Alert.alert(mode === 'demo' ? 'Выйти из демо?' : 'Выйти из аккаунта?', drafts.length || localVisits.length || localChanges.length
    ? 'На устройстве есть локальные черновики. После выхода они не будут доступны другому аккаунту. Для возврата к ним понадобится вход в тот же аккаунт.' : 'Сохранённые данные другого аккаунта не будут доступны после выхода.', [
    { text: 'Отмена', style: 'cancel' }, { text: 'Выйти', style: 'destructive', onPress: () => { void logout().catch(e => showInfo('Не удалось выйти', errorText(e))) } },
  ])
  return <View style={styles.screen} testID="settings">
    <BackLink onPress={nav.back} /><Text accessibilityRole="header" style={textStyles.title}>Личный кабинет</Text>
    <Card><View style={styles.profileRow}><View style={styles.avatar}><Text style={styles.avatarText}>{(profile.name || session?.name || session?.email || 'C').slice(0, 1).toUpperCase()}</Text></View><View style={styles.flex}><Text style={styles.profileName}>{profile.name || session?.name || 'Владелец'}</Text><Text style={textStyles.muted}>{session?.role === 'partner' ? 'Партнёр Carpas' : 'Мой гараж'}</Text></View></View>
      <View style={styles.divider} /><View style={styles.profileField}><Text style={styles.specLabel}>Почта</Text><Text selectable style={styles.profileValue}>{session?.email || 'Деморежим'}</Text></View>
      <Button title="Редактировать профиль" variant="outline" icon={UserRound} onPress={() => nav.push({ name: 'profile' })} />
    </Card>
    <Card style={styles.menuCard}>
      {session?.role === 'partner' ? <><MenuRow icon={Users} title="Клиенты сервиса" onPress={() => nav.push({ name: 'crm' })} /><View style={styles.menuDivider} /><MenuRow icon={Building2} title="Моя компания" onPress={() => nav.push({ name: 'company' })} /><View style={styles.menuDivider} /></> : null}
      <MenuRow icon={ClipboardList} title="Заявки и доступ" onPress={() => nav.push({ name: 'requests' })} /><View style={styles.menuDivider} /><MenuRow icon={Bell} title="Уведомления" onPress={() => nav.push({ name: 'notifications' })} /><View style={styles.menuDivider} /><MenuRow icon={ShieldCheck} title="Безопасность" onPress={() => nav.push({ name: 'security' })} /><View style={styles.menuDivider} /><MenuRow icon={LifeBuoy} title="Помощь и поддержка" onPress={() => nav.push({ name: 'support' })} />
    </Card>
    <Text style={styles.sectionLabel}>Данные и подключение</Text>
    <Card style={styles.menuCard}>
      <MenuRow icon={mode === 'demo' ? CarFront : ShieldCheck} title={mode === 'demo' ? 'Демонстрационные данные' : 'Существующий аккаунт'} caption={mode === 'demo' ? 'Изолированы от настоящих аккаунтов' : 'Тот же аккаунт и API Carpas'} />
      <View style={styles.menuDivider} /><MenuRow icon={NotebookPen} title="Локальные изменения" caption={`${drafts.length + localChanges.length} сохранено на этом устройстве`} />
      <View style={styles.menuDivider} /><MenuRow icon={RefreshCw} title="Обновить данные" caption={mode === 'demo' ? 'Демо не обращается к серверу' : lastSyncedAt ? `Последнее обновление: ${dateLabel(lastSyncedAt)}` : 'Загрузить данные сервера'} onPress={() => { void refresh().catch(e => showInfo('Не удалось обновить', errorText(e))) }} />
    </Card>
    <Card><View style={styles.switchRow}><View style={styles.switchCopy}><Text style={styles.visitTitle}>Тест без интернета</Text><Text style={textStyles.muted}>Отключает запросы приложения. Можно проверить чтение и сохранение черновиков.</Text></View><Switch testID="settings.offline" accessibilityLabel="Тест без интернета" value={offlineSimulation} onValueChange={setOfflineSimulation} trackColor={{ false: colors.border, true: colors.primary }} thumbColor={colors.surface} /></View></Card>
    <Button testID="settings.logout" title={mode === 'demo' ? 'Выйти из демо' : 'Выйти из аккаунта'} variant="danger" icon={LogOut} onPress={exit} />
    <Text style={styles.previewLabel}>Carpas · нативная тестовая версия{"\n"}iPhone и Android</Text>
  </View>
}

export function NativeApp() {
  const data = useCarpas()
  const workspace = useWorkspace()
  const cars = useGarageCars()
  const insets = useSafeAreaInsets()
  const [routes, setRoutes] = useState<Route[]>([{ name: 'garage' }])
  const scroll = useRef<ScrollView>(null)
  const loadCarAction = useRef(data.loadCar)
  loadCarAction.current = data.loadCar
  const beforeBack = useRef<LeaveGuard | null>(null)
  const route = routes[routes.length - 1]
  const sessionKey = `${data.mode || ''}:${data.session?.role || ''}:${data.session?.accountId || ''}`
  const push = useCallback((next: Route) => setRoutes(stack => [...stack, next]), [])
  const back = useCallback(() => setRoutes(stack => stack.length > 1 ? stack.slice(0, -1) : stack), [])
  const replace = useCallback((next: Route) => setRoutes(stack => next.name === 'garage' || next.name === 'partner-home' ? [next] : [...stack.slice(0, -1), next]), [])
  const setBackGuard = useCallback((guard: LeaveGuard | null) => { beforeBack.current = guard }, [])
  const nav = useRef<Navigation>({ push, back, replace, setGuard: setBackGuard }).current
  useEffect(() => { setRoutes([{ name: data.session?.role === 'partner' ? 'partner-home' : 'garage' }]); beforeBack.current = null }, [sessionKey, data.session?.role])
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false })
    if ('carId' in route) void loadCarAction.current(route.carId).catch(() => {})
  }, [route])
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!data.session || routes.length < 2) return false
      if (beforeBack.current) beforeBack.current(back); else back()
      return true
    })
    return () => subscription.remove()
  }, [back, data.session, routes.length])

  if (!data.ready || (data.session && !workspace.ready)) return <View style={[styles.loading, { paddingTop: insets.top }]}><StatusBar style="dark" /><Text style={styles.loginBrand}>Carpas</Text><ActivityIndicator color={colors.primary} /><Text style={textStyles.muted}>Открываем ваш гараж…</Text></View>
  if (!data.session) return <View style={styles.root}><StatusBar style="dark" /><Login /></View>

  const car = 'carId' in route ? cars.find(item => item.id === route.carId) : undefined
  let content
  if ('carId' in route && !car) content = <View style={styles.screen}><BackLink onPress={back} /><Card><Text style={textStyles.heading}>Автомобиль недоступен</Text><Text style={textStyles.muted}>Данные ещё не загружены или доступ к автомобилю изменился. Вернитесь в гараж и обновите данные.</Text><Button title="В гараж" onPress={() => replace({ name: 'garage' })} /></Card></View>
  else if (route.name === 'car' && car) content = <CarScreen car={car} nav={nav} />
  else if (route.name === 'history' && car) content = <History car={car} nav={nav} />
  else if (route.name === 'docs' && car) content = <Documents car={car} nav={nav} />
  else if (route.name === 'draft' && car) content = <Draft car={car} nav={nav} setBackGuard={setBackGuard} />
  else if (route.name === 'maintenance' && car) content = <MaintenanceScreen car={car} nav={nav} />
  else if (route.name === 'wishlist' && car) content = <WishlistScreen car={car} nav={nav} />
  else if (route.name === 'car-edit' && car) content = <CarFormScreen car={car} nav={nav} />
  else if (route.name === 'car-create') content = <CarFormScreen nav={nav} />
  else if (route.name === 'profile') content = <ProfileEditScreen nav={nav} />
  else if (route.name === 'security') content = <SecurityScreen nav={nav} />
  else if (route.name === 'requests') content = <RequestsScreen nav={nav} />
  else if (route.name === 'support') content = <SupportScreen nav={nav} />
  else if (route.name === 'partner-home') content = <PartnerDashboardScreen nav={nav} />
  else if (route.name === 'crm') content = <ClientsScreen nav={nav} />
  else if (route.name === 'client') content = <ClientScreen clientId={route.clientId} nav={nav} />
  else if (route.name === 'company') content = <CompanyScreen nav={nav} />
  else if (route.name === 'tech-cards') content = <TechCardsScreen nav={nav} />
  else if (route.name === 'tech-card') content = <TechCardScreen slug={route.slug} nav={nav} />
  else if (route.name === 'work-order' && car) content = <WorkOrderScreen car={car} nav={nav} />
  else if (route.name === 'settings') content = <Settings nav={nav} />
  else if (route.name === 'notifications') content = <NotificationsScreen nav={nav} />
  else content = <Garage nav={nav} />

  return <View style={[styles.root, { paddingTop: insets.top }]}><StatusBar style="dark" />
    <View style={styles.chrome}><Header nav={{ ...nav, push: next => { const go = () => push(next); if (beforeBack.current) beforeBack.current(go); else go() }, replace: next => { const go = () => replace(next); if (beforeBack.current) beforeBack.current(go); else go() } }} /><OfflineStatus /></View>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 20) + 24 }]}
        refreshControl={['draft', 'work-order', 'car-edit', 'car-create', 'profile', 'company'].includes(route.name) ? undefined : <RefreshControl refreshing={data.syncStatus === 'syncing'} onRefresh={() => { void Promise.all([data.refresh(), workspace.refresh()]).catch(() => {}) }} tintColor={colors.primary} colors={[colors.primary]} />}>
        {workspace.error ? <View accessibilityRole="alert" style={styles.errorBox}><Text style={styles.errorText}>{workspace.error}</Text></View> : null}
        {data.error && data.syncStatus === 'error' ? <View style={styles.errorBox}><Text style={styles.errorText}>{data.error}</Text></View> : null}
        <View key={JSON.stringify(route)}>{content}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  </View>
}

const styles = StyleSheet.create({
  demoQuickEntry: { gap: 8, paddingBottom: 18 }, maintenanceSummary: { gap: 8 }, progressTrack: { height: 5, borderRadius: 3, backgroundColor: colors.elevated, overflow: 'hidden' }, progressFill: { height: 5, borderRadius: 3 },
  flex: { flex: 1 }, root: { flex: 1, backgroundColor: colors.background }, loading: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', gap: 20 },
  chrome: { paddingHorizontal: 12, paddingTop: 8 }, content: { paddingHorizontal: 12 }, screen: { gap: 16, paddingTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center' }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, borderRadius: 20, minHeight: 62, paddingHorizontal: 10, paddingVertical: 6 },
  headerBrandButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 4, paddingRight: 10 }, brandMark: { width: 31, alignItems: 'center' },
  headerBrand: { fontSize: 26, letterSpacing: -1.2, fontWeight: '500', color: colors.text },
  statusLine: { minHeight: 35, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 6 }, statusDot: { width: 5, height: 5, borderRadius: 3 }, statusText: { flex: 1, fontSize: 11, lineHeight: 16, color: colors.muted }, draftCount: { flexDirection: 'row', gap: 4, alignItems: 'center' }, draftCountText: { fontSize: 11, color: colors.accent },
  loginContent: { flexGrow: 1, paddingHorizontal: 20, maxWidth: 520, width: '100%', alignSelf: 'center' }, loginBrandBlock: { alignItems: 'center', paddingBottom: 26 }, loginMark: { width: 66, height: 54, alignItems: 'center', justifyContent: 'center' }, loginBrand: { fontSize: 52, letterSpacing: -2.6, fontWeight: '500', color: colors.text, lineHeight: 64 }, loginCaption: { fontSize: 13, lineHeight: 21, color: colors.secondary, textAlign: 'center', marginTop: 9 },
  loginCard: { borderRadius: 16, paddingHorizontal: 15, paddingVertical: 18, gap: 16 }, loginFormHeading: { gap: 5, marginTop: 2, marginBottom: 2 }, segmented: { flexDirection: 'row', backgroundColor: colors.elevated, borderRadius: 11, padding: 3, gap: 3 }, segment: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 8, paddingVertical: 8, paddingHorizontal: 6 }, segmentActive: { backgroundColor: colors.surface }, segmentText: { color: colors.muted, fontSize: 13 }, segmentTextActive: { color: colors.text, fontWeight: '600' },
  passwordWrap: { minHeight: 48, flexDirection: 'row', alignItems: 'center', borderRadius: 12, backgroundColor: colors.field, borderWidth: 1, borderColor: colors.borderSubtle }, passwordInput: { flex: 1, minHeight: 48, paddingVertical: 11, paddingLeft: 14, fontSize: 16, lineHeight: 23, color: colors.text }, passwordEye: { width: 48, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  centerLink: { minHeight: 32, alignItems: 'center', justifyContent: 'center' }, linkText: { color: colors.accent, fontSize: 13, lineHeight: 20 }, divider: { height: 1, backgroundColor: colors.borderSubtle }, centerHint: { fontSize: 12, color: colors.muted, textAlign: 'center' }, demoEntry: { paddingVertical: 26, gap: 11 }, demoEntryTitle: { color: colors.text, fontSize: 17, textAlign: 'center' }, demoEntryText: { color: colors.muted, fontSize: 12, lineHeight: 19, textAlign: 'center', marginBottom: 3 }, legal: { fontSize: 11, lineHeight: 18, color: colors.muted, textAlign: 'center' }, legalLink: { color: colors.accent, textDecorationLine: 'underline' }, previewLabel: { textAlign: 'center', color: colors.muted, fontSize: 10, lineHeight: 17, paddingTop: 18, paddingBottom: 4 },
  errorBox: { backgroundColor: colors.dangerSoft, borderRadius: 12, padding: 12, marginBottom: 4 }, errorText: { color: colors.danger, fontSize: 13, lineHeight: 20 },
  pageTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 1 }, compactButton: { paddingHorizontal: 13 }, garageIntro: { fontSize: 13, lineHeight: 20, color: colors.muted, marginTop: -7, marginBottom: 1 }, carList: { gap: 18 }, garageTile: { backgroundColor: colors.surface, borderRadius: 16, overflow: 'hidden' }, carPhoto: { aspectRatio: 1.6, backgroundColor: colors.elevated, overflow: 'hidden', borderTopLeftRadius: 14, borderTopRightRadius: 14 }, carHero: { aspectRatio: 1.68, borderRadius: 20 }, photoFallback: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 }, yearPill: { position: 'absolute', top: 12, right: 12, backgroundColor: colors.surface, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 }, yearText: { color: colors.secondary, fontSize: 11, lineHeight: 16 }, garageTileBody: { paddingHorizontal: 14, paddingTop: 13, paddingBottom: 14, gap: 13 }, carTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 26 }, carTileTitle: { flex: 1, fontSize: 16, lineHeight: 24, color: colors.text, fontWeight: '500' }, carMileage: { fontSize: 12, lineHeight: 20, color: colors.muted }, garageFootnote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 3, paddingHorizontal: 8 }, garageFootnoteText: { flexShrink: 1, fontSize: 11, lineHeight: 17, color: colors.muted },
  emptyCard: { alignItems: 'center', paddingVertical: 34, gap: 14 }, emptyText: { fontSize: 14, lineHeight: 22, textAlign: 'center', color: colors.muted }, carHeading: { gap: 5, marginTop: -7, marginBottom: 3 }, specs: { flexDirection: 'row', borderRadius: 15, backgroundColor: colors.surface, paddingVertical: 16 }, spec: { flex: 1, gap: 5, paddingHorizontal: 12 }, specBorder: { borderRightWidth: 1, borderRightColor: colors.borderSubtle }, specLabel: { fontSize: 11, lineHeight: 17, color: colors.muted }, specValue: { fontSize: 14, lineHeight: 22, color: colors.text }, identifiers: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9, flexWrap: 'wrap', paddingHorizontal: 3 }, identifierBlock: { gap: 3 }, vin: { color: colors.secondary, fontSize: 12, lineHeight: 19, letterSpacing: .4 }, plate: { paddingVertical: 7, paddingHorizontal: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8 }, plateText: { color: colors.text, fontSize: 13, fontWeight: '500', letterSpacing: .5 },
  cardSectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }, sectionIconTitle: { flexDirection: 'row', alignItems: 'center', gap: 9 }, visitTitle: { color: colors.text, fontSize: 16, lineHeight: 24, fontWeight: '500' }, visitMeta: { flexDirection: 'row', gap: 7, alignItems: 'center', flexWrap: 'wrap' }, metaDot: { color: colors.muted }, notePreview: { color: colors.secondary, fontSize: 14, lineHeight: 22 }, menuCard: { padding: 4, gap: 0 }, menuDivider: { height: 1, backgroundColor: colors.borderSubtle, marginHorizontal: 16 }, pageSubtitle: { fontSize: 13, lineHeight: 21, color: colors.muted, marginTop: -8 }, filters: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' }, filterChip: { paddingHorizontal: 14, paddingVertical: 10, minHeight: 40, justifyContent: 'center', borderRadius: 11, borderWidth: 1, borderColor: colors.border, backgroundColor: 'transparent' }, filterChipSelected: { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft }, filterText: { fontSize: 12, color: colors.muted }, filterTextSelected: { color: colors.accent, fontWeight: '500' }, events: { gap: 14 }, eventCard: { gap: 12 }, eventDate: { fontSize: 12, lineHeight: 19, color: colors.muted }, serviceTags: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' }, serviceTag: { backgroundColor: colors.elevated, borderRadius: 7, paddingVertical: 5, paddingHorizontal: 8 }, serviceTagText: { fontSize: 11, lineHeight: 16, color: colors.secondary }, localNotice: { fontSize: 12, lineHeight: 19, color: colors.warning }, expandButton: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 34, alignSelf: 'flex-start' },
  documentViewer: { flex: 1, backgroundColor: colors.text, paddingHorizontal: 16 }, documentViewerHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 10 }, documentViewerTitle: { flex: 1, fontSize: 16, lineHeight: 23, color: colors.onPrimary }, documentViewerClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 }, documentViewerImage: { flex: 1, width: '100%' }, documentViewerError: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, paddingHorizontal: 24 }, documentViewerMessage: { fontSize: 15, lineHeight: 23, color: colors.onPrimary, textAlign: 'center' },
  infoStrip: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: colors.elevated, borderRadius: 14, padding: 14 }, infoStripText: { flex: 1, fontSize: 12, lineHeight: 19, color: colors.secondary }, documentCard: { flexDirection: 'row', gap: 14 }, docPreview: { width: 72, minHeight: 102, borderRadius: 12, backgroundColor: colors.elevated, alignItems: 'center', justifyContent: 'center', gap: 8 }, docKind: { fontSize: 10, color: colors.muted, maxWidth: 65, textAlign: 'center' }, documentBody: { flex: 1, gap: 10 }, twoFields: { flexDirection: 'row', gap: 12 }, profileRow: { flexDirection: 'row', alignItems: 'center', gap: 13 }, avatar: { width: 58, height: 58, backgroundColor: colors.accentSoft, borderRadius: 29, justifyContent: 'center', alignItems: 'center' }, avatarText: { fontSize: 25, color: colors.primary, fontWeight: '400' }, profileName: { fontSize: 20, lineHeight: 28, color: colors.text, marginBottom: 3 }, profileField: { gap: 6 }, profileValue: { fontSize: 15, lineHeight: 23, color: colors.text }, sectionLabel: { fontSize: 12, fontWeight: '500', color: colors.muted, paddingHorizontal: 5, marginTop: 2 }, switchRow: { flexDirection: 'row', gap: 14, alignItems: 'center' }, switchCopy: { flex: 1, gap: 5 },
})
