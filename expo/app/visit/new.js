import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { SymbolView } from '../../src/components/symbol'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { apiErrorMessage, carApiFor, detailingApi, mediaUrl } from '../../src/api'
import { DateField } from '../../src/components/date-field'
import { ErrorText } from '../../src/components/sheet'
import { Button, Card, Field, Input } from '../../src/components/ui'
import { PartsItemsEditor, WorkItemsEditor } from '../../src/components/visit/line-items'
import { PhotoPicker, photoToDataUrl } from '../../src/components/visit/photo-picker'
import { ServicesPicker } from '../../src/components/visit/services-picker'
import { serviceLabel } from '../../src/crm'
import { useGoBack } from '../../src/navigation'
import { useSession } from '../../src/session'
import {
  carDocDeletableByOwner,
  carDocHasImageThumbnail,
  VISIT_NOTE_MAX_LEN,
  VISIT_TITLE_MAX_LEN,
  clampVisitTitle,
  clampVisitTitleInput,
  resolveVisitMileageRange,
  visitMileageError,
  visitMileageHint,
  dedupeOfferedStrings,
  fmtDateTime,
  fmtKm,
  isSameCalendarDayAsVisit,
  OFFERED_SERVICE_MAX_LEN,
  serviceVisitMinDate,
  splitWashDetailingServices,
  VISIT_COMMENT_EMPTY_HINT,
  visitReadonlyFormNotice,
} from '../../src/shared'
import { colors } from '../../src/theme'

const EMPTY = { title: '', date: null, mileageKm: '', price: '', note: '', services: [], maintenanceServices: [] }
// Поля визита сервиса — как черновик `HistoryPage` сайта в режиме детейлинга.
const SERVICE_EMPTY = {
  masterName: '',
  reason: '',
  workItems: [],
  partsItems: [],
  warrantyText: '',
  nextContactAt: null,
  internalNote: '',
  allowPublicPhotos: true,
}
const INTERNAL_NOTE_MAX = 1000
const REMIND_DAYS = [7, 15, 30, 90]

const newRowId = () => String(Date.now() + Math.random())

function daysFromNow(days) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d
}

/** Дата `YYYY-MM-DD` (по Москве) — в Date на полдень этого дня. */
function dateFromYmd(ymd) {
  const [y, m, d] = String(ymd).split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

/** Счётчик символов — только когда до лимита осталось мало, как `CharCount` сайта. */
function CharCount({ length, max }) {
  if (length < max * 0.8) return null
  return <Text style={{ fontSize: 13, color: colors.textMuted, textAlign: 'right' }}>{`${length} / ${max}`}</Text>
}

function Checkbox({ checked, onChange, label }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, opacity: pressed ? 0.6 : 1 })}
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 7,
          borderWidth: checked ? 0 : 1.5,
          borderColor: colors.borderStrong,
          backgroundColor: checked ? colors.accentSolid : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked ? <SymbolView name="checkmark" size={13} weight="bold" tintColor={colors.onAccent} /> : null}
      </View>
      <Text style={{ flex: 1, fontSize: 15, lineHeight: 20, color: colors.text }}>{label}</Text>
    </Pressable>
  )
}

