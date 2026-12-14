import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { apiErrorMessage, carApiFor, mediaUrl, ownerGarageApi, serviceCarApi } from '../src/api'
import { PickerField } from '../src/components/picker-field'
import { ErrorText } from '../src/components/sheet'
import { Button, Card, Field, Input, tapFeedback } from '../src/components/ui'
import { photoToDataUrl } from '../src/components/visit/photo-picker'
import catalog from '../src/data/car-catalog.json'
import { dadataToken, siteUrl } from '../src/config'
import { useGoBack } from '../src/navigation'
import { useSession } from '../src/session'
import {
  describeRuPlateValidationError,
  describeVinValidationError,
  fetchDadataCitySuggestions,
  fmtInt,
  formatPhoneRuInput,
  mergeMakes,
  normDigits,
  normPlateBase,
  normPlateBaseUi,
  normPlateRegion,
  normVin,
  overrideModelsForMake,
  resolveEffectiveMileageKm,
  resolveMaxVisitMileageKm,
  ruModelsForMake,
  uniqSorted,
} from '../src/shared'
import { colors, radius } from '../src/theme'

// Как на сайте (`CarEditPage`).
const COLORS = ['Чёрный', 'Белый', 'Серый', 'Серебристый', 'Синий', 'Голубой', 'Красный', 'Бордовый', 'Зелёный', 'Жёлтый', 'Оранжевый', 'Коричневый', 'Бежевый', 'Фиолетовый']
const MAKES = mergeMakes(catalog.makes)
const YEARS = (() => {
  const out = []
  for (let y = new Date().getFullYear(); y >= 1950; y--) out.push(String(y))
  return out
})()
const CONSENT =
  'Я даю отдельное согласие на обработку VIN-кода, государственного номера, фотографий автомобиля, пробега, марки, модели, цвета, года выпуска и города для формирования истории обслуживания и передачи выбранному мной детейлинговому центру'
const EMPTY = { vin: '', make: '', model: '', year: '', mileageKm: '', color: '', plate: '', plateRegion: '', city: '', hero: '' }
// Контакты клиента — только у сервиса.
const CLIENT_EMPTY = { clientName: '', clientPhone: '', clientEmail: '' }

/** Города РФ из DaData — как `CityComboBox` сайта. */
const loadCities = (query, signal) => fetchDadataCitySuggestions(query, { signal, token: dadataToken() })

/** Модели марки: свой список (BMW, Mercedes-Benz) или пакет + российский справочник — как на сайте. */
function modelsFor(make) {
  const ru = ruModelsForMake(make)
  const override = overrideModelsForMake(make)
  if (override) return uniqSorted([...override, ...ru])
  const key = Object.keys(catalog.models).find((m) => m.toLowerCase() === String(make || '').trim().toLowerCase())
  return uniqSorted([...(key ? catalog.models[key] : []), ...ru])
}

function Checkbox({ checked, onChange, children }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={() => {
        tapFeedback()
        onChange(!checked)
      }}
      style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}
    >
      <View
        style={{
          width: 24,
          height: 24,
          marginTop: 2,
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
      <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>{children}</Text>
    </Pressable>
  )
}

/** Найденная по VIN карточка у сервиса — как `carVinMatch` сайта: фото, характеристики и действие. */
/** Кнопка под найденной карточкой (повтор, если сразу добавить не удалось); null — действия нет. */
function foundActionTitle(car) {
  if (car.alreadyInDetailingCabinet) return 'Открыть карточку'
  if (car.canAddToDetailing) return 'Добавить в кабинет'
  return null
}

