import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { useRouter } from 'expo-router'
import { SymbolView } from '../src/components/symbol'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { apiErrorMessage, detailingApi, mediaUrl } from '../src/api'
import { PickerField } from '../src/components/picker-field'
import { ErrorText } from '../src/components/sheet'
import { Button, Card, Field, IconButton, Input, tapFeedback } from '../src/components/ui'
import { photoToDataUrl } from '../src/components/visit/photo-picker'
import { dadataToken, siteUrl } from '../src/config'
import { useGoBack, useRoleHome, useToLogin } from '../src/navigation'
import { useSession } from '../src/session'
import {
  BANNER_UPLOAD_SPEC_LINE,
  BUSINESS_TYPES,
  DETAILING_CUSTOM_OFFER_INPUT_MAX_LEN,
  DETAILING_ITEM_SET,
  DETAILING_SERVICES,
  DETAILING_WORKING_HOURS_MAX_LEN,
  MAINTENANCE_ITEM_SET,
  MAINTENANCE_SERVICES,
  OFFERED_SERVICE_MAX_LEN,
  avatarPlaceholderColors,
  avatarPlaceholderLetter,
  dedupeOfferedStrings,
  fetchDadataCitySuggestions,
  formatPhoneRuInput,
} from '../src/shared'
import { colors, radius } from '../src/theme'
import { showActionMenu } from '../src/components/action-menu'

const loadCities = (query, signal) => fetchDadataCitySuggestions(query, { signal, token: dadataToken() })
/** Публичная страница сервиса — как `publicDetailingPath` сайта: `/d/<slug или id>`. */
const publicDetailingPath = (d) => `/d/${encodeURIComponent(String(d?.publicSlug || d?.id || '').trim())}`
const CATALOG = new Set([...DETAILING_ITEM_SET, ...MAINTENANCE_ITEM_SET])
const BANNER_HEIGHT = 140
const LOGO = 88

let fieldSeq = 0
const newField = () => ({ id: `f${++fieldSeq}`, title: '' })

function fromDetailing(d) {
  return {
    name: d?.name || '',
    businessType: d?.businessType || 'detailing',
    servicesOffered: Array.isArray(d?.servicesOffered) ? d.servicesOffered : [],
    customServiceCategories: (Array.isArray(d?.customServiceCategories) ? d.customServiceCategories : []).map((c) => ({
      id: newField().id,
      title: c?.title || '',
      services: (c?.services || []).map((title) => ({ ...newField(), title })),
    })),
    phone: formatPhoneRuInput(d?.phone || ''),
    city: d?.city || '',
    address: d?.address || '',
    inn: d?.inn || '',
    legalName: d?.legalName || '',
    masterName: d?.masterName || '',
    warrantyText: d?.warrantyText || '',
    workOrderEnabled: Boolean(d?.workOrderEnabled),
    description: d?.description || '',
    workingHours: String(d?.workingHours ?? '').trim(),
    website: d?.website || '',
    telegram: d?.telegram || '',
    instagram: d?.instagram || '',
    logo: d?.logo || '',
    cover: d?.cover || '',
  }
}

function Section({ title, children }) {
  return (
    <Card style={{ padding: 16, gap: 14 }}>
      {title ? (
        <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '600', color: colors.text }}>
          {title}
        </Text>
      ) : null}
      {children}
    </Card>
  )
}

function Check({ on, onPress, label, hint }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      onPress={() => {
        tapFeedback()
        onPress()
      }}
      style={({ pressed }) => ({ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.6 : 1 })}
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 7,
          borderWidth: on ? 0 : 1.5,
          borderColor: colors.borderStrong,
          backgroundColor: on ? colors.accentSolid : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {on ? <SymbolView name="checkmark" size={13} weight="bold" tintColor={colors.onAccent} /> : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 16, color: colors.text }}>{label}</Text>
        {hint ? <Text style={{ fontSize: 13, lineHeight: 18, color: colors.textMuted }}>{hint}</Text> : null}
      </View>
    </Pressable>
  )
}

