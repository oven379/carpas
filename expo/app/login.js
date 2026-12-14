import { Image } from 'expo-image'
import { Redirect, useRouter } from 'expo-router'
import { useRef, useState } from 'react'
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { apiErrorMessage, ownerAuthApi } from '../src/api'
import { ErrorText } from '../src/components/sheet'
import { Consent, PasswordInput } from '../src/components/auth-fields'
import { Button, Card, Field, Input } from '../src/components/ui'
import { useSession } from '../src/session'
import { formatPhoneRuInput, OWNER_PASSWORD_MIN_LEN } from '../src/shared'
import { colors, radius } from '../src/theme'

const wordmark = require('../assets/brand-wordmark.svg')

const LOGIN_ERRORS = {
  bad_password: 'Неверный пароль для этой почты.',
  not_found: 'Аккаунта с такой почтой нет. Переключитесь на регистрацию.',
  bad_credentials: 'Укажите почту и пароль.',
}

/** Вход и регистрация владельца (`/auth/owner` сайта). Вход для сервисов остаётся на сайте. */
export default function LoginScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { session, saveSession } = useSession()
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [forgotOpen, setForgotOpen] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const passwordRef = useRef(null)
  const leavingRef = useRef(false)
  const registering = mode === 'register'

  const finish = (res, isNew) => {
    if (!res?.token || !res?.owner?.email) {
      setError('Не удалось сохранить сессию. Попробуйте ещё раз.')
      return
    }
    leavingRef.current = true
    saveSession({ owner: res.owner, ownerToken: res.token })
    router.replace('/garage')
    // Как на сайте: после регистрации сразу настройки профиля.
    if (isNew) router.push('/settings')
  }

  const submit = async () => {
    setError('')
    const em = email.trim()
    const pwd = password.trim()
    if (registering && !consent) return setError('Подтвердите согласие с политикой конфиденциальности и правилами использования сервиса.')
    if (!em || !pwd) return setError('Укажите почту и пароль.')
    if (registering && pwd.length < OWNER_PASSWORD_MIN_LEN) {
      return setError(`Пароль слишком короткий: не менее ${OWNER_PASSWORD_MIN_LEN} символов.`)
    }
    if (registering && !name.trim()) return setError('Укажите имя — так мы обратимся к вам в сервисе.')
    setBusy('submit')
    try {
      if (registering) {
        finish(await ownerAuthApi.register({ email: em, password: pwd, name: name.trim(), phone: formatPhoneRuInput(phone).trim() }), true)
      } else {
        const res = await ownerAuthApi.login(em, pwd)
        if (res?.ok) finish(res, false)
        else setError(LOGIN_ERRORS[res?.reason] || 'Не удалось войти. Попробуйте ещё раз.')
      }
    } catch (e) {
      setError(
        e?.status === 0
          ? 'Нет связи с сервером. Проверьте интернет.'
          : apiErrorMessage(e, registering ? 'Не удалось зарегистрироваться. Попробуйте ещё раз.' : 'Не удалось войти. Попробуйте ещё раз.'),
      )
    } finally {
      setBusy('')
    }
  }

  const sendForgot = async () => {
    const em = forgotEmail.trim()
    if (!em) return Alert.alert('Введите почту')
    setBusy('forgot')
    try {
      const res = await ownerAuthApi.forgotPassword(em)
      Alert.alert('Проверьте почту', res?.message || 'Если почта зарегистрирована, проверьте входящие (и папку «Спам»).')
      setForgotOpen(false)
      setForgotEmail('')
    } catch (e) {
      Alert.alert('Не удалось отправить письмо', apiErrorMessage(e, 'Попробуйте ещё раз.'))
    } finally {
      setBusy('')
    }
  }

  const switchMode = () => {
    setMode(registering ? 'login' : 'register')
    setConsent(false)
    setError('')
    setForgotOpen(false)
  }

  // Уже вошли (например, открыли экран ссылкой) — сразу в гараж.
  if (session?.ownerToken && !leavingRef.current) return <Redirect href="/garage" />

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 40, paddingHorizontal: 16, paddingBottom: insets.bottom + 16, gap: 24 }}
        >
          <View style={{ alignItems: 'center', gap: 12 }} accessible accessibilityRole="header" accessibilityLabel="КарПас">
            <Image source={wordmark} style={{ height: 52, aspectRatio: 87 / 19 }} contentFit="contain" />
            <Text style={{ textAlign: 'center', fontSize: 15, lineHeight: 21, color: colors.textSecondary, maxWidth: 300 }}>
              История авто в вашем телефоне, для тех кто действительно любит свою машину
            </Text>
          </View>

          <Card style={{ padding: 16, gap: 16 }}>
            <Text accessibilityRole="header" style={{ fontSize: 22, fontWeight: '600', color: colors.text }}>
              {registering ? 'Регистрация' : 'Вход в гараж'}
            </Text>
            <Field label="Почта">
              <Input
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                textContentType={registering ? 'emailAddress' : 'username'}
                autoComplete="email"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                editable={!busy}
              />
            </Field>
            <Field label="Пароль" hint={registering ? `Не короче ${OWNER_PASSWORD_MIN_LEN} символов` : undefined}>
              <PasswordInput
                inputRef={passwordRef}
                value={password}
                onChangeText={setPassword}
                isNew={registering}
                onSubmitEditing={registering ? undefined : submit}
                editable={!busy}
              />
            </Field>

            {registering ? (
              <>
                <Field label="Имя">
                  <Input value={name} onChangeText={setName} textContentType="name" autoComplete="name" editable={!busy} />
                </Field>
                <Field label="Телефон" hint="Необязательно">
                  <Input
                    value={phone}
                    onChangeText={(t) => setPhone(t.trim() ? formatPhoneRuInput(t) : '')}
                    keyboardType="phone-pad"
                    textContentType="telephoneNumber"
                    autoComplete="tel"
                    placeholder="+7 999 999 00 00"
                    editable={!busy}
                  />
                </Field>
                <Consent checked={consent} onChange={setConsent} />
              </>
            ) : null}

            <ErrorText>{error}</ErrorText>
            <Button title={registering ? 'Зарегистрироваться' : 'В гараж'} busy={busy === 'submit'} disabled={Boolean(busy)} onPress={submit} />

            {!registering ? (
              forgotOpen ? (
                <View style={{ gap: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.borderSubtle }}>
                  <Text style={{ fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>
                    Укажите почту аккаунта. Если она есть в системе, на неё придёт письмо с новым паролем (старый перестанет действовать).
                  </Text>
                  <TextInput
                    value={forgotEmail}
                    onChangeText={setForgotEmail}
                    placeholder="Почта для восстановления"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    style={{
                      minHeight: 48,
                      paddingHorizontal: 14,
                      borderRadius: radius.button,
                      borderCurve: 'continuous',
                      backgroundColor: colors.elevated,
                      fontSize: 16,
                      color: colors.text,
                    }}
                  />
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Button title="Отмена" variant="ghost" disabled={busy === 'forgot'} onPress={() => setForgotOpen(false)} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button title="Отправить" busy={busy === 'forgot'} onPress={sendForgot} />
                    </View>
                  </View>
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={() => {
                    setForgotOpen(true)
                    setForgotEmail(email.trim())
                  }}
                  style={{ alignSelf: 'center' }}
                >
                  <Text style={{ fontSize: 15, color: colors.accent }}>Забыли пароль?</Text>
                </Pressable>
              )
            ) : null}
          </Card>

          <Pressable accessibilityRole="button" hitSlop={8} onPress={switchMode} style={{ alignSelf: 'center' }} disabled={Boolean(busy)}>
            <Text style={{ fontSize: 15, color: colors.textSecondary }}>
              {registering ? 'Уже есть аккаунт? ' : 'Нет аккаунта? '}
              <Text style={{ color: colors.accent, fontWeight: '600' }}>{registering ? 'Войти' : 'Зарегистрироваться'}</Text>
            </Text>
          </Pressable>

          <View style={{ flex: 1 }} />
          <Button
            title="Вход для партнёров"
            variant="ghost"
            onPress={() => router.push('/partner-login')}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}
