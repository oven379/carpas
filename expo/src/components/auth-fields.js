import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { Linking, Pressable, Text, View } from 'react-native'
import { siteUrl } from '../config'
import { colors } from '../theme'
import { Input, tapFeedback } from './ui'

/** Согласие при регистрации — текст как `AuthLegalConsent` сайта. */
export function Consent({ checked, onChange }) {
  const link = (path) => () => Linking.openURL(siteUrl(path))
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
      <Text style={{ flex: 1, fontSize: 13, lineHeight: 19, color: colors.textSecondary }}>
        Я принимаю условия{' '}
        <Text style={{ color: colors.accent }} onPress={link('/terms')}>
          Пользовательского соглашения
        </Text>{' '}
        и{' '}
        <Text style={{ color: colors.accent }} onPress={link('/policy')}>
          Политики конфиденциальности
        </Text>
        , даю согласие на обработку моих персональных данных (имя, телефон, email) для регистрации и работы в сервисе «Карпас»
      </Text>
    </Pressable>
  )
}

/** Пароль с кнопкой «показать». */
export function PasswordInput({ value, onChangeText, isNew, inputRef, onSubmitEditing, editable }) {
  const [visible, setVisible] = useState(false)
  return (
    <View>
      <Input
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        textContentType={isNew ? 'newPassword' : 'password'}
        autoComplete={isNew ? 'new-password' : 'current-password'}
        returnKeyType="go"
        onSubmitEditing={onSubmitEditing}
        editable={editable}
        style={{ paddingRight: 48 }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={visible ? 'Скрыть пароль' : 'Показать пароль'}
        hitSlop={8}
        onPress={() => setVisible((v) => !v)}
        style={{ position: 'absolute', right: 12, top: 0, bottom: 0, justifyContent: 'center' }}
      >
        <SymbolView name={visible ? 'eye.slash' : 'eye'} size={18} tintColor={colors.textMuted} />
      </Pressable>
    </View>
  )
}
