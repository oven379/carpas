import { Image } from 'expo-image'
import { Linking, Text, View } from 'react-native'
import { mediaUrl } from '../../api'
import { avatarPlaceholderColors, avatarPlaceholderLetter, displayRuPhone } from '../../shared'
import { colors } from '../../theme'
import { Button, Card, IconButton } from '../ui'
import { ClientNote } from './client-note'

const norm = (s) => String(s || '').trim()
// Как `.carPage__detailingOwnerProfilePhone`: акцент, смешанный с цветом текста.
const LINK = '#6c4f2f'

function Avatar({ uri, email, name }) {
  const { bg, fg } = avatarPlaceholderColors(email, name)
  return (
    <View
      style={{
        width: 56,
        height: 56,
        borderRadius: 28,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: uri ? colors.elevated : bg,
      }}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: 56, height: 56 }} contentFit="cover" />
      ) : (
        <Text style={{ fontSize: 20, fontWeight: '600', color: fg }}>{avatarPlaceholderLetter(email, name)}</Text>
      )}
    </View>
  )
}

function InfoRow({ label, value, href }) {
  return (
    <Text style={{ fontSize: 15, lineHeight: 22, color: colors.textSecondary }}>
      <Text style={{ color: colors.textMuted, fontWeight: '500' }}>{label}</Text>{' '}
      {value ? (
        href ? (
          <Text accessibilityRole="link" onPress={() => Linking.openURL(href).catch(() => {})} style={{ color: LINK, fontWeight: '600' }}>
            {value}
          </Text>
        ) : (
          <Text>{value}</Text>
        )
      ) : (
        <Text style={{ color: colors.textMuted }}>Нет данных</Text>
      )}
    </Text>
  )
}

function Profile({ avatar, email, name, children }) {
  return (
    <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
      <Avatar uri={avatar} email={email} name={name} />
      <View style={{ flex: 1, gap: 8 }}>
        <Text style={{ fontSize: 18, fontWeight: '600', lineHeight: 24, color: name ? colors.text : colors.textMuted }}>{name || 'Нет данных'}</Text>
        {children}
      </View>
    </View>
  )
}

/**
 * Блок клиента над карточкой авто сервиса — как `carPage__detailingClientCard` сайта:
 * удаление клиента справа сверху, владелец из приложения или контакт клиента, заметка и QR для клиента.
 */
export function ServiceClientCard({ car, row, token, pendingClaim, onNoteSaved, onQr, onRequests, onDelete }) {
  const email = norm(row?.client?.email ?? car.clientEmail)
  const emailRow = email ? <InfoRow label="Электронная почта:" value={email} href={`mailto:${email}`} /> : null
  const canInvite = row?.cars?.some((c) => String(c.id) === String(car.id) && c.accessible && c.hasOwner === false)

  let profile
  if (norm(car.ownerEmail)) {
    const phone = displayRuPhone(norm(car.ownerAccountPhone))
    profile = (
      <Profile avatar={car.ownerGarageAvatar ? mediaUrl(car.ownerGarageAvatar) : ''} email={norm(car.ownerEmail)} name={norm(car.ownerName) || 'Владелец'}>
        <InfoRow label="Город:" value={norm(car.ownerGarageCity)} />
        <InfoRow label="Телефон:" value={phone.display || norm(car.ownerAccountPhone)} href={phone.telHref} />
        {emailRow}
      </Profile>
    )
  } else if (pendingClaim) {
    profile = (
      <View style={{ gap: 12, alignItems: 'flex-start' }}>
        <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.accentDim }}>
          <Text style={{ fontSize: 13, fontWeight: '600', color: colors.accent }}>Заявка владельца</Text>
        </View>
        <Text style={{ fontSize: 14, lineHeight: 21, color: colors.textMuted }}>
          Владелец запросил привязку аккаунта к этой машине. Примите заявку (кнопка «Добавить авто») или отмените её в разделе «Заявки».
        </Text>
        <Button title="Перейти к заявкам" onPress={onRequests} />
      </View>
    )
  } else {
    const name = norm(car.clientName) || norm(car.clientPhone)
    const phone = displayRuPhone(norm(car.clientPhone))
    profile = (
      <Profile email={norm(car.clientEmail)} name={name}>
        <InfoRow label="Телефон:" value={phone.display || norm(car.clientPhone)} href={phone.telHref} />
        {emailRow}
      </Profile>
    )
  }

  return (
    <Card style={{ padding: 16 }}>
      {/* Корзина в правом верхнем углу, на уровне имени: без пустой строки над профилем. */}
      {row?.clientId ? (
        <View style={{ position: 'absolute', top: 16, right: 16, zIndex: 1 }}>
          <IconButton
            icon="trash"
            size={17}
            tint={colors.danger}
            background={colors.dangerSoft}
            pressedBackground={colors.dangerBorder}
            accessibilityLabel="Удалить клиента"
            onPress={onDelete}
          />
        </View>
      ) : null}
      <View style={{ paddingRight: row?.clientId ? 52 : 0 }}>{profile}</View>
      {row?.client ? <ClientNote key={row.id} row={row} token={token} onSaved={onNoteSaved} style={{ marginTop: 16 }} /> : null}
      {canInvite ? (
        <View style={{ marginTop: 16, alignItems: 'flex-start' }}>
          <Button title="QR для клиента" variant="ghost" onPress={onQr} />
        </View>
      ) : null}
    </Card>
  )
}

