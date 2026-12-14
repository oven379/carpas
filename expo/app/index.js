import { Redirect } from 'expo-router'
import { ActivityIndicator, View } from 'react-native'
import { useSession } from '../src/session'
import { colors } from '../src/theme'

/** Старт: владелец — в гараж, сервис — в CRM, без сессии — на вход. */
export default function Index() {
  const { ready, session } = useSession()

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }

  if (session?.ownerToken) return <Redirect href="/garage" />
  if (session?.detailingToken) return <Redirect href="/crm" />
  return <Redirect href="/login" />
}