function FoundCar({ car }) {
  const added = Boolean(car.alreadyInDetailingCabinet)
  const canAdd = Boolean(car.canAddToDetailing)
  const specs = [
    ['Год', car.year],
    ['Пробег', car.mileageKm == null ? '' : `${fmtInt(car.mileageKm)} км`],
    ['Цвет', car.color],
    ['Город', car.city],
  ].filter(([, v]) => v)
  const note = !canAdd && !added ? 'Эту карточку сейчас нельзя добавить в кабинет.' : ''
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        {car.hero ? (
          <Image source={{ uri: mediaUrl(car.hero) }} style={{ width: 96, height: 72, borderRadius: radius.md }} contentFit="cover" />
        ) : null}
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={{ fontSize: 20, color: colors.text }}>{[car.make, car.model].filter(Boolean).join(' ') || 'Автомобиль найден'}</Text>
          {specs.map(([label, value]) => (
            <Text key={label} style={{ fontSize: 14, color: colors.textSecondary }}>
              <Text style={{ color: colors.textMuted }}>{label}: </Text>
              {String(value)}
            </Text>
          ))}
        </View>
      </View>
      {note ? <Text style={{ fontSize: 14, lineHeight: 20, color: colors.textMuted }}>{note}</Text> : null}
    </View>
  )
}

/**
 * Добавление авто (без `id`) и правка данных авто (`id`) — как `CarEditPage` сайта.
 * У сервиса: проверка VIN по сети КарПас, найденную карточку добавляем в кабинет (или просим владельца),
 * новую заводим с контактами клиента.
 * Новое авто: сначала VIN. Если машина уже есть в КарПас без владельца — предлагаем забрать её в гараж.
 */