/** Последний сохранённый визит сервиса над формой — как `DetailingLastVisitPreview` сайта. */
function LastVisitPreview({ event }) {
  const { wash, other } = splitWashDetailingServices(event.services)
  const line = (label, list) =>
    list?.length ? (
      <Text style={{ fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>
        <Text style={{ fontWeight: '600', color: colors.text }}>{label}</Text> {list.map(serviceLabel).join(', ')}
      </Text>
    ) : null
  const note = String(event.note || '').trim()
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{event.title || 'Событие'}</Text>
      <Text style={{ fontSize: 14, color: colors.textMuted }}>
        {[fmtDateTime(event.at), fmtKm(event.mileageKm), event.price].filter(Boolean).join(' · ')}
      </Text>
      {line('ТО:', event.maintenanceServices)}
      {line('Уход:', wash)}
      {line('Детейлинг:', other)}
      <Text style={{ fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>
        <Text style={{ fontWeight: '600', color: colors.text }}>Рекомендации мастера:</Text>{' '}
        {note || <Text style={{ color: colors.textMuted }}>{VISIT_COMMENT_EMPTY_HINT}</Text>}
      </Text>
    </View>
  )
}

function dayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Дата визита для API — полдень UTC выбранного дня, как `isoFromDateInput` сайта. */
function isoFromDay(d) {
  return `${dayKey(d)}T12:00:00.000Z`
}

function Section({ title }) {
  return (
    <Text accessibilityRole="header" style={{ fontSize: 13, fontWeight: '600', color: colors.textMuted, textTransform: 'uppercase', marginTop: 4 }}>
      {title}
    </Text>
  )
}

/**
 * Визит у сервиса (сессия детейлинга) — те же поля плюс заказ-наряд, «Для владельца» и «Только для сервиса».
 * Новая запись в бортжурнал владельца. Повторяет форму сайта (`HistoryPage`, режим владельца):
 * заголовок, дата, пробег с проверкой по соседним визитам, стоимость, услуги, фото, комментарий.
 */
export default function NewVisitScreen() {
  const { carId: rawCarId, eventId: rawEventId } = useLocalSearchParams()
  const carId = String(rawCarId || '')
  // С eventId форма правит существующий визит владельца, без него — новая запись.
  const editId = rawEventId ? String(rawEventId) : null
  const router = useRouter()
  const goBack = useGoBack({ pathname: '/car/[id]', params: { id: carId } })
  const insets = useSafeAreaInsets()
  const { sessionRef } = useSession()
  const { role, api, token } = carApiFor(sessionRef.current)
  const service = role === 'detailing'
  const [detailing, setDetailing] = useState(null)

  const [status, setStatus] = useState('loading')
  const [loadError, setLoadError] = useState('')
  const [events, setEvents] = useState([])
  const [form, setForm] = useState(service ? { ...EMPTY, ...SERVICE_EMPTY } : EMPTY)
  const [photos, setPhotos] = useState([])
  const [saving, setSaving] = useState('')
  const [error, setError] = useState('')
  const [initial, setInitial] = useState(null)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const load = useCallback(async () => {
    setStatus('loading')
    try {
      const [list, docs, me] = await Promise.all([
        api.events(token, carId),
        editId ? api.docs(token, carId) : Promise.resolve([]),
        // Профиль сервиса: свой справочник услуг, заказ-наряд и текст гарантии.
        service ? detailingApi.me(token).catch(() => null) : Promise.resolve(null),
      ])
      setEvents(list)
      if (service) setDetailing(me?.detailing || null)
      if (editId) {
        const evt = list.find((e) => String(e.id) === editId)
        const own = service ? evt?.source === 'service' : evt?.source === 'owner'
        if (!evt || !own) {
          setLoadError(evt ? 'Запись сервиса можно только посмотреть.' : 'Визит не найден — возможно, его удалили.')
          setStatus('error')
          return
        }
        if (service && !isSameCalendarDayAsVisit(evt.createdAt || evt.at)) {
          setLoadError(visitReadonlyFormNotice('detailing', evt))
          setStatus('error')
          return
        }
        const nextForm = {
          title: clampVisitTitleInput(evt.title || ''),
          date: evt.at ? new Date(evt.at) : null,
          mileageKm: evt.mileageKm ? String(evt.mileageKm) : '',
          price: evt.price || '',
          note: String(evt.note || ''),
          services: Array.isArray(evt.services) ? evt.services : [],
          maintenanceServices: Array.isArray(evt.maintenanceServices) ? evt.maintenanceServices : [],
          ...(service
            ? {
                masterName: String(evt.masterName || ''),
                reason: String(evt.reason || ''),
                workItems: (evt.workItems || []).map((it) => ({ ...it, id: String(it.id || newRowId()) })),
                partsItems: (evt.partsItems || []).map((it) => ({ ...it, id: String(it.id || newRowId()) })),
                warrantyText: String(evt.warrantyText || ''),
                nextContactAt: evt.nextContactAt ? new Date(evt.nextContactAt) : null,
                internalNote: String(evt.internalNote || '').slice(0, INTERNAL_NOTE_MAX),
                allowPublicPhotos: evt.allowPublicPhotos !== false,
              }
            : {}),
        }
        const nextPhotos = docs
          .filter((d) => String(d.eventId) === editId && carDocHasImageThumbnail(d))
          .map((d) => ({ uri: mediaUrl(d.url), docId: d.id, removable: service || carDocDeletableByOwner(d) }))
        setForm(nextForm)
        setPhotos(nextPhotos)
        setInitial({ form: nextForm, photoIds: nextPhotos.map((p) => p.docId), at: evt.at })
        setStatus('ready')
        return
      }
      setStatus('ready')
    } catch (e) {
      setLoadError(apiErrorMessage(e, 'Не удалось открыть форму. Проверьте интернет.'))
      setStatus('error')
    }
  }, [token, carId, editId, api, service])

  useEffect(() => {
    load()
  }, [load])

  const today = useMemo(() => new Date(), [])
  const date = form.date || today
  const range = useMemo(() => resolveVisitMileageRange(events, isoFromDay(date), editId), [events, date, editId])
  const dirty = initial
    ? JSON.stringify(form) !== JSON.stringify(initial.form) ||
      photos.map((p) => p.docId || p.uri).join() !== initial.photoIds.join()
    : Boolean(
        form.title.trim() || form.mileageKm || form.price.trim() || form.note.trim() ||
          form.services.length || form.maintenanceServices.length || photos.length ||
          (service && (form.masterName.trim() || form.reason.trim() || form.workItems.length || form.partsItems.length ||
            form.warrantyText.trim() || form.nextContactAt || form.internalNote.trim())),
      )

  const close = () => {
    if (!dirty || saving) {
      if (!saving) goBack()
      return
    }
    Alert.alert(editId ? 'Закрыть без сохранения?' : 'Закрыть запись?', editId ? 'Изменения не сохранятся.' : 'Введённые данные не сохранятся.', [
      { text: 'Продолжить', style: 'cancel' },
      { text: 'Закрыть', style: 'destructive', onPress: () => goBack() },
    ])
  }

  // После сохранения — в карточку авто: назад к ней, если она в стеке, иначе вместо формы.
  // После правки — назад к визиту.
  const goToCar = () => (editId ? goBack() : router.dismissTo({ pathname: '/car/[id]', params: { id: carId } }))

  const save = async () => {
    setError('')
    const km = Number(form.mileageKm || 0)
    const mileageError = visitMileageError(km, range)
    if (mileageError) {
      setError(mileageError)
      return
    }
    if (service && (!form.title.trim() || !km || !(form.services.length + form.maintenanceServices.length))) {
      setError('Чтобы сохранить визит в истории, укажите заголовок, услугу и пробег.')
      return
    }
    const payload = {
      title: clampVisitTitle(form.title),
      mileageKm: form.mileageKm,
      price: form.price.trim(),
      note: form.note.trim().slice(0, VISIT_NOTE_MAX_LEN) || null,
      services: dedupeOfferedStrings(form.services, OFFERED_SERVICE_MAX_LEN),
      maintenanceServices: dedupeOfferedStrings(form.maintenanceServices, OFFERED_SERVICE_MAX_LEN),
      ...(service
        ? {
            // Советы по уходу в форме сервиса не правятся: при правке оставляем сохранённые.
            ...(editId ? {} : { careTips: { important: '', tips: [] } }),
            internalNote: form.internalNote.trim().slice(0, INTERNAL_NOTE_MAX) || null,
            nextContactAt: form.nextContactAt ? isoFromDay(form.nextContactAt) : null,
            allowPublicPhotos: Boolean(form.allowPublicPhotos),
            reason: form.reason.trim().slice(0, 1000) || null,
            masterName: form.masterName.trim().slice(0, 255) || null,
            warrantyText: form.warrantyText.trim().slice(0, 5000) || null,
            workItems: form.workItems,
            partsItems: form.partsItems,
          }
        : {}),
      ...(editId
        ? dayKey(date) !== dayKey(new Date(initial.at || Date.now()))
          ? { at: isoFromDay(date) }
          : {}
        : dayKey(date) !== dayKey(today)
          ? { at: isoFromDay(date) }
          : {}),
    }
    setSaving('Сохраняем запись…')
    let event
    try {
      event = editId
        ? await api.updateEvent(token, carId, editId, payload)
        : await api.createEvent(token, carId, { type: 'visit', ...payload })
    } catch (e) {
      setSaving('')
      setError(apiErrorMessage(e, 'Не удалось сохранить запись. Проверьте интернет и попробуйте ещё раз.'))
      return
    }
    let failed = 0
    // Убранные при правке фото удаляем, новые (без docId) загружаем.
    const keptIds = new Set(photos.map((p) => p.docId).filter(Boolean))
    for (const docId of initial?.photoIds || []) {
      if (keptIds.has(docId)) continue
      try {
        await api.deleteDoc(token, docId)
      } catch {
        failed++
      }
    }
    const fresh = photos.filter((p) => !p.docId)
    for (let i = 0; i < fresh.length; i++) {
      setSaving(`Загружаем фото ${i + 1} из ${fresh.length}…`)
      try {
        const url = await photoToDataUrl(fresh[i])
        await api.createDoc(token, carId, { title: 'Фото', kind: 'photo', url, eventId: event?.id })
      } catch {
        failed++
      }
    }
    setSaving('')
    if (failed) {
      Alert.alert(
        'Запись сохранена',
        `Не удалось обновить фото: ${failed}. Попробуйте ещё раз в подробностях визита.`,
        [{ text: 'Понятно', onPress: goToCar }],
      )
      return
    }
    goToCar()
  }

  const hint = visitMileageHint(range)
  const workOrder = service && Boolean(detailing?.workOrderEnabled)
  const minDate = useMemo(() => (service ? dateFromYmd(serviceVisitMinDate()) : undefined), [service])
  const lastVisit = useMemo(
    () =>
      service && !editId
        ? events
            .filter((e) => e.source === 'service' && !e.isDraft)
            .sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))[0] || null
        : null,
    [service, editId, events],
  )

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen options={{ gestureEnabled: !dirty && !saving }} />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          paddingTop: insets.top + 8,
          paddingBottom: 8,
          gap: 12,
        }}
      >
        <Pressable accessibilityRole="button" hitSlop={10} onPress={close} disabled={Boolean(saving)}>
          <Text style={{ fontSize: 17, color: saving ? colors.textMuted : colors.accent }}>Отмена</Text>
        </Pressable>
        <Text accessibilityRole="header" style={{ flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '600', color: colors.text }}>
          {service ? (editId ? 'Редактировать визит' : 'Новый визит') : editId ? 'Редактировать запись' : 'Новая запись'}
        </Text>
        <View style={{ width: 60 }} />
      </View>

      {status === 'loading' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : status === 'error' ? (
        <View style={{ padding: 16 }}>
          <Card style={{ padding: 20, gap: 12, alignItems: 'flex-start' }}>
            <Text selectable style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>{loadError}</Text>
            <Button title="Повторить" variant="ghost" onPress={load} />
          </Card>
        </View>
      ) : (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 24 }}
          >
            {service && !editId ? (
              <Card style={{ padding: 16, gap: 10 }}>
                <Text style={{ fontSize: 13, color: colors.textMuted }}>Последний сохранённый визит по этому авто</Text>
                {lastVisit ? (
                  <LastVisitPreview event={lastVisit} />
                ) : (
                  <Text style={{ fontSize: 14, lineHeight: 20, color: colors.textMuted }}>
                    Пока нет сохранённых визитов — этот визит станет первой записью в истории.
                  </Text>
                )}
              </Card>
            ) : null}

            <Card style={{ padding: 16, gap: 16 }}>
              <Section title="Основное" />
              {workOrder ? (
                <Field label="Мастер-приёмщик">
                  <Input value={form.masterName} onChangeText={(t) => set({ masterName: t.slice(0, 255) })} editable={!saving} />
                </Field>
              ) : null}
              <Field label="Заголовок">
                <Input
                  value={form.title}
                  onChangeText={(t) => set({ title: clampVisitTitleInput(t) })}
                  maxLength={VISIT_TITLE_MAX_LEN}
                  placeholder="Например, Замена масла"
                  returnKeyType="next"
                  editable={!saving}
                />
              </Field>
              <Field label="Дата">
                <DateField value={date} onChange={(d) => set({ date: d })} maximumDate={today} minimumDate={minDate} />
              </Field>
              <Field label="Пробег (км)" hint={hint}>
                <Input
                  value={form.mileageKm}
                  onChangeText={(t) => {
                    const digits = t.replace(/\D/g, '').slice(0, 7)
                    if (digits && Number(digits) > 1000000) return
                    set({ mileageKm: digits })
                  }}
                  keyboardType="number-pad"
                  placeholder={range.min ? String(range.min) : '0'}
                  editable={!saving}
                />
              </Field>
              <Field label="Стоимость">
                <Input
                  value={form.price}
                  onChangeText={(t) => set({ price: t.slice(0, 100) })}
                  keyboardType="numbers-and-punctuation"
                  placeholder="₽"
                  editable={!saving}
                  accessibilityLabel="Стоимость визита"
                />
              </Field>
              {workOrder ? (
                <Field label="Причина обращения">
                  <Input
                    value={form.reason}
                    onChangeText={(t) => set({ reason: t.slice(0, 1000) })}
                    multiline
                    editable={!saving}
                    style={{ minHeight: 72, textAlignVertical: 'top', paddingTop: 12 }}
                  />
                </Field>
              ) : null}
            </Card>

            <Card style={{ padding: 16, gap: 12 }}>
              <Section title="Услуги" />
              <ServicesPicker
                services={form.services}
                maintenanceServices={form.maintenanceServices}
                onChange={(next) => set(next)}
                detailing={service ? detailing || {} : null}
              />
            </Card>

            {workOrder ? (
              <Card style={{ padding: 16, gap: 12 }}>
                <Section title="Выполненные работы (с ценами)" />
                <WorkItemsEditor items={form.workItems} onChange={(next) => set({ workItems: next })} disabled={Boolean(saving)} />
              </Card>
            ) : null}
            {workOrder ? (
              <Card style={{ padding: 16, gap: 12 }}>
                <Section title="Запасные части и материалы" />
                <PartsItemsEditor items={form.partsItems} onChange={(next) => set({ partsItems: next })} disabled={Boolean(saving)} />
              </Card>
            ) : null}

            <Card style={{ padding: 16, gap: 12 }}>
              <Section title="Фото" />
              <PhotoPicker photos={photos} onChange={setPhotos} disabled={Boolean(saving)} />
              {service && editId ? (
                <Checkbox
                  checked={form.allowPublicPhotos}
                  onChange={(v) => set({ allowPublicPhotos: v })}
                  label="Показывать фото в разделе «Фото работ» на странице сервиса"
                />
              ) : null}
            </Card>

            <Card style={{ padding: 16, gap: 12 }}>
              <Section title={service ? 'Для владельца' : 'Комментарий'} />
              {service ? <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>Рекомендации мастера</Text> : null}
              <Input
                value={form.note}
                onChangeText={(t) => set({ note: t.slice(0, VISIT_NOTE_MAX_LEN) })}
                multiline
                placeholder="Комментарии приветствуются"
                editable={!saving}
                style={{ minHeight: 110, textAlignVertical: 'top', paddingTop: 12 }}
                accessibilityLabel={service ? 'Рекомендации мастера' : 'Комментарий'}
              />
              {workOrder ? (
                <Field
                  label="Гарантийные обязательства"
                  hint={
                    String(detailing?.warrantyText || '').trim() && !form.warrantyText.trim()
                      ? 'Будет использован текст гарантии из настроек сервиса.'
                      : undefined
                  }
                >
                  <Input
                    value={form.warrantyText}
                    onChangeText={(t) => set({ warrantyText: t.slice(0, 5000) })}
                    multiline
                    editable={!saving}
                    style={{ minHeight: 90, textAlignVertical: 'top', paddingTop: 12 }}
                  />
                </Field>
              ) : null}
            </Card>

            {service ? (
              <Card style={{ padding: 16, gap: 16 }}>
                <Section title="Только для сервиса" />
                <Field label="Напомнить клиенту через">
                  <DateField
                    label="Напомнить клиенту"
                    value={form.nextContactAt}
                    onChange={(d) => set({ nextContactAt: d })}
                    onClear={() => set({ nextContactAt: null })}
                    minimumDate={today}
                    emptyDefault={daysFromNow(30)}
                  />
                  <View accessibilityLabel="Быстрый выбор даты напоминания" style={{ flexDirection: 'row', gap: 8 }}>
                    {REMIND_DAYS.map((days) => (
                      <Button key={days} title={`${days} дн.`} variant="ghost" style={{ flex: 1, paddingHorizontal: 0 }} onPress={() => set({ nextContactAt: daysFromNow(days) })} />
                    ))}
                  </View>
                </Field>
                <Field label="Внутренняя заметка">
                  <Input
                    value={form.internalNote}
                    onChangeText={(t) => set({ internalNote: t.slice(0, INTERNAL_NOTE_MAX) })}
                    multiline
                    maxLength={INTERNAL_NOTE_MAX}
                    editable={!saving}
                    style={{ minHeight: 90, textAlignVertical: 'top', paddingTop: 12 }}
                  />
                  <CharCount length={form.internalNote.length} max={INTERNAL_NOTE_MAX} />
                </Field>
              </Card>
            ) : null}
          </ScrollView>

          <View
            style={{
              paddingHorizontal: 16,
              paddingTop: 12,
              paddingBottom: Math.max(insets.bottom, 12),
              gap: 8,
              borderTopWidth: 1,
              borderTopColor: colors.borderSubtle,
              backgroundColor: colors.bg,
            }}
          >
            <ErrorText>{error}</ErrorText>
            <Button title={saving || 'Сохранить'} busy={Boolean(saving)} onPress={save} />
          </View>
        </KeyboardAvoidingView>
      )}
    </View>
  )
}
