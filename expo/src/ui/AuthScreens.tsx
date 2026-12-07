import { useState } from 'react'
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native'
import { Check, CheckCircle2, Mail } from 'lucide-react-native'
import { useCarpas } from '../data/CarpasProvider'
import type { AccountRole } from '../domain/types'
import { colors } from '../design/tokens'
import { BackLink, Button, Card, Field, Input, textStyles } from './primitives'

export function AuthFormScreen({ mode, role, onBack }: { mode: 'register' | 'recovery'; role: AccountRole; onBack(): void }) {
  const { registerAccount, requestPasswordReset } = useCarpas()
  const [name, setName] = useState('')
  const [contactName, setContactName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [phone, setPhone] = useState('')
  const [city, setCity] = useState('')
  const [address, setAddress] = useState('')
  const [businessType, setBusinessType] = useState('detailing')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const partner = role === 'partner'
  const submit = async () => {
    setError('')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Проверьте адрес электронной почты.'); return }
    if (mode === 'register') {
      if (!name.trim()) { setError(partner ? 'Укажите название компании.' : 'Укажите ваше имя.'); return }
      if (!partner && password.length < 8) { setError('Пароль должен содержать не меньше 8 символов.'); return }
      if (partner && (!contactName.trim() || !phone.trim() || !city.trim() || !address.trim())) { setError('Заполните контактное лицо, телефон, город и адрес.'); return }
      if (!consent) { setError('Подтвердите согласие с правилами сервиса и политикой конфиденциальности.'); return }
    }
    Keyboard.dismiss(); setBusy(true)
    try {
      const result = mode === 'recovery'
        ? await requestPasswordReset(email.trim(), role)
        : await registerAccount({ role, email: email.trim(), password: partner ? undefined : password, name: name.trim(), phone: phone.trim(), contactName: contactName.trim(), city: city.trim(), address: address.trim(), businessType })
      setSuccess(result.message)
      setPassword('')
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Не удалось отправить. Проверьте соединение и повторите попытку.') }
    finally { setBusy(false) }
  }
  if (success) return <View style={styles.screen}><BackLink onPress={onBack} /><Card style={styles.successCard}><CheckCircle2 size={42} strokeWidth={1.4} color={colors.success} /><Text style={textStyles.heading}>{mode === 'recovery' ? 'Проверьте почту' : partner ? 'Заявка отправлена' : 'Аккаунт создан'}</Text><Text style={styles.message}>{success}</Text><Button title="Вернуться ко входу" onPress={onBack} /></Card></View>
  return <View style={styles.screen} testID={`auth.${mode}`}>
    <BackLink title="Ко входу" onPress={onBack} />
    <Text accessibilityRole="header" style={textStyles.title}>{mode === 'recovery' ? 'Восстановление пароля' : partner ? 'Стать партнёром' : 'Создать свой гараж'}</Text>
    <Text style={textStyles.muted}>{mode === 'recovery' ? 'Укажите почту аккаунта. Если она зарегистрирована, на неё придёт письмо с новым паролем.' : partner ? 'Расскажите о вашем сервисе. После проверки заявки мы пришлём данные для входа.' : 'Сохраняйте историю автомобиля и заботьтесь о нём вместе с Carpas.'}</Text>
    <Card>
      <Field label="Почта"><Input accessibilityLabel="Почта" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" placeholder="name@example.ru" editable={!busy} /></Field>
      {mode === 'register' ? <>
        <Field label={partner ? 'Название компании' : 'Ваше имя'}><Input accessibilityLabel={partner ? 'Название компании' : 'Ваше имя'} value={name} onChangeText={setName} placeholder={partner ? 'Название сервиса' : 'Как к вам обращаться'} maxLength={255} editable={!busy} /></Field>
        {!partner ? <Field label="Пароль" hint="Не менее 8 символов"><Input accessibilityLabel="Новый пароль" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" editable={!busy} /></Field> : null}
        {partner ? <>
          <Text style={styles.label}>Тип бизнеса</Text><View style={styles.types}>{[{ value: 'detailing', label: 'Детейлинг' }, { value: 'sto', label: 'Автосервис' }, { value: 'wash', label: 'Автомойка' }, { value: 'tuning', label: 'Тюнинг' }, { value: 'prigon', label: 'Пригон' }].map(item => <Pressable key={item.value} accessibilityRole="radio" accessibilityState={{ selected: businessType === item.value }} onPress={() => setBusinessType(item.value)} style={[styles.chip, businessType === item.value && styles.chipActive]}><Text style={styles.chipText}>{item.label}</Text></Pressable>)}</View>
          <Field label="Контактное лицо"><Input value={contactName} onChangeText={setContactName} maxLength={255} editable={!busy} /></Field>
        </> : null}
        <Field label="Телефон" hint={partner ? undefined : 'Необязательно'}><Input accessibilityLabel="Телефон" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="+7" maxLength={80} editable={!busy} /></Field>
        {partner ? <><Field label="Город"><Input value={city} onChangeText={setCity} editable={!busy} /></Field><Field label="Адрес сервиса"><Input value={address} onChangeText={setAddress} editable={!busy} /></Field></> : null}
        <Pressable accessibilityRole="checkbox" accessibilityLabel="Согласие с правилами сервиса и политикой конфиденциальности" accessibilityState={{ checked: consent }} onPress={() => setConsent(value => !value)} style={styles.consent}><View style={[styles.checkbox, consent && styles.checkboxActive]}>{consent ? <Check size={15} color={colors.onPrimary} /> : null}</View><Text style={styles.consentText}>Я принимаю правила сервиса и политику конфиденциальности</Text></Pressable>
      </> : <View style={styles.notice}><Mail size={18} color={colors.accent} /><Text style={styles.noticeText}>Отправка нового пароля завершит текущие сеансы входа. Для этого действия нужен интернет.</Text></View>}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Button testID={`auth.${mode}.submit`} title={busy ? 'Отправляем…' : mode === 'recovery' ? 'Отправить новый пароль' : partner ? 'Подать заявку' : 'Создать аккаунт'} disabled={busy} onPress={submit} />
    </Card>
  </View>
}

const styles = StyleSheet.create({
  screen: { gap: 16, paddingTop: 16, paddingBottom: 28 }, successCard: { gap: 18, alignItems: 'stretch' }, message: { ...textStyles.body }, label: { fontSize: 13, color: colors.secondary },
  types: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { padding: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border }, chipActive: { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft }, chipText: { fontSize: 12, color: colors.secondary },
  consent: { flexDirection: 'row', gap: 10, paddingVertical: 8, minHeight: 44 }, checkbox: { width: 23, height: 23, borderRadius: 6, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }, checkboxActive: { backgroundColor: colors.primary, borderColor: colors.primary }, consentText: { flex: 1, color: colors.secondary, fontSize: 12, lineHeight: 19 },
  notice: { flexDirection: 'row', gap: 10, padding: 13, borderRadius: 12, backgroundColor: colors.elevated }, noticeText: { flex: 1, fontSize: 12, lineHeight: 19, color: colors.secondary }, error: { fontSize: 13, color: colors.danger, lineHeight: 20 },
})
