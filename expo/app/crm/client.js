import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { useCallback, useState } from 'react'
import { ClientNote, Section } from '../../src/components/crm/client-note'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { apiErrorMessage, detailingApi } from '../../src/api'
import { clientName, crmActionTarget, crmRowAction, vehicleName } from '../../src/crm'
import { ErrorText } from '../../src/components/sheet'
import { Button, Card, Field, IconButton, Input, tapFeedback } from '../../src/components/ui'
import { useGoBack, useRoleHome, useToLogin } from '../../src/navigation'
import { useSession } from '../../src/session'
import { displayRuPhone, fmtDate, fmtKm } from '../../src/shared'
import { colors } from '../../src/theme'

function LinkRow({ icon, label, onPress }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => {
        tapFeedback()
        onPress()
      }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, opacity: pressed ? 0.6 : 1 })}
    >
      <SymbolView name={icon} size={17} tintColor={colors.accent} />
      <Text style={{ flex: 1, fontSize: 16, color: colors.accent }}>{label}</Text>
    </Pressable>
  )
}

/** Профиль клиента CRM: контакты, авто, заметка, последний визит. */
export default function CrmClientScreen() {
  const { id } = useLocalSearchParams()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const goBack = useGoBack('/crm')
  const toLogin = useToLogin()
  const roleHome = useRoleHome()
  const { sessionRef } = useSession()
  const token = sessionRef.current?.detailingToken || ''
  const [state, setState] = useState({ status: 'loading', row: null, error: '' })
  const [deleting, setDeleting] = useState(false)

  const openWeb = (path) => router.push({ pathname: '/web', params: { path } })

  const load = useCallback(async () => {
    if (!token) return roleHome()
    try {
      const res = await detailingApi.crmClients(token)
      const items = Array.isArray(res?.items) ? res.items : []
      const key = String(id || '')
      const row =
        items.find((r) => String(r.id) === key) ||
        items.find((r) => r.cars?.some((c) => String(c.id) === key)) ||
        items.find((r) => String(r.car?.id) === key) ||
        null
      setState({ status: row ? 'ready' : 'missing', row, error: '' })
    } catch (e) {
      if (e?.status === 401) return toLogin()
      setState((p) => (p.status === 'ready' ? p : { ...p, status: 'error', error: apiErrorMessage(e, 'Не удалось загрузить клиента.') }))
    }
  }, [token, id, toLogin, roleHome])

  useFocusEffect(
    useCallback(() => {
      load()
    }, [load]),
  )

  const row = state.row
  const remove = () =>
    Alert.alert(
      `Удалить клиента «${clientName(row)}»?`,
      'Контакты, заметка и скидка удалятся безвозвратно. Визиты останутся в истории авто.',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true)
            try {
              await detailingApi.deleteClient(token, row.clientId)
              goBack()
            } catch (e) {
              setDeleting(false)
              Alert.alert('Не удалось удалить клиента', apiErrorMessage(e, 'Попробуйте ещё раз.'))
            }
          },
        },
      ],
    )

  const phone = displayRuPhone(row?.client?.phone)
  const action = row ? crmRowAction(row) : null

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 12, paddingBottom: insets.bottom + 32, gap: 16 }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconButton icon="chevron.left" background={colors.surface} accessibilityLabel="Назад" onPress={goBack} />
            {row ? (
              <Text accessibilityRole="header" selectable style={{ flex: 1, fontSize: 30, lineHeight: 36, color: colors.text }}>
                {clientName(row)}
              </Text>
            ) : null}
          </View>

          {state.status === 'loading' ? <ActivityIndicator color={colors.accent} style={{ marginTop: 32 }} /> : null}
          {state.status === 'error' || state.status === 'missing' ? (
            <Card style={{ padding: 20, gap: 12, alignItems: 'flex-start' }}>
              <Text selectable style={{ fontSize: 16, color: colors.text }}>
                {state.status === 'missing' ? 'Клиент не найден — возможно, его уже удалили.' : state.error}
              </Text>
              <Button title={state.status === 'missing' ? 'К списку' : 'Повторить'} variant="ghost" onPress={state.status === 'missing' ? goBack : load} />
            </Card>
          ) : null}

          {row ? (
            <>
              <View style={{ gap: 4 }}>
                {row.stats?.visitsCount ? (
                  <Text style={{ fontSize: 15, color: colors.textSecondary }}>Визитов: {row.stats.visitsCount}</Text>
                ) : null}
              </View>

              <Section title="Контакты">
                {phone.telHref ? (
                  <LinkRow icon="phone.fill" label={phone.display} onPress={() => Linking.openURL(phone.telHref)} />
                ) : (
                  <Text style={{ fontSize: 15, color: colors.textMuted }}>Телефон не указан</Text>
                )}
                {row.client?.email ? (
                  <LinkRow icon="envelope.fill" label={row.client.email} onPress={() => Linking.openURL(`mailto:${row.client.email}`)} />
                ) : null}
              </Section>

              {row.cars?.length || row.formerCars?.length ? (
                <Section title="Автомобили">
                  {(row.cars || []).map((car) =>
                    car.accessible ? (
                      <LinkRow
                        key={car.linkId || car.id}
                        icon="car.fill"
                        label={vehicleName(car)}
                        onPress={() => router.push({ pathname: '/car/[id]', params: { id: String(car.id) } })}
                      />
                    ) : (
                      <View key={car.linkId || car.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
                        <SymbolView name="car" size={17} tintColor={colors.textMuted} />
                        <Text style={{ flex: 1, fontSize: 16, color: colors.text }}>{vehicleName(car)}</Text>
                        <Text style={{ fontSize: 13, color: colors.textMuted }}>нет доступа</Text>
                      </View>
                    ),
                  )}
                  {row.formerCars?.length ? (
                    <Text style={{ fontSize: 14, color: colors.textMuted }}>Раньше: {row.formerCars.map(vehicleName).join(', ')}</Text>
                  ) : null}
                </Section>
              ) : null}

              {row.clientId || row.car?.id ? (
                <Card style={{ padding: 12 }}>
                  <ClientNote
                    key={row.id}
                    row={row}
                    token={token}
                    onSaved={(patch) => setState((p) => ({ ...p, row: { ...p.row, client: { ...p.row.client, ...patch } } }))}
                  />
                </Card>
              ) : null}

              <Section title="Последний визит">
                {row.lastVisit ? (
                  <View style={{ gap: 4 }}>
                    <Text style={{ fontSize: 16, color: colors.text }}>
                      {row.lastVisit.title || 'Визит'} · {fmtDate(row.lastVisit.at)}
                    </Text>
                    {row.lastVisit.mileageKm ? <Text style={{ fontSize: 14, color: colors.textMuted }}>{fmtKm(row.lastVisit.mileageKm)}</Text> : null}
                    {row.lastVisit.nextContactAt ? (
                      <Text style={{ fontSize: 14, color: colors.textMuted }}>Следующий контакт: {fmtDate(row.lastVisit.nextContactAt)}</Text>
                    ) : null}
                    {row.lastVisit.internalNote ? <Text style={{ fontSize: 14, color: colors.textSecondary }}>{row.lastVisit.internalNote}</Text> : null}
                  </View>
                ) : (
                  <Text style={{ fontSize: 15, color: colors.textMuted }}>Истории визитов пока нет.</Text>
                )}
              </Section>

              {action ? <Button title={action.label} onPress={() => router.push(crmActionTarget(action))} /> : null}
              {row.carAccessible ? (
                <Button
                  title="История авто"
                  variant="ghost"
                  onPress={() => openWeb(`/car/${encodeURIComponent(row.car.id)}/history?from=%2Fdetailing%2Fclients`)}
                />
              ) : null}
              {row.clientId ? <Button title="Удалить клиента" variant="danger" busy={deleting} disabled={deleting} onPress={remove} /> : null}
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}