/** Баннер на всю ширину и логотип поверх его нижнего края — как `MediaBannerAvatarBlock` сайта. */
function MediaBlock({ cover, logo, name, email, busy, onPickCover, onRemoveCover, onPickLogo, onRemoveLogo }) {
  const coverUri = cover ? (cover.startsWith('data:') ? cover : mediaUrl(cover)) : ''
  const logoUri = logo ? (logo.startsWith('data:') ? logo : mediaUrl(logo)) : ''
  const { bg, fg } = avatarPlaceholderColors(email, name)
  const removeBadge = (label, onPress, style) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={() => {
        tapFeedback()
        onPress()
      }}
      style={[
        {
          position: 'absolute',
          width: 30,
          height: 30,
          borderRadius: 15,
          borderWidth: 2,
          borderColor: colors.surface,
          backgroundColor: colors.elevated,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <SymbolView name="xmark" size={11} weight="bold" tintColor={colors.textSecondary} />
    </Pressable>
  )
  return (
    <View style={{ paddingBottom: LOGO / 2 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={coverUri ? 'Заменить баннер' : 'Загрузить баннер'}
        disabled={Boolean(busy)}
        onPress={() => {
          tapFeedback()
          onPickCover()
        }}
        style={({ pressed }) => ({
          height: BANNER_HEIGHT,
          borderRadius: radius.md,
          borderCurve: 'continuous',
          overflow: 'hidden',
          backgroundColor: colors.elevated,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 4,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        {busy === 'cover' ? (
          <ActivityIndicator color={colors.accent} />
        ) : coverUri ? (
          <Image source={{ uri: coverUri }} style={{ position: 'absolute', inset: 0 }} contentFit="cover" transition={150} />
        ) : (
          <>
            <SymbolView name="photo" size={22} tintColor={colors.accent} />
            <Text style={{ fontSize: 15, fontWeight: '600', color: colors.accent }}>Загрузить баннер</Text>
            <Text style={{ fontSize: 12, color: colors.textMuted }}>{BANNER_UPLOAD_SPEC_LINE}</Text>
          </>
        )}
      </Pressable>
      {coverUri && !busy ? removeBadge('Убрать обложку', onRemoveCover, { top: 8, right: 8 }) : null}

      <View style={{ position: 'absolute', left: 16, bottom: 0, width: LOGO, height: LOGO }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={logoUri ? 'Заменить логотип' : 'Загрузить логотип'}
          disabled={Boolean(busy)}
          onPress={() => {
            tapFeedback()
            onPickLogo()
          }}
          style={({ pressed }) => ({
            width: LOGO,
            height: LOGO,
            borderRadius: LOGO / 2,
            borderWidth: 3,
            borderColor: colors.surface,
            overflow: 'hidden',
            backgroundColor: logoUri ? colors.elevated : bg,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.85 : 1,
          })}
        >
          {busy === 'logo' ? (
            <ActivityIndicator color={colors.accent} />
          ) : logoUri ? (
            <Image source={{ uri: logoUri }} style={{ width: LOGO, height: LOGO }} contentFit="cover" transition={150} />
          ) : (
            <Text style={{ fontSize: 32, fontWeight: '600', color: fg }}>{avatarPlaceholderLetter(email, name)}</Text>
          )}
        </Pressable>
        {logoUri && !busy ? removeBadge('Убрать логотип', onRemoveLogo, { top: -2, right: -2 }) : null}
        {!logoUri && !busy ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              right: -2,
              bottom: -2,
              width: 30,
              height: 30,
              borderRadius: 15,
              borderWidth: 2,
              borderColor: colors.surface,
              backgroundColor: colors.accentSolid,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <SymbolView name="camera.fill" size={12} tintColor={colors.onAccent} />
          </View>
        ) : null}
      </View>
    </View>
  )
}

/** Группа справочника: заголовок раскрывает список, счётчик выбранных справа. Открыта, если что-то выбрано. */
function CatalogGroup({ group, selected, onToggle }) {
  const items = Array.isArray(group.items) ? group.items : []
  const count = items.filter((x) => selected.includes(x)).length
  const [open, setOpen] = useState(count > 0)
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: colors.borderSubtle }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        style={({ pressed }) => ({ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, opacity: pressed ? 0.6 : 1 })}
      >
        <Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: colors.text }}>{group.group}</Text>
        {count ? <Text style={{ fontSize: 14, color: colors.accent, fontVariant: ['tabular-nums'] }}>{count}</Text> : null}
        <SymbolView name={open ? 'chevron.up' : 'chevron.down'} size={13} weight="semibold" tintColor={colors.textMuted} />
      </Pressable>
      {open ? (
        <View style={{ paddingBottom: 8 }}>
          {items.map((it) => (
            <Check key={it} label={it} on={selected.includes(it)} onPress={() => onToggle(it)} />
          ))}
        </View>
      ) : null}
    </View>
  )
}

/** «Настройки компании» сайта (`/detailing/landing`): профиль, услуги и заказ-наряд сервиса. */
export default function ServiceSettingsScreen() {
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const goBack = useGoBack('/crm')
  const toLogin = useToLogin()
  const roleHome = useRoleHome()
  const { sessionRef, saveSession } = useSession()
  const token = sessionRef.current?.detailingToken || ''

  const [status, setStatus] = useState('loading')
  const [detailing, setDetailing] = useState(null)
  const [form, setForm] = useState(() => fromDetailing(null))
  const initial = useRef('')
  const [offerInput, setOfferInput] = useState('')
  const [showCategoryErrors, setShowCategoryErrors] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const load = useCallback(async () => {
    if (!token) return roleHome()
    setStatus('loading')
    try {
      const me = await detailingApi.me(token)
      const d = me?.detailing || me
      const next = fromDetailing(d)
      setDetailing(d)
      setForm(next)
      initial.current = JSON.stringify(next)
      setStatus('ready')
    } catch (e) {
      if (e?.status === 401) return toLogin()
      setError(apiErrorMessage(e, 'Не удалось загрузить профиль сервиса.'))
      setStatus('error')
    }
  }, [token, toLogin, roleHome])

  useEffect(() => {
    load()
  }, [load])

  const firstSetup = detailing?.profileCompleted === false
  const dirty = status === 'ready' && JSON.stringify(form) !== initial.current
  const email = String(detailing?.email || '').trim()
  const customOffers = form.servicesOffered.filter((s) => !CATALOG.has(s))

  const close = () => {
    if (busy === 'save') return
    if (!dirty) return goBack()
    Alert.alert('Закрыть без сохранения?', 'Изменения профиля сервиса не сохранятся.', [
      { text: 'Продолжить', style: 'cancel' },
      { text: 'Закрыть', style: 'destructive', onPress: goBack },
    ])
  }

  const pickImage = async (kind) => {
    const logo = kind === 'logo'
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
      allowsEditing: true,
      aspect: logo ? [1, 1] : [4, 1],
    })
    if (res.canceled || !res.assets?.[0]) return
    setBusy(kind)
    try {
      // Размеры как на сайте (`MediaBannerAvatarBlock`, пресет detailing).
      const url = await photoToDataUrl(
        res.assets[0],
        logo ? { maxW: 360, maxH: 360, quality: 0.86 } : { maxW: 1600, maxH: 800, quality: 0.82 },
      )
      set(logo ? { logo: url } : { cover: url })
    } catch {
      setError('Не удалось прочитать фото.')
    } finally {
      setBusy('')
    }
  }

  const toggleService = (item) =>
    setForm((f) => ({
      ...f,
      servicesOffered: f.servicesOffered.includes(item) ? f.servicesOffered.filter((x) => x !== item) : [...f.servicesOffered, item],
    }))

  const addOffer = () => {
    const s = offerInput.trim().slice(0, DETAILING_CUSTOM_OFFER_INPUT_MAX_LEN)
    if (!s) return
    setForm((f) => ({ ...f, servicesOffered: dedupeOfferedStrings([...f.servicesOffered, s], OFFERED_SERVICE_MAX_LEN) }))
    setOfferInput('')
  }

  const updateCategory = (id, update) =>
    setForm((f) => ({ ...f, customServiceCategories: f.customServiceCategories.map((c) => (c.id === id ? update(c) : c)) }))

  const pickBusinessType = () => {
    const labels = BUSINESS_TYPES.map((t) => t.label)
    showActionMenu(
      { options: [...labels, 'Отмена'], cancelButtonIndex: labels.length, title: 'Тип бизнеса' },
      (i) => {
        if (i < labels.length) set({ businessType: BUSINESS_TYPES[i].key })
      },
    )
  }

  const save = async () => {
    setError('')
    const need = (cond, msg) => {
      if (!cond) setError(msg)
      return cond
    }
    if (!need(form.name.trim(), 'Укажите название.')) return
    if (!need(form.phone.trim(), 'Укажите телефон.')) return
    if (!need(form.city.trim(), 'Укажите город.')) return
    if (firstSetup) {
      if (!need(form.address.trim(), 'Укажите адрес — клиенты увидят его на вашей публичной странице.')) return
      if (!need(form.workingHours.trim(), 'Укажите режим работы.')) return
    }
    if (!need(form.servicesOffered.length > 0, 'Выберите хотя бы одну услугу.')) return
    if (form.customServiceCategories.some((c) => !c.title.trim() && c.services.some((s) => s.title.trim()))) {
      setShowCategoryErrors(true)
      setError('Укажите название категории, чтобы сохранить её услуги.')
      return
    }
    const init = JSON.parse(initial.current)
    const body = {
      ...form,
      phone: formatPhoneRuInput(form.phone).trim(),
      customServiceCategories: form.customServiceCategories
        .filter((c) => c.title.trim())
        .map((c) => ({ title: c.title.trim(), services: [...new Set(c.services.map((s) => s.title.trim()).filter(Boolean))] })),
      profileCompleted: true,
    }
    // Неизменённые картинки не отправляем заново.
    if (body.logo === init.logo) delete body.logo
    if (body.cover === init.cover) delete body.cover
    setBusy('save')
    try {
      const res = await detailingApi.updateMe(token, body)
      if (res?.detailing && sessionRef.current) saveSession({ ...sessionRef.current, detailing: res.detailing })
      if (firstSetup) router.dismissTo('/crm')
      else goBack()
    } catch (e) {
      setBusy('')
      if (e?.status === 401) return toLogin()
      setError(apiErrorMessage(e, 'Не удалось сохранить профиль сервиса.'))
    }
  }

  // Публичную страницу сервиса смотрим во внешнем браузере — отдельный экран в приложении не нужен.
  const preview = () => Linking.openURL(siteUrl(publicDetailingPath(detailing)))

  const logout = () =>
    Alert.alert('Выйти из аккаунта?', undefined, [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Выйти', style: 'destructive', onPress: toLogin },
    ])

  if (status !== 'ready') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 8, paddingHorizontal: 12, gap: 16 }}>
        <IconButton icon="chevron.left" background={colors.surface} accessibilityLabel="Назад" onPress={goBack} />
        {status === 'loading' ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 48 }} />
        ) : (
          <Card style={{ padding: 20, gap: 12, alignItems: 'flex-start' }}>
            <Text selectable style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>{error}</Text>
            <Button title="Повторить" variant="ghost" onPress={load} />
          </Card>
        )}
      </View>
    )
  }

  const businessLabel = BUSINESS_TYPES.find((t) => t.key === form.businessType)?.label || 'Выбрать'

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 12, paddingBottom: 24, gap: 16 }}
        >
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconButton icon="chevron.left" background={colors.surface} accessibilityLabel="Назад" onPress={close} />
              <Text accessibilityRole="header" style={{ flex: 1, fontSize: 30, lineHeight: 36, color: colors.text }}>
                Настройки компании
              </Text>
            </View>
            {firstSetup ? (
              <Text style={{ fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
                Для первого входа укажите название, телефон, город, адрес, режим работы и хотя бы одну услугу.
              </Text>
            ) : null}
            <Button title="Предпросмотр страницы" variant="ghost" icon="eye" onPress={preview} />
          </View>

          <Section title="Логотип и баннер">
            <MediaBlock
              cover={form.cover}
              logo={form.logo}
              name={form.name || detailing?.name}
              email={email}
              busy={busy === 'logo' || busy === 'cover' ? busy : ''}
              onPickCover={() => pickImage('cover')}
              onRemoveCover={() => set({ cover: '' })}
              onPickLogo={() => pickImage('logo')}
              onRemoveLogo={() => set({ logo: '' })}
            />
          </Section>

          <Section title="Данные компании">
            <Field label="Название">
              <Input value={form.name} onChangeText={(t) => set({ name: t })} textContentType="organizationName" />
            </Field>
            <Field label="Тип бизнеса">
              <Pressable
                accessibilityRole="button"
                onPress={pickBusinessType}
                style={({ pressed }) => ({
                  minHeight: 48,
                  paddingHorizontal: 14,
                  borderRadius: radius.md,
                  borderCurve: 'continuous',
                  backgroundColor: colors.field,
                  flexDirection: 'row',
                  alignItems: 'center',
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text style={{ flex: 1, fontSize: 16, color: colors.text }}>{businessLabel}</Text>
                <SymbolView name="chevron.up.chevron.down" size={13} tintColor={colors.textMuted} />
              </Pressable>
            </Field>
            <Field label="Телефон">
              <Input
                value={form.phone}
                onChangeText={(t) => set({ phone: formatPhoneRuInput(t) })}
                placeholder="+7 999 999 00 00"
                keyboardType="phone-pad"
                textContentType="telephoneNumber"
              />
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
                <Input value={form.city} onChangeText={(t) => set({ city: t })} placeholder="Например, Москва" />
              )}
            </Field>
            <Field label="Адрес" hint={firstSetup ? 'Обязательно при первой настройке' : undefined}>
              <Input value={form.address} onChangeText={(t) => set({ address: t })} textContentType="fullStreetAddress" />
            </Field>
            <Field label="Режим работы" hint={firstSetup ? 'Обязательно при первой настройке' : undefined}>
              <Input
                multiline
                value={form.workingHours}
                maxLength={DETAILING_WORKING_HOURS_MAX_LEN}
                onChangeText={(t) => set({ workingHours: t })}
                placeholder="Например, ежедневно 9:00–21:00"
                style={{ minHeight: 72, textAlignVertical: 'top' }}
              />
            </Field>
            <Field label="Описание">
              <Input
                multiline
                value={form.description}
                onChangeText={(t) => set({ description: t })}
                style={{ minHeight: 110, textAlignVertical: 'top' }}
              />
            </Field>
            <Field label="Сайт">
              <Input value={form.website} onChangeText={(t) => set({ website: t })} keyboardType="url" autoCapitalize="none" autoCorrect={false} />
            </Field>
            <Field label="Telegram">
              <Input value={form.telegram} onChangeText={(t) => set({ telegram: t })} autoCapitalize="none" autoCorrect={false} />
            </Field>
            <Field label="Instagram">
              <Input value={form.instagram} onChangeText={(t) => set({ instagram: t })} autoCapitalize="none" autoCorrect={false} />
            </Field>
          </Section>

          <Section title="Услуги">
            <Field label="Своя услуга" hint={`До ${DETAILING_CUSTOM_OFFER_INPUT_MAX_LEN} символов.`}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Input
                    value={offerInput}
                    maxLength={DETAILING_CUSTOM_OFFER_INPUT_MAX_LEN}
                    onChangeText={setOfferInput}
                    onSubmitEditing={addOffer}
                    returnKeyType="done"
                    placeholder="Название своей услуги"
                  />
                </View>
                <IconButton icon="plus" accessibilityLabel="Добавить услугу" onPress={addOffer} />
              </View>
            </Field>
            {customOffers.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {customOffers.map((s) => (
                  <Pressable
                    key={s}
                    accessibilityRole="button"
                    accessibilityLabel={`Убрать услугу: ${s}`}
                    onPress={() => toggleService(s)}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                      borderRadius: radius.button,
                      backgroundColor: colors.elevated,
                      opacity: pressed ? 0.6 : 1,
                    })}
                  >
                    <Text style={{ fontSize: 14, color: colors.textSecondary }}>{s}</Text>
                    <SymbolView name="xmark" size={10} weight="bold" tintColor={colors.textMuted} />
                  </Pressable>
                ))}
              </View>
            ) : null}

            <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text, marginTop: 4 }}>Свои категории услуг</Text>
            {form.customServiceCategories.map((cat, ci) => (
              <View
                key={cat.id}
                style={{ gap: 10, padding: 12, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.bg }}
              >
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
                  <View style={{ flex: 1 }}>
                    <Field
                      label="Название категории"
                      hint={
                        showCategoryErrors && !cat.title.trim() && cat.services.some((s) => s.title.trim())
                          ? 'Укажите название категории, чтобы сохранить её услуги.'
                          : undefined
                      }
                    >
                      <Input
                        value={cat.title}
                        maxLength={60}
                        accessibilityLabel={`Название категории ${ci + 1}`}
                        onChangeText={(t) => updateCategory(cat.id, (c) => ({ ...c, title: t }))}
                      />
                    </Field>
                  </View>
                  <IconButton
                    icon="trash"
                    tint={colors.danger}
                    background={colors.dangerSoft}
                    accessibilityLabel="Удалить категорию"
                    onPress={() =>
                      setForm((f) => ({ ...f, customServiceCategories: f.customServiceCategories.filter((c) => c.id !== cat.id) }))
                    }
                  />
                </View>
                {cat.services.map((svc, si) => (
                  <View key={svc.id} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <View style={{ flex: 1 }}>
                      <Input
                        value={svc.title}
                        maxLength={DETAILING_CUSTOM_OFFER_INPUT_MAX_LEN}
                        placeholder="Название услуги"
                        accessibilityLabel={`Название услуги ${si + 1}`}
                        onChangeText={(t) =>
                          updateCategory(cat.id, (c) => ({
                            ...c,
                            services: c.services.map((s) => (s.id === svc.id ? { ...s, title: t } : s)),
                          }))
                        }
                      />
                    </View>
                    <IconButton
                      icon="xmark"
                      accessibilityLabel={`Удалить услугу ${si + 1}`}
                      onPress={() => updateCategory(cat.id, (c) => ({ ...c, services: c.services.filter((s) => s.id !== svc.id) }))}
                    />
                  </View>
                ))}
                <Button
                  title="Добавить услугу"
                  icon="plus"
                  variant="ghost"
                  onPress={() => updateCategory(cat.id, (c) => ({ ...c, services: [...c.services, newField()] }))}
                />
              </View>
            ))}
            <Button
              title="Добавить категорию"
              icon="plus"
              variant="outline"
              onPress={() =>
                setForm((f) => ({
                  ...f,
                  customServiceCategories: [...f.customServiceCategories, { ...newField(), services: [newField()] }],
                }))
              }
            />

            <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text, marginTop: 4 }}>Каталог услуг</Text>
            <Text style={{ fontSize: 13, color: colors.textMuted }}>Детейлинг</Text>
            <View>
              {DETAILING_SERVICES.map((g) => (
                <CatalogGroup key={`d-${g.group}`} group={g} selected={form.servicesOffered} onToggle={toggleService} />
              ))}
            </View>
            <Text style={{ fontSize: 13, color: colors.textMuted, marginTop: 4 }}>ТО и ремонт</Text>
            <View>
              {MAINTENANCE_SERVICES.map((g) => (
                <CatalogGroup key={`m-${g.group}`} group={g} selected={form.servicesOffered} onToggle={toggleService} />
              ))}
            </View>
          </Section>

          <Section title="Документы сервиса">
            <Check
              on={form.workOrderEnabled}
              onPress={() => set({ workOrderEnabled: !form.workOrderEnabled })}
              label="Заказ-наряд"
              hint="Поля заказ-наряда в визите (мастер-приёмщик, причина обращения, работы и запчасти с ценами, гарантия) и печать ЗН в PDF"
            />
            {form.workOrderEnabled ? (
              <>
                <Field label="ИНН / ОГРНИП">
                  <Input value={form.inn} maxLength={30} keyboardType="number-pad" onChangeText={(t) => set({ inn: t })} />
                </Field>
                <Field label="Юридическое название" hint="ИП / ООО — выводится в шапке заказ-наряда">
                  <Input value={form.legalName} maxLength={255} onChangeText={(t) => set({ legalName: t })} />
                </Field>
                <Field label="Мастер-приёмщик (по умолчанию)">
                  <Input value={form.masterName} maxLength={255} onChangeText={(t) => set({ masterName: t })} />
                </Field>
                <Field label="Гарантийные обязательства">
                  <Input
                    multiline
                    value={form.warrantyText}
                    maxLength={5000}
                    onChangeText={(t) => set({ warrantyText: t })}
                    style={{ minHeight: 110, textAlignVertical: 'top' }}
                  />
                </Field>
              </>
            ) : null}
          </Section>

          <Button title="Выйти из аккаунта" variant="ghost" onPress={logout} />
        </ScrollView>

        <View
          style={{
            paddingHorizontal: 16,
            paddingTop: 12,
            paddingBottom: insets.bottom + 12,
            gap: 8,
            borderTopWidth: 1,
            borderTopColor: colors.borderSubtle,
            backgroundColor: colors.surface,
          }}
        >
          <ErrorText>{error}</ErrorText>
          <Button
            title={firstSetup ? 'Сохранить и перейти в кабинет' : 'Сохранить'}
            busy={busy === 'save'}
            disabled={Boolean(busy)}
            onPress={save}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  )
}
