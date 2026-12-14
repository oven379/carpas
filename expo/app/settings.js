import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { SymbolView } from '../src/components/symbol'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { apiErrorMessage, fetchOwnerMe, mediaUrl, ownerProfileApi } from '../src/api'
import { PickerField } from '../src/components/picker-field'
import { ErrorText } from '../src/components/sheet'
import { Button, Card, Field, IconButton, Input, tapFeedback } from '../src/components/ui'
import { photoToDataUrl } from '../src/components/visit/photo-picker'
import { dadataToken } from '../src/config'
import { useGoBack, useToLogin } from '../src/navigation'
import { useSession } from '../src/session'
import { fetchDadataCitySuggestions, formatPhoneRuInput, OWNER_PASSWORD_MIN_LEN } from '../src/shared'
import { colors } from '../src/theme'

const loadCities = (query, signal) => fetchDadataCitySuggestions(query, { signal, token: dadataToken() })
const EMPTY = { name: '', phone: '', garageCity: '', garageAvatar: '' }

function Section({ title, children }) {
  return (
    <Card style={{ padding: 16, gap: 14 }}>
      <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '600', color: colors.text }}>
        {title}
      </Text>
      {children}
    </Card>
  )
}

/** Аватар как на сайте: круг — выбрать фото, крестик в углу — убрать. Значок камеры подсказывает, что фото меняется. */
function AvatarPicker({ value, letter, busy, onPick, onRemove }) {
  const uri = value ? (value.startsWith('data:') ? value : mediaUrl(value)) : ''
  const SIZE = 112
  const badge = {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 3,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  }
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <View style={{ width: SIZE, height: SIZE }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={uri ? 'Заменить фото профиля' : 'Загрузить фото профиля'}
          disabled={busy}
          onPress={() => {
            tapFeedback()
            onPick()
          }}
          style={({ pressed }) => ({
            width: SIZE,
            height: SIZE,
            borderRadius: SIZE / 2,
            overflow: 'hidden',
            opacity: pressed ? 0.85 : 1,
            backgroundColor: colors.elevated,
            alignItems: 'center',
            justifyContent: 'center',
          })}
        >
          {busy ? (
            <ActivityIndicator color={colors.accent} />
          ) : uri ? (
            <Image source={{ uri }} style={{ width: SIZE, height: SIZE }} contentFit="cover" transition={150} />
          ) : (
            <Text style={{ fontSize: 40, fontWeight: '600', color: colors.accent }}>{letter}</Text>
          )}
        </Pressable>
        <View pointerEvents="none" style={[badge, { right: -2, bottom: -2, backgroundColor: colors.accentSolid }]}>
          <SymbolView name="camera.fill" size={14} tintColor={colors.onAccent} />
        </View>
        {uri && !busy ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Убрать фото профиля"
            hitSlop={8}
            onPress={() => {
              tapFeedback()
              onRemove()
            }}
            style={[badge, { right: -2, top: -2, backgroundColor: colors.elevated }]}
          >
            <SymbolView name="xmark" size={12} weight="bold" tintColor={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      {!uri ? <Text style={{ fontSize: 14, color: colors.textMuted }}>Загрузить фото</Text> : null}
    </View>
  )
}

/** Смена пароля: как `AuthChangePasswordSection` сайта. После смены — вход заново. */
function PasswordSection({ token, onChanged }) {
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async () => {
    setError('')
    if (!current.trim()) return setError('Введите текущий пароль.')
    if (next.length < OWNER_PASSWORD_MIN_LEN) return setError(`Новый пароль: не менее ${OWNER_PASSWORD_MIN_LEN} символов.`)
    if (next !== again) return setError('Новый пароль и повтор не совпадают.')
    setBusy(true)
    try {
      const res = await ownerProfileApi.update(token, { currentPassword: current, newPassword: next })
      if (res?.passwordChanged) {
        Alert.alert('Пароль обновлён', 'Войдите снова, указав почту и новый пароль.', [{ text: 'OK', onPress: onChanged }])
      } else {
        setError('Пароль не изменился. Попробуйте ещё раз.')
      }
    } catch (e) {
      setError(apiErrorMessage(e, 'Не удалось сменить пароль.'))
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          tapFeedback()
          setOpen(true)
        }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}
      >
        <Text style={{ flex: 1, fontSize: 16, color: colors.text }}>Сменить пароль</Text>
        <SymbolView name="chevron.down" size={13} tintColor={colors.textMuted} />
      </Pressable>
    )
  }
  const pw = { secureTextEntry: true, autoCapitalize: 'none', autoCorrect: false, editable: !busy }
  return (
    <View style={{ gap: 12 }}>
      <Field label="Текущий пароль">
        <Input value={current} onChangeText={setCurrent} textContentType="password" autoComplete="current-password" {...pw} />
      </Field>
      <Field label="Новый пароль" hint={`Не короче ${OWNER_PASSWORD_MIN_LEN} символов`}>
        <Input value={next} onChangeText={setNext} textContentType="newPassword" autoComplete="new-password" {...pw} />
      </Field>
      <Field label="Повторите новый пароль">
        <Input value={again} onChangeText={setAgain} textContentType="newPassword" autoComplete="new-password" {...pw} />
      </Field>
      <ErrorText>{error}</ErrorText>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button
            title="Отмена"
            variant="ghost"
            disabled={busy}
            onPress={() => {
              setOpen(false)
              setCurrent('')
              setNext('')
              setAgain('')
              setError('')
            }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Сменить" busy={busy} onPress={save} />
        </View>
      </View>
    </View>
  )
}

/** Личный кабинет владельца (`/garage/settings` сайта). */
export default function SettingsScreen() {
  const insets = useSafeAreaInsets()
  const goBack = useGoBack('/garage')
  const { sessionRef, saveSession } = useSession()
  const token = sessionRef.current?.ownerToken || ''

  const [status, setStatus] = useState('loading')
  const [owner, setOwner] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [initial, setInitial] = useState(EMPTY)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const toLogin = useToLogin()

  const load = useCallback(async () => {
    setStatus('loading')
    try {
      const me = await fetchOwnerMe(token)
      const next = {
        name: me?.name || '',
        phone: formatPhoneRuInput(me?.phone || ''),
        garageCity: me?.garageCity || '',
        garageAvatar: me?.garageAvatar || '',
      }
      setOwner(me)
      setForm(next)
      setInitial(next)
      setStatus('ready')
    } catch (e) {
      if (e?.status === 401) return toLogin()
      setError(apiErrorMessage(e, 'Не удалось загрузить профиль.'))
      setStatus('error')
    }
  }, [token, toLogin])

  useEffect(() => {
    load()
  }, [load])

  const dirty = JSON.stringify(form) !== JSON.stringify(initial)
  const email = String(owner?.email || '').trim()
  const letter = String(form.name || email || '?').trim().charAt(0).toUpperCase() || '?'

  const close = () => {
    if (!dirty || busy) {
      if (!busy) goBack()
      return
    }
    Alert.alert('Закрыть без сохранения?', 'Изменения профиля не сохранятся.', [
      { text: 'Продолжить', style: 'cancel' },
      { text: 'Закрыть', style: 'destructive', onPress: goBack },
    ])
  }

  const pickAvatar = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsEditing: true, aspect: [1, 1] })
    if (res.canceled || !res.assets?.[0]) return
    setBusy('avatar')
    try {
      // Как на сайте: аватар гаража — до 512×512.
      set({ garageAvatar: await photoToDataUrl(res.assets[0], { maxW: 512, maxH: 512, quality: 0.86 }) })
    } catch {
      setError('Не удалось прочитать фото.')
    } finally {
      setBusy('')
    }
  }

  const save = async () => {
    setError('')
    const patch = { name: form.name.trim(), phone: formatPhoneRuInput(form.phone).trim(), garageCity: form.garageCity.trim() }
    if (form.garageAvatar !== initial.garageAvatar) patch.garageAvatar = form.garageAvatar
    setBusy('save')
    try {
      const res = await ownerProfileApi.update(token, patch)
      if (res?.owner && sessionRef.current) saveSession({ ...sessionRef.current, owner: { ...sessionRef.current.owner, ...res.owner } })
      goBack()
    } catch (e) {
      setBusy('')
      if (e?.status === 401) return toLogin()
      setError(apiErrorMessage(e, 'Не удалось сохранить профиль.'))
    }
  }

  const logout = () =>
    Alert.alert('Выйти из аккаунта?', undefined, [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Выйти', style: 'destructive', onPress: toLogin },
    ])

  const deleteNow = async () => {
    setBusy('delete')
    try {
      await ownerProfileApi.remove(token)
      toLogin()
    } catch (e) {
      setBusy('')
      if (e?.status === 401) return toLogin()
      setError(apiErrorMessage(e, 'Не удалось удалить аккаунт.'))
    }
  }

  // Как на сайте: подтверждение и ввод слова УДАЛИТЬ.
  const deleteAccount = () =>
    Alert.alert(
      'Удалить аккаунт КарПас?',
      'Будут удалены ваш профиль, личный гараж и данные входа. Это действие нельзя отменить.',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: () => {
            if (process.env.EXPO_OS !== 'ios') return deleteNow()
            Alert.prompt('Подтвердите удаление', 'Введите слово УДАЛИТЬ', [
              { text: 'Отмена', style: 'cancel' },
              {
                text: 'Удалить аккаунт',
                style: 'destructive',
                onPress: (typed) => {
                  if (String(typed || '').trim().toUpperCase() === 'УДАЛИТЬ') deleteNow()
                  else Alert.alert('Аккаунт не удалён', 'Слово введено неверно.')
                },
              },
            ])
          },
        },
      ],
    )

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {status === 'loading' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : status === 'error' ? (
        <View style={{ padding: 16, paddingTop: insets.top + 16, gap: 12 }}>
          <IconButton icon="chevron.left" background={colors.surface} accessibilityLabel="Назад" onPress={goBack} />
          <Card style={{ padding: 20, gap: 12, alignItems: 'flex-start' }}>
            <Text selectable style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>{error}</Text>
            <Button title="Повторить" variant="ghost" onPress={load} />
          </Card>
        </View>
      ) : (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 12, paddingBottom: 24, gap: 16 }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconButton icon="chevron.left" background={colors.surface} accessibilityLabel="Назад" onPress={close} />
              <Text accessibilityRole="header" style={{ flex: 1, fontSize: 30, lineHeight: 36, color: colors.text }}>
                Личный кабинет
              </Text>
            </View>

            <Section title="Профиль">
              <AvatarPicker
                value={form.garageAvatar}
                letter={letter}
                busy={busy === 'avatar'}
                onPick={pickAvatar}
                onRemove={() => set({ garageAvatar: '' })}
              />
              <Field label="Имя">
                <Input value={form.name} onChangeText={(t) => set({ name: t })} textContentType="name" autoComplete="name" />
              </Field>
              <Field label="Электронная почта">
                <Input value={email} editable={false} style={{ color: colors.textMuted }} />
              </Field>
              <Field label="Телефон">
                <Input
                  value={form.phone}
                  onChangeText={(t) => set({ phone: t.trim() ? formatPhoneRuInput(t) : '' })}
                  keyboardType="phone-pad"
                  textContentType="telephoneNumber"
                  autoComplete="tel"
                  placeholder="+7 999 999 00 00"
                />
              </Field>
              <Field label="Город">
                {dadataToken() ? (
                  <PickerField
                    label="Город"
                    value={form.garageCity}
                    loadOptions={loadCities}
                    onChange={(v) => set({ garageCity: v })}
                    placeholder="Выберите город"
                    searchPlaceholder="Начните вводить город"
                    emptyText="Введите хотя бы две буквы"
                  />
                ) : (
                  <Input value={form.garageCity} onChangeText={(t) => set({ garageCity: t })} placeholder="Например, Москва" />
                )}
              </Field>
            </Section>

            <Section title="Безопасность">
              <PasswordSection token={token} onChanged={toLogin} />
            </Section>

            <Section title="Аккаунт">
              <Button title="Выйти" variant="outline" icon="rectangle.portrait.and.arrow.right" disabled={Boolean(busy)} onPress={logout} />
              <Button title="Удалить аккаунт" variant="danger" busy={busy === 'delete'} disabled={Boolean(busy)} onPress={deleteAccount} />
              <Text style={{ fontSize: 13, lineHeight: 18, color: colors.textMuted }}>
                Удаление аккаунта приведёт к потере профиля и личного гаража.
              </Text>
            </Section>
          </ScrollView>

          {dirty ? (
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
              <Button title={busy === 'save' ? 'Сохранение…' : 'Сохранить профиль'} busy={busy === 'save'} onPress={save} />
            </View>
          ) : error ? (
            <View style={{ paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 12) }}>
              <ErrorText>{error}</ErrorText>
            </View>
          ) : null}
        </KeyboardAvoidingView>
      )}
    </View>
  )
}
