import { StyleSheet } from 'react-native'
import { Pressable } from './Pressable'
import { Feather } from '@expo/vector-icons'
import { useNavigation } from '@react-navigation/native'
import { useNotificationStore } from '../stores/notificationStore'
import { CountBadge } from './CountBadge'
import { colors, radius, spacing } from '../theme/tokens'

/** Chuong thong bao goc tren-phai cua header (kieu Facebook/Grab): bam mo man Thong bao (route stack "Notifications"), badge do hien so chua doc. `onDeep` = ve tren nen teal dam cua hero Tong quan. */
export function HeaderBell({ onDeep }: { onDeep?: boolean }) {
  const navigation = useNavigation<any>()
  const unread = useNotificationStore((s) => s.unreadCount)
  return (
    <Pressable
      onPress={() => navigation.navigate('Notifications')}
      accessibilityRole="button"
      accessibilityLabel="Thông báo"
      style={({ pressed }) => [styles.btn, onDeep ? styles.btnDeep : styles.btnLight, pressed && (onDeep ? styles.pressedDeep : styles.pressedLight)]}
    >
      <Feather name="bell" size={22} color={onDeep ? colors.onDeep : colors.textTitle} />
      {unread > 0 ? (
        <CountBadge count={unread} style={styles.badge} />
      ) : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  btn: { width: spacing.tapMin - 4, height: spacing.tapMin - 4, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  btnLight: { backgroundColor: colors.bgSunken, marginRight: spacing.gutterMobile },
  btnDeep: { backgroundColor: colors.brandStrong },
  pressedLight: { backgroundColor: colors.paper2 },
  pressedDeep: { backgroundColor: colors.brand },
  badge: { position: 'absolute', top: 0, right: 0 },
})
