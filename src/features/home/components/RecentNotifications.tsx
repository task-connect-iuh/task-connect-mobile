import { useCallback, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import { Feather } from '@expo/vector-icons'
import { getNotifications, getUnreadCount, markAsRead } from '../../../api/notifications'
import type { NotificationItemResponse } from '../../../api/notifications'
import { SectionHeader } from '../../../components/SectionHeader'
import { confirmAlert } from '../../../stores/confirmStore'
import { keepMoneyTogether } from '../../../utils/textWrap'
import { useAuthStore } from '../../../stores/authStore'
import { useNotificationStore } from '../../../stores/notificationStore'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { formatNotificationTime, resolveNotificationTarget, TYPE_ICON } from '../../notifications/notificationTarget'
import { InlineEmpty } from './HomeSections'

const PREVIEW_SIZE = 3
const ROLE_LABEL = { poster: 'Người đăng việc', tasker: 'Tasker' } as const

/**
 * Khoi "Thong bao gan day" cua man Tong quan - doi ung OverviewNotificationsCard (web): 3 thong bao moi nhat,
 * bam 1 dong = danh dau doc + mo dung man dich (cung logic NotificationsScreen, ke ca tu doi vai tro khi thong bao
 * thuoc vai tro con lai), "Xem tat ca" mo man Thong bao. Tai lai moi lan quay ve tab va khi refreshKey doi.
 */
export function RecentNotifications({ refreshKey = 0 }: { refreshKey?: number }) {
  const navigation = useNavigation<any>()
  const session = useAuthStore((s) => s.session)
  const activeRole = useAuthStore((s) => s.activeRole)
  const setActiveRole = useAuthStore((s) => s.setActiveRole)
  const [items, setItems] = useState<NotificationItemResponse[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [openingId, setOpeningId] = useState<string | null>(null)

  useFocusEffect(useCallback(() => {
    getNotifications(false, 0, PREVIEW_SIZE)
      .then((page) => { setItems(page.content); setFailed(false) })
      .catch(() => setFailed(true))
    // refreshKey doi khi man cha keo-de-lam-moi -> tai lai ca khoi nay.
  }, [refreshKey]))

  /** Danh dau doc (neu chua) roi dieu huong toi dich cua thong bao - doi vai tro truoc neu dich thuoc stack vai tro kia. */
  const open = async (item: NotificationItemResponse) => {
    if (openingId) return
    setOpeningId(item.id)
    try {
      if (!item.read) {
        try {
          await markAsRead(item.id)
          setItems((prev) => prev && prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)))
          useNotificationStore.getState().setUnreadCount(await getUnreadCount())
        } catch { /* khong chan dieu huong */ }
      }
      const target = await resolveNotificationTarget(item)
      if (!target) return
      if (target.role && target.role !== activeRole) {
        if (!session?.account.roles.includes(target.role)) {
          confirmAlert('Không mở được thông báo', `Thông báo này dành cho vai trò ${ROLE_LABEL[target.role]}, tài khoản của bạn chưa có vai trò này.`)
          return
        }
        useNotificationStore.getState().setPendingTarget(target)
        setActiveRole(target.role)
        return
      }
      if (target.screen === 'TaskerMyJobs') navigation.navigate('TaskerTabs', { screen: 'TaskerMyJobs' })
      else navigation.navigate(target.screen, target.params)
    } finally {
      setOpeningId(null)
    }
  }

  return (
    <>
      <SectionHeader title="Thông báo gần đây" singleLine actionLabel="Xem tất cả" onActionPress={() => navigation.navigate('Notifications')} />
      {items == null && !failed ? <ActivityIndicator color={colors.brand} /> : null}
      {failed ? <InlineEmpty icon="wifi-off" title="Không tải được thông báo" message="Kéo xuống để thử lại." /> : null}
      {items && items.length === 0 ? <InlineEmpty icon="bell" title="Chưa có thông báo nào" message="Thông báo về việc và tin nhắn sẽ hiện ở đây." /> : null}
      {items && items.length > 0 ? (
        <View style={styles.group}>
          {items.map((item, i) => (
            <Pressable
              key={item.id}
              onPress={() => void open(item)}
              disabled={!!openingId}
              style={({ pressed }) => [styles.row, i < items.length - 1 && styles.divider, !item.read && styles.rowUnread, pressed && styles.rowPressed]}
            >
              <View style={[styles.icon, item.moneyRelated && styles.iconMoney]}>
                <Feather name={TYPE_ICON[item.type] ?? 'bell'} size={18} color={item.moneyRelated ? colors.moneyStrong : colors.brandStrong} />
              </View>
              <View style={styles.body}>
                <Text style={[styles.title, !item.read && styles.titleUnread]} numberOfLines={1}>{item.title}</Text>
                <Text style={styles.text} numberOfLines={2} textBreakStrategy="balanced">{keepMoneyTogether(item.body)}</Text>
                <Text style={styles.time}>{formatNotificationTime(item.createdAt)}</Text>
              </View>
              {openingId === item.id ? <ActivityIndicator size="small" color={colors.brand} /> : !item.read ? <View style={styles.dot} /> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  group: { borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp3, padding: spacing.sp4 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  rowUnread: { backgroundColor: colors.brandTint },
  rowPressed: { backgroundColor: colors.bgSunken },
  icon: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: colors.bgSunken, alignItems: 'center', justifyContent: 'center' },
  iconMoney: { backgroundColor: colors.moneyTint },
  body: { flex: 1, gap: 2 },
  title: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  titleUnread: { fontFamily: typography.fontBold, color: colors.textTitle },
  text: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  time: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textFaint },
  dot: { width: 10, height: 10, marginTop: spacing.sp2, borderRadius: 5, backgroundColor: colors.brand },
})
