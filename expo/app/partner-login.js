import { Redirect, useRouter } from 'expo-router'
import { useRef, useState } from 'react'
import { KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { apiErrorMessage, detailingApi } from '../src/api'
import { Consent, PasswordInput } from '../src/components/auth-fields'
import { PickerField } from '../src/components/picker-field'
import { ErrorText } from '../src/components/sheet'
import { Button, Card, Field, Input, tapFeedback } from '../src/components/ui'
import { dadataToken } from '../src/config'
import { useGoBack } from '../src/navigation'
import { useSession } from '../src/session'
import { BUSINESS_TYPES, DEFAULT_BUSINESS_TYPE, fetchDadataCitySuggestions, formatPhoneRuInput } from '../src/shared'
import { colors, radius } from '../src/theme'

const loadCities = (query, signal) => fetchDadataCitySuggestions(query, { signal, token: dadataToken() })

// Тексты — как `PartnerAuthDialog` и `authPartnerMessages` сайта.
const MODES = {
  login: { title: 'Вход для партнёров', lead: 'Войдите в кабинет детейлинга или автосервиса.', submit: 'Войти' },
  register: {
    title: 'Стать партнёром',
    lead: 'Оставьте заявку. После подтверждения мы пришлём данные для входа на вашу почту.',
    submit: 'Подать заявку',
  },
  recovery: {
    title: 'Восстановление пароля',
    lead: 'Укажите почту аккаунта. Если она зарегистрирована, на неё придёт письмо с новым паролем.',
    submit: 'Отправить письмо',
  },
}
const LOGIN_ERRORS = {
  bad_password: 'Неверный пароль',
  not_found: 'Нет учётной записи с такой почтой',
  pending_verification: 'Аккаунт ещё на проверке. Мы свяжемся с вами для верификации; после подтверждения вход станет доступен.',
  bad_credentials: 'Укажите почту и пароль',
}
const TYPE_LABELS = BUSINESS_TYPES.map((t) => t.label)

function Segmented({ value, onChange, disabled }) {
  return (
    <View
      accessibilityRole="tablist"
      style={{ flexDirection: 'row', padding: 4, borderRadius: radius.button, borderCurve: 'continuous', backgroundColor: colors.elevated }}
    >
      {[
        ['login', 'Вход'],
        ['register', 'Регистрация'],
      ].map(([key, label]) => {
        const selected = value === key
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            disabled={disabled}
            onPress={() => {
              tapFeedback()
              onChange(key)
            }}
            style={{
              flex: 1,
              minHeight: 40,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radius.button - 2,
              borderCurve: 'continuous',
              backgroundColor: selected ? colors.surface : 'transparent',
            }}
          >
            <Text style={{ fontSize: 15, fontWeight: selected ? '700' : '500', color: selected ? colors.text : colors.textSecondary }}>{label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** Вход, заявка и восстановление пароля для сервиса — нативная версия `PartnerAuthDialog`. */
export default function PartnerLoginScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const goBack = useGoBack('/login')
  const { session, saveSession } = useSession()
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [form, setForm] = useState({ name: '', type: DEFAULT_BUSINESS_TYPE, contactName: '', phone: '', city: '', address: '' })
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const passwordRef = useRef(null)
  const leavingRef = useRef(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const { title, lead, submit } = MODES[mode]

  const switchMode = (next) => {
    setMode(next)
    setError('')
    setStatus('')
    if (next !== 'register') setConsent(false)
  }

  const enter = (res) => {
    leavingRef.current = true
    saveSession({ detailingId: String(res.detailing.id), detailingToken: res.token })
    if (router.canDismiss()) router.dismissAll()
    router.replace('/crm')
  }

  const onSubmit = async () => {
    setError('')
    setStatus('')
    const em = email.trim()
    if (!em) return setError('Укажите почту')
    if (mode === 'register') {
      if (!form.name.trim()) return setError('Укажите название')
      if (!consent) return setError('Подтвердите согласие с политикой конфиденциальности и правилами использования сервиса.')
    }
    if (mode === 'login' && !password.trim()) return setError('Укажите почту и пароль')
    setBusy(true)
    try {
      if (mode === 'login') {
        const res = await detailingApi.login(em, password.trim())
        if (res?.ok && res.token && res.detailing?.id) enter(res)
        else setError(LOGIN_ERRORS[res?.reason] || res?.message || 'Не удалось войти')
      } else if (mode === 'recovery') {
        const res = await detailingApi.forgotPassword(em)
        setStatus(res?.message || 'Если почта зарегистрирована, проверьте входящие и папку «Спам».')
      } else {
        const res = await detailingApi.register({
          name: form.name.trim(),
          businessType: form.type,
          contactName: form.contactName.trim(),
          email: em,
          phone: formatPhoneRuInput(form.phone).trim(),
          city: form.city.trim(),
          address: form.address.trim(),
          servicesOffered: [],
        })
        if (res?.pendingVerification) {
          switchMode('login')
          setStatus(res.message || 'Заявка принята. После подтверждения мы пришлём данные для входа на вашу почту.')
        } else if (res?.token && res?.detailing?.id) {
          enter(res)
        } else {
          setError('Не удалось подать заявку. Попробуйте ещё раз.')
        }
      }
    } catch (e) {
      const emailErr = e?.body?.errors?.email
      const code = Array.isArray(emailErr) ? emailErr[0] : emailErr
      setError(
        e?.status === 0
          ? 'Нет связи с сервером. Проверьте интернет.'
          : code === 'email_taken'
            ? 'Эта почта уже зарегистрирована'
            : apiErrorMessage(e, 'Не удалось завершить действие. Попробуйте ещё раз.'),
      )
    } finally {
      setBusy(false)
    }
  }

  if (session?.detailingToken && !leavingRef.current) return <Redirect href="/crm" />
  if (session?.ownerToken && !leavingRef.current) return <Redirect href="/garage" />

  const typeLabel = BUSINESS_TYPES.find((t) => t.key === form.type)?.label || ''

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: insets.top + 8, paddingBottom: 8 }}>
        <Pressable accessibilityRole="button" hitSlop={10} onPress={goBack} disabled={busy}>
          <Text style={{ fontSize: 17, color: busy ? colors.textMuted : colors.accent }}>Назад</Text>
        </Pressable>
      </View>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24, gap: 16 }}
        >
          <View style={{ gap: 6 }}>
            <Text accessibilityRole="header" style={{ fontSize: 30, color: colors.text }}>
              {title}
            </Text>
            <Text style={{ fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>{lead}</Text>
          </View>

          <Card style={{ padding: 16, gap: 16 }}>
            {mode !== 'recovery' ? <Segmented value={mode} onChange={switchMode} disabled={busy} /> : null}

            {mode === 'register' ? (
              <>
                <Field label="Название организации">
                  <Input value={form.name} onChangeText={(t) => set({ name: t })} textContentType="organizationName" editable={!busy} />
                </Field>
                <Field label="Тип бизнеса">
                  <PickerField
                    label="Тип бизнеса"
                    value={typeLabel}
                    options={TYPE_LABELS}
                    allowCustom={false}
                    onChange={(label) => set({ type: BUSINESS_TYPES.find((t) => t.label === label)?.key || DEFAULT_BUSINESS_TYPE })}
                  />
                </Field>
                <Field label="Имя контактного лица">
                  <Input value={form.contactName} onChangeText={(t) => set({ contactName: t })} textContentType="name" editable={!busy} />
                </Field>
                <Field label="Телефон">
                  <Input
                    value={form.phone}
                    onChangeText={(t) => set({ phone: t.trim() ? formatPhoneRuInput(t) : '' })}
                    keyboardType="phone-pad"
                    textContentType="telephoneNumber"
                    placeholder="+7 999 999 00 00"
                    editable={!busy}
                  />
                </Field>
              </>
            ) : null}

            <Field label="Почта">
              <Input
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                textContentType={mode === 'login' ? 'username' : 'emailAddress'}
                autoComplete="email"
                returnKeyType={mode === 'login' ? 'next' : 'done'}
                onSubmitEditing={mode === 'login' ? () => passwordRef.current?.focus() : undefined}
                editable={!busy}
              />
            </Field>

            {mode === 'login' ? (
              <>
                <Field label="Пароль">
                  <PasswordInput inputRef={passwordRef} value={password} onChangeText={setPassword} onSubmitEditing={onSubmit} editable={!busy} />
                </Field>
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => switchMode('recovery')} style={{ alignSelf: 'flex-start' }}>
                  <Text style={{ fontSize: 15, color: colors.accent }}>Забыли пароль?</Text>
                </Pressable>
              </>
            ) : null}

            {mode === 'register' ? (
              <>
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
                    <Input value={form.city} onChangeText={(t) => set({ city: t })} editable={!busy} />
                  )}
                </Field>
                <Field label="Адрес" hint="Улица и номер дома">
                  <Input value={form.address} onChangeText={(t) => set({ address: t })} textContentType="streetAddressLine1" editable={!busy} />
                </Field>
                <Consent checked={consent} onChange={setConsent} />
              </>
            ) : null}

            <ErrorText>{error}</ErrorText>
            {status ? <Text style={{ fontSize: 15, lineHeight: 21, color: colors.text }}>{status}</Text> : null}
            <Button title={submit} busy={busy} onPress={onSubmit} />

            {mode === 'recovery' ? (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => switchMode('login')} style={{ alignSelf: 'center' }}>
                <Text style={{ fontSize: 15, color: colors.accent }}>Вернуться ко входу</Text>
              </Pressable>
            ) : null}
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}