export default function CarFormScreen() {
  const params = useLocalSearchParams()
  const carId = params.id ? String(params.id) : null
  const router = useRouter()
  const { sessionRef } = useSession()
  const { role, api, token } = carApiFor(sessionRef.current)
  const service = role === 'detailing'
  const goBack = useGoBack(carId ? { pathname: '/car/[id]', params: { id: carId } } : service ? '/crm' : '/garage')
  const insets = useSafeAreaInsets()
  // Из CRM приходят VIN и контакты клиента («Добавить авто», «Запросить доступ к авто»).
  // Параметры читаем один раз при открытии формы.
  const [prefill] = useState(() => ({
      vin: normVin(String(params.vin || '')),
      ...(service
        ? {
            ...CLIENT_EMPTY,
            clientName: String(params.clientName || ''),
            clientPhone: params.clientPhone ? formatPhoneRuInput(String(params.clientPhone)) : '',
            clientEmail: String(params.clientEmail || ''),
          }
        : {}),
  }))
  const [found, setFound] = useState(null)

  const [status, setStatus] = useState(carId ? 'loading' : 'ready')
  const [loadError, setLoadError] = useState('')
  const [phase, setPhase] = useState(carId ? 'form' : 'vin')
  const [form, setForm] = useState(() => ({ ...EMPTY, ...prefill }))
  const [initial, setInitial] = useState(() => ({ ...EMPTY, ...prefill }))
  const [minMileage, setMinMileage] = useState(0)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const load = useCallback(async () => {
    if (!carId) return
    setStatus('loading')
    try {
      const [car, events] = await Promise.all([api.get(token, carId), api.events(token, carId)])
      const next = {
        vin: car.vin || '',
        make: car.make || '',
        model: car.model || '',
        year: car.year != null ? String(car.year) : '',
        mileageKm: String(resolveEffectiveMileageKm(car, events) || ''),
        color: car.color || '',
        plate: normPlateBaseUi(car.plate || ''),
        plateRegion: car.plateRegion || '',
        city: car.city || '',
        hero: car.hero || '',
        ...(service
          ? { clientName: car.clientName || '', clientPhone: car.clientPhone || '', clientEmail: car.clientEmail || '' }
          : {}),
      }
      setForm(next)
      setInitial(next)
      // Владелец может опустить пробег до самого большого в визитах (исправить ошибку).
      setMinMileage(resolveMaxVisitMileageKm(events))
      setStatus('ready')
    } catch (e) {
      setLoadError(apiErrorMessage(e, 'Не удалось загрузить данные авто.'))
      setStatus('error')
    }
  }, [token, carId, api, service])

  useEffect(() => {
    load()
  }, [load])

  const models = useMemo(() => modelsFor(form.make), [form.make])
  const dirty = JSON.stringify(form) !== JSON.stringify(initial)

  const close = () => {
    if (!dirty || busy) {
      if (!busy) goBack()
      return
    }
    Alert.alert('Закрыть без сохранения?', 'Изменения не сохранятся.', [
      { text: 'Продолжить', style: 'cancel' },
      { text: 'Закрыть', style: 'destructive', onPress: () => goBack() },
    ])
  }

  const checkVin = async () => {
    setError('')
    const vin = normVin(form.vin)
    const vinErr = describeVinValidationError(vin)
    if (vinErr || vin.length !== 17) {
      setError(vinErr || 'Введите полный VIN из 17 символов.')
      return
    }
    setBusy('vin')
    if (service) {
      try {
        const matches = await serviceCarApi.searchByVin(token, vin)
        const match =
          matches.find((c) => c.alreadyInDetailingCabinet) || matches.find((c) => c.canAddToDetailing) || matches[0] || null
        setFound(match)
        setPhase(match ? 'found' : 'form')
        // Машина уже есть в КарПас — сразу добавляем в кабинет вместе с владельцем и открываем карточку, без подтверждений.
        if (match && (match.alreadyInDetailingCabinet || match.canAddToDetailing)) await addFound(match, vin)
      } catch (e) {
        setError(apiErrorMessage(e, 'Не удалось проверить VIN. Попробуйте ещё раз.'))
      } finally {
        setBusy('')
      }
      return
    }
    try {
      const res = await ownerGarageApi.lookupForAdd(token, vin)
      if (res?.status === 'not_found') {
        setPhase('form')
      } else if (res?.status === 'orphan') {
        const c = res.car || {}
        const name = [c.make, c.model].filter(Boolean).join(' ') || 'Автомобиль'
        Alert.alert(
          'Автомобиль уже в системе',
          `${name}${c.year ? `, ${c.year} г.` : ''}\n\nПо этому VIN есть карточка без владельца (её вели сервисы). Добавьте её в свой гараж — данные и история визитов сохранятся.`,
          [
            { text: 'Отмена', style: 'cancel' },
            {
              text: 'Добавить в гараж',
              onPress: async () => {
                setBusy('attach')
                try {
                  await ownerGarageApi.attachExisting(token, c.id)
                  router.replace({ pathname: '/car/[id]', params: { id: String(c.id) } })
                } catch (e) {
                  setBusy('')
                  setError(apiErrorMessage(e, 'Не удалось добавить авто. Попробуйте ещё раз.'))
                }
              },
            },
          ],
        )
      } else {
        setError('По этому VIN машина уже привязана к владельцу в КарПас. Добавить её к себе нельзя.')
      }
    } catch (e) {
      setError(apiErrorMessage(e, 'Не удалось проверить VIN. Проверьте интернет.'))
    } finally {
      setBusy((b) => (b === 'vin' ? '' : b))
    }
  }

  async function addFound(car, vin) {
    const openCar = () => router.replace({ pathname: '/car/[id]', params: { id: String(car.id) } })
    if (car.alreadyInDetailingCabinet) return openCar()
    try {
      await serviceCarApi.addExisting(token, car.id, vin)
      openCar()
    } catch (e) {
      setError(apiErrorMessage(e, 'Не удалось добавить автомобиль. Проверьте VIN ещё раз.'))
    }
  }

  /** Повтор, если автоматическое добавление не удалось (например, нет сети). */
  const confirmFound = async () => {
    setError('')
    setBusy('link')
    try {
      await addFound(found, normVin(form.vin))
    } finally {
      setBusy('')
    }
  }

  const pickCover = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 })
    if (res.canceled || !res.assets?.[0]) return
    const a = res.assets[0]
    setBusy('cover')
    try {
      // Обложка как на сайте: вписываем в 1200×800.
      set({ hero: await photoToDataUrl(a, { maxW: 1200, maxH: 800, quality: 0.82 }) })
    } catch {
      setError('Не удалось прочитать фото.')
    } finally {
      setBusy('')
    }
  }

  const save = async () => {
    setError('')
    if (!carId && !consent) {
      setError('Подтвердите согласие на обработку данных автомобиля.')
      return
    }
    const vin = normVin(form.vin)
    const vinErr = describeVinValidationError(vin)
    if (vinErr) return setError(vinErr)
    if (!carId && vin.length !== 17) {
      return setError(service ? 'Для новой карточки в кабинете партнёра нужен полный VIN из 17 символов.' : 'Укажите полный VIN из 17 символов.')
    }
    const plateErr = describeRuPlateValidationError(form.plate, form.plateRegion)
    if (plateErr) return setError(plateErr)
    const km = Number(form.mileageKm || 0)
    if (carId && km < minMileage) {
      return setError(`Пробег не может быть меньше ${fmtInt(minMileage)} км — по истории визитов.`)
    }
    const body = {
      vin,
      make: form.make.trim(),
      model: form.model.trim(),
      year: form.year,
      mileageKm: form.mileageKm,
      color: form.color.trim(),
      plate: form.plate,
      plateRegion: form.plateRegion,
      city: form.city.trim(),
      hero: form.hero,
      ...(service
        ? { clientName: form.clientName.trim(), clientPhone: form.clientPhone.trim(), clientEmail: form.clientEmail.trim() }
        : {}),
    }

    if (!service && !carId && (form.plate || form.plateRegion)) {
      try {
        const matches = await ownerGarageApi.searchByPlate(token, normPlateBase(form.plate), normPlateRegion(form.plateRegion))
        if (Array.isArray(matches) && matches.length) {
          const go = await new Promise((resolve) =>
            Alert.alert('Возможен дубль', 'Авто с таким госномером уже может быть в сервисе. Создать карточку всё равно?', [
              { text: 'Отмена', style: 'cancel', onPress: () => resolve(false) },
              { text: 'Создать', onPress: () => resolve(true) },
            ]),
          )
          if (!go) return
        }
      } catch {
        // проверка дублей необязательна
      }
    }

    setBusy('save')
    try {
      if (carId) {
        await (service ? serviceCarApi.update : ownerGarageApi.update)(token, carId, body)
        goBack()
      } else {
        const created = await (service ? serviceCarApi.create : ownerGarageApi.create)(token, { ...body, legalConsentAccepted: true })
        router.replace({ pathname: '/car/[id]', params: { id: String(created.id) } })
      }
    } catch (e) {
      setBusy('')
      setError(apiErrorMessage(e, 'Не удалось сохранить. Проверьте интернет и попробуйте ещё раз.'))
    }
  }

  const remove = () => {
    Alert.alert(
      service ? 'Удалить авто из вашего кабинета?' : 'Удалить авто навсегда?',
      service
        ? 'Авто пропадёт из вашего списка. Ваши визиты останутся в истории авто с названием сервиса. Пустая карточка без владельца, визитов и других сервисов удалится.'
        : 'Ваши записи, документы и фото к ним будут удалены, публичные ссылки перестанут работать. Визиты, которые добавили сервисы, останутся в истории авто.',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: async () => {
            setBusy('delete')
            try {
              await (service ? serviceCarApi.remove : ownerGarageApi.remove)(token, carId)
              router.dismissTo(service ? '/crm' : '/garage')
            } catch (e) {
              setBusy('')
              setError(apiErrorMessage(e, 'Не удалось удалить авто.'))
            }
          },
        },
      ],
    )
  }

  // Шаг VIN — только у нового авто.
  const locked = !carId && phase !== 'form'
  const vinInput = (
    <Input
      value={form.vin}
      onChangeText={(t) => {
        const vin = normVin(t)
        if (vin === form.vin) return
        set({ vin })
        if (!carId) {
          setPhase('vin')
          setFound(null)
          setError('')
        }
      }}
      maxLength={17}
      autoCapitalize="characters"
      autoCorrect={false}
      spellCheck={false}
      placeholder="XTA21099012345678"
      returnKeyType={locked ? 'go' : 'done'}
      onSubmitEditing={locked && phase === 'vin' ? checkVin : undefined}
      editable={!busy}
      accessibilityLabel="VIN"
      style={{ fontVariant: ['tabular-nums'], letterSpacing: 1 }}
    />
  )
  const foundTitle = found ? foundActionTitle(found) : null
  const hero = form.hero ? (form.hero.startsWith('data:') ? form.hero : mediaUrl(form.hero)) : ''

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: insets.top + 8, paddingBottom: 8, gap: 12 }}>
        <Pressable accessibilityRole="button" hitSlop={10} onPress={close} disabled={Boolean(busy)}>
          <Text style={{ fontSize: 17, color: busy ? colors.textMuted : colors.accent }}>Отмена</Text>
        </Pressable>
        <Text accessibilityRole="header" style={{ flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '600', color: colors.text }}>
          {carId ? (service ? 'Редактирование' : 'Данные авто') : 'Новый автомобиль'}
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
          <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 24 }}>
            {locked ? (
              // Шаг VIN: описание вверху, поле и кнопка — внизу экрана, у клавиатуры.
              <Card style={{ padding: 16, gap: 12 }}>
                <Text accessibilityRole="header" style={{ fontSize: 20, color: colors.text }}>
                  Проверка VIN
                </Text>
                <Text style={{ fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
                  {service
                    ? 'Введите VIN из 17 букв и цифр. Если машина уже есть в КарПас, добавим её в кабинет — история визитов сохранится.'
                    : 'Введите VIN из 17 букв и цифр — он есть в СТС и под лобовым стеклом. Если машина уже есть в КарПас, предложим забрать её в гараж.'}
                </Text>
                {found && phase !== 'vin' ? <FoundCar car={found} /> : null}
              </Card>
            ) : (
              <Card style={{ padding: 16, gap: 12 }}>
                <Field label="VIN">{vinInput}</Field>
              </Card>
            )}

            {!locked ? (
              <>
                <Card style={{ padding: 16, gap: 16 }}>
                  <Field label="Марка">
                    <PickerField
                      label="Марка"
                      value={form.make}
                      options={MAKES}
                      onChange={(v) => set({ make: v, model: v === form.make ? form.model : '' })}
                      searchPlaceholder="Поиск марки"
                    />
                  </Field>
                  <Field label="Модель">
                    <PickerField
                      label="Модель"
                      value={form.model}
                      options={models}
                      disabled={!form.make}
                      placeholder={form.make ? 'Выбрать' : 'Сначала выберите марку'}
                      emptyText="Нет моделей для этой марки — введите название"
                      onChange={(v) => set({ model: v })}
                      searchPlaceholder="Поиск модели"
                    />
                  </Field>
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Field label="Год">
                        <PickerField
                          label="Год выпуска"
                          value={form.year}
                          options={YEARS}
                          allowCustom={false}
                          keyboardType="number-pad"
                          onChange={(v) => set({ year: normDigits(v, { max: 2100, maxLen: 4 }) })}
                        />
                      </Field>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Field label="Пробег (км)">
                        <Input
                          value={form.mileageKm}
                          onChangeText={(t) => {
                            const digits = normDigits(t, { maxLen: 7 })
                            if (digits && Number(digits) > 1000000) return
                            set({ mileageKm: digits })
                          }}
                          keyboardType="number-pad"
                          placeholder="0"
                        />
                      </Field>
                    </View>
                  </View>
                  {carId && minMileage ? (
                    <Text style={{ fontSize: 13, color: colors.textMuted, marginTop: -8 }}>
                      Не меньше {fmtInt(minMileage)} км — по истории визитов.
                    </Text>
                  ) : null}
                  <Field label="Цвет">
                    <PickerField label="Цвет" value={form.color} options={COLORS} onChange={(v) => set({ color: v })} />
                  </Field>
                  <Field label="Госномер">
                    <View style={{ flexDirection: 'row', gap: 12 }}>
                      <Input
                        value={form.plate}
                        onChangeText={(t) => set({ plate: normPlateBaseUi(t) })}
                        maxLength={6}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        placeholder="А123ВС"
                        accessibilityLabel="Госномер без региона"
                        style={{ flex: 2, letterSpacing: 1 }}
                      />
                      <Input
                        value={form.plateRegion}
                        onChangeText={(t) => set({ plateRegion: normPlateRegion(t) })}
                        maxLength={3}
                        keyboardType="number-pad"
                        placeholder="Регион"
                        accessibilityLabel="Код региона"
                        style={{ flex: 1 }}
                      />
                    </View>
                  </Field>
                  <Field label="Город">
                    {dadataToken() ? (
                      <PickerField
                        label="Город"
                        value={form.city}
                        loadOptions={loadCities}
                        onChange={(v) => set({ city: v })}
                        placeholder="Выберите город"
                        searchPlaceholder="Начните вводить город"
                        emptyText="Введите хотя бы две буквы"
                      />
                    ) : (
                      <Input value={form.city} onChangeText={(t) => set({ city: t })} placeholder="Например, Москва" autoCorrect={false} />
                    )}
                  </Field>
                </Card>

                {service ? (
                  <Card style={{ padding: 16, gap: 16 }}>
                    <Text accessibilityRole="header" style={{ fontSize: 20, color: colors.text }}>
                      Контакты клиента
                    </Text>
                    <Field label="Имя">
                      <Input value={form.clientName} onChangeText={(t) => set({ clientName: t })} textContentType="name" autoComplete="name" />
                    </Field>
                    <Field label="Телефон">
                      <Input
                        value={form.clientPhone}
                        onChangeText={(t) => set({ clientPhone: formatPhoneRuInput(t) })}
                        keyboardType="phone-pad"
                        textContentType="telephoneNumber"
                        placeholder="+7"
                      />
                    </Field>
                    <Field label="Электронная почта">
                      <Input
                        value={form.clientEmail}
                        onChangeText={(t) => set({ clientEmail: t.trim() })}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        textContentType="emailAddress"
                      />
                    </Field>
                  </Card>
                ) : null}

                <Card style={{ padding: 16, gap: 12 }}>
                  <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>Обложка</Text>
                  {hero ? (
                    <View>
                      <Pressable accessibilityRole="button" accessibilityLabel="Заменить обложку" onPress={pickCover}>
                        <Image
                          source={{ uri: hero }}
                          style={{ width: '100%', aspectRatio: 3 / 2, borderRadius: radius.md, borderCurve: 'continuous' }}
                          contentFit="cover"
                        />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Убрать обложку"
                        hitSlop={8}
                        onPress={() => set({ hero: '' })}
                        style={{
                          position: 'absolute',
                          top: 8,
                          right: 8,
                          width: 30,
                          height: 30,
                          borderRadius: 15,
                          backgroundColor: colors.mediaScrim,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <SymbolView name="xmark" size={12} weight="bold" tintColor={colors.onMedia} />
                      </Pressable>
                    </View>
                  ) : (
                    <Button title="Добавить обложку" icon="photo" variant="outline" busy={busy === 'cover'} onPress={pickCover} />
                  )}
                  <Text style={{ fontSize: 13, color: colors.textMuted }}>Альбомная съёмка · без госномера в кадре</Text>
                </Card>

                {!carId ? (
                  <Card style={{ padding: 16, gap: 10 }}>
                    <Checkbox checked={consent} onChange={setConsent}>
                      {CONSENT}
                    </Checkbox>
                    <Pressable accessibilityRole="link" onPress={() => Linking.openURL(siteUrl('/policy'))}>
                      <Text style={{ fontSize: 14, color: colors.accent }}>Политика конфиденциальности</Text>
                    </Pressable>
                  </Card>
                ) : null}

                {carId ? (
                  <Button title="Удалить авто" variant="danger" busy={busy === 'delete'} disabled={Boolean(busy)} onPress={remove} />
                ) : null}
              </>
            ) : null}
          </ScrollView>

          {locked ? (
            <View
              style={{
                paddingHorizontal: 16,
                paddingTop: 12,
                paddingBottom: Math.max(insets.bottom, 12),
                gap: 10,
                borderTopWidth: 1,
                borderTopColor: colors.borderSubtle,
                backgroundColor: colors.bg,
              }}
            >
              <Field label="VIN">{vinInput}</Field>
              <ErrorText>{error}</ErrorText>
              {phase === 'vin' ? (
                <Button title="Проверить VIN и продолжить" busy={busy === 'vin' || busy === 'attach'} onPress={checkVin} />
              ) : foundTitle ? (
                <Button title={foundTitle} busy={busy === 'link'} onPress={confirmFound} />
              ) : null}
            </View>
          ) : (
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
              <Button
                title={busy === 'save' ? 'Сохранение…' : carId ? 'Сохранить' : 'Добавить автомобиль'}
                busy={busy === 'save'}
                disabled={Boolean(busy) && busy !== 'save'}
                onPress={save}
              />
            </View>
          )}
        </KeyboardAvoidingView>
      )}
    </View>
  )
}
