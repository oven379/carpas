import { Image } from 'expo-image'
import { SymbolView } from 'expo-symbols'
import { Pressable, Text, View } from 'react-native'
import { mediaUrl } from '../api'
import { colors, radius } from '../theme'
import { tapFeedback } from './ui'

const wordmark = require('../../assets/brand-wordmark.svg')

function Badge({ count }) {
  if (!count) return null
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: -5,
        right: -5,
        minWidth: 20,
        height: 20,
        paddingHorizontal: 5,
        borderRadius: 10,
        backgroundColor: colors.statusRed,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
        {count > 99 ? '99+' : count}
      </Text>
    </View>
  )
}

function Avatar({ owner }) {
  const uri = mediaUrl(owner?.garageAvatar)
  const letter = String(owner?.name || owner?.email || '?').trim().charAt(0).toUpperCase() || '?'
  if (uri) return <Image source={{ uri }} style={{ width: 44, height: 44 }} contentFit="cover" transition={150} />
  return <Text style={{ fontSize: 18, fontWeight: '600', color: colors.accent }}>{letter}</Text>
}

/** Шапка как на сайте: вордмарк, колокольчик со счётчиком, аватар (меню профиля). */
/** `profileIcon` — значок вместо аватара (у сервиса шестерёнка настроек, как на сайте). */
export function TopBar({ owner, unread, onNotifications, onProfile, profileIcon }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: radius.lg,
        borderCurve: 'continuous',
        backgroundColor: colors.surface,
      }}
    >
      <View style={{ flex: 1 }} accessible accessibilityRole="image" accessibilityLabel="КарПас">
        <Image source={wordmark} style={{ height: 22, aspectRatio: 87 / 19 }} contentFit="contain" />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={unread ? `Уведомления: ${unread} непрочитанных` : 'Уведомления'}
        onPress={() => {
          tapFeedback()
          onNotifications?.()
        }}
        style={({ pressed }) => ({
          width: 44,
          height: 44,
          borderRadius: radius.button,
          borderCurve: 'continuous',
          backgroundColor: pressed ? colors.borderDefault : colors.elevated,
          alignItems: 'center',
          justifyContent: 'center',
        })}
      >
        <SymbolView name="bell" size={19} tintColor={colors.text} />
        <Badge count={unread} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={profileIcon ? 'Настройки' : 'Открыть меню профиля'}
        onPress={() => {
          tapFeedback()
          onProfile?.()
        }}
        style={({ pressed }) => ({
          width: 44,
          height: 44,
          borderRadius: profileIcon ? radius.button : 22,
          borderCurve: 'continuous',
          overflow: 'hidden',
          backgroundColor: profileIcon ? (pressed ? colors.borderDefault : colors.elevated) : colors.accentDim,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed && !profileIcon ? 0.8 : 1,
        })}
      >
        {profileIcon ? <SymbolView name={profileIcon} size={20} tintColor={colors.text} /> : <Avatar owner={owner} />}
      </Pressable>
    </View>
  )
}
