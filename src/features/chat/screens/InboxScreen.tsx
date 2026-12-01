import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native'
import { getInbox, type ChatInboxItemResponse, type InboxTab } from '../../../api/chat'
import type { TaskApplicationStatus } from '../../../api/tasks'
import { Alert } from '../../../components/Alert'
import { Avatar } from '../../../components/Avatar'
import { Badge } from '../../../components/Badge'
import { EmptyState } from '../../../components/EmptyState'
import { FilterPills } from '../../../components/FilterPills'
import { useChatSocket } from '../../../hooks/useChatSocket'
import { useChatStore } from '../../../stores/chatStore'
import { borderWidth, colors, radius, spacing, typography } from '../../../theme/tokens'
import { formatChatTime } from '../../../utils/chatFormat'

const TABS: { key: InboxTab, label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'NEEDS_RESPONSE', label: 'Cần phản hồi' },
  { key: 'IN_PROGRESS', label: 'Đang thực hiện' },
  { key: 'CLOSED', label: 'Đã đóng' },
]

const CLOSED_REASON_LABEL: Partial<Record<TaskApplicationStatus, string>> = {
  WITHDRAWN: 'Đã rút ứng tuyển',
  DECLINED: 'Đã từ chối lời mời',
  REJECTED: 'Đã từ chối ứng viên',
  REJECTED_AUTO: 'Đã giao cho người khác',
  INVITE_EXPIRED: 'Lời mời đã hết hạn',
  CANCELLED: 'Công việc đã bị huỷ',
}

function closedReasonLabel(item: ChatInboxItemResponse) {
  if (item.taskStatus === 'REJECTED') return 'QTV đã từ chối công việc này'
  // 2026-11-08 (dong bo web): kenh dong khi ca hai ben da danh gia (task CLOSED).
  if (item.taskStatus === 'CLOSED') return 'Công việc đã hoàn tất'
  return CLOSED_REASON_LABEL[item.applicationStatus] ?? 'Đã đóng'
}

function matchesTab(item: ChatInboxItemResponse, tab: InboxTab) {
  switch (tab) {
    case 'NEEDS_RESPONSE': return item.needsResponse
    case 'IN_PROGRESS': return item.status === 'OPEN' && item.hasBooking
    case 'CLOSED': return item.status === 'CLOSED'
    default: return true
  }
}

export function InboxScreen() {
  const navigation = useNavigation<NavigationProp<Record<string, object | undefined>>>()
  const setTotalUnread = useChatStore((s) => s.setTotalUnreadCount)
  const [items, setItems] = useState<ChatInboxItemResponse[]>([])
  const [tab, setTab] = useState<InboxTab>('ALL')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const all = await getInbox('ALL')
      setItems(all)
      // Hoi thoai CLOSED chi de xem lai - khong tinh chua doc (dong bo voi BE ChatService.countUnread).
      setTotalUnread(all.reduce((s, i) => s + (i.status === 'CLOSED' ? 0 : i.unreadCount), 0))
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được hộp thư.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [setTotalUnread])

  // Tai lai moi khi tab Tin nhan duoc focus (xem ghi chu "reload khi chuyen tab").
  useFocusEffect(useCallback(() => { load() }, [load]))
  useChatSocket({ applicationId: null, onInboxPing: () => { load() }, onReconnect: () => { load() } })

  // So tin nhan chua doc cua tung tab (hien o goc tren phai pill); hoi thoai CLOSED khong tinh chua doc.
  const unreadByTab = useMemo(() => {
    const c: Record<InboxTab, number> = { ALL: 0, NEEDS_RESPONSE: 0, IN_PROGRESS: 0, CLOSED: 0 }
    for (const i of items) {
      if (i.status === 'CLOSED') continue
      for (const t of TABS) if (matchesTab(i, t.key)) c[t.key] += i.unreadCount
    }
    return c
  }, [items])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items
      .filter((i) => matchesTab(i, tab))
      .filter((i) => !q || i.taskTitle.toLowerCase().includes(q) || (i.counterpartName ?? '').toLowerCase().includes(q))
      .sort((a, b) => {
        const ca = a.status === 'CLOSED' ? 1 : 0
        const cb = b.status === 'CLOSED' ? 1 : 0
        if (ca !== cb) return ca - cb
        return new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
      })
  }, [items, tab, query])

  const open = (i: ChatInboxItemResponse) => {
    navigation.navigate('ChatDetail', {
      applicationId: i.applicationId,
      counterpartName: i.counterpartName ?? undefined,
      counterpartAvatarUrl: i.counterpartAvatarUrl,
    })
  }

  const renderItem = ({ item: i }: { item: ChatInboxItemResponse }) => {
    const closed = i.status === 'CLOSED'
    const unread = closed ? 0 : i.unreadCount
    return (
      <Pressable onPress={() => open(i)} style={({ pressed }) => [styles.row, closed && { opacity: 0.75 }, pressed && styles.pressed]}>
        <Avatar name={i.counterpartName ?? '?'} src={i.counterpartAvatarUrl ?? undefined} size={48} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.line}>
            <Text style={[styles.name, unread > 0 && styles.bold]} numberOfLines={1}>{i.counterpartName ?? 'Người dùng'}</Text>
            {i.status === 'OPEN' && i.hasBooking && <Feather name="check-circle" size={14} color={colors.brand} />}
            <Text style={styles.time}>{formatChatTime(i.lastMessageAt)}</Text>
          </View>
          <Text style={styles.task} numberOfLines={1}>{i.taskTitle}</Text>
          <View style={styles.line}>
            <Text style={[styles.preview, unread > 0 && styles.bold]} numberOfLines={1}>
              {i.lastMessagePreview ?? 'Chưa có tin nhắn'}
            </Text>
            {unread > 0 && (
              <View style={styles.unread}><Text style={styles.unreadText}>{unread > 9 ? '9+' : unread}</Text></View>
            )}
          </View>
          <View style={styles.badges}>
            {i.viewerRole === 'POSTER' && <Badge tone="brand">Bạn là người đăng</Badge>}
            {i.viewerRole === 'TASKER' && i.status === 'OPEN' && (
              <Badge tone="neutral">{i.applicationStatus === 'INQUIRING' ? 'Đang hỏi thêm' : 'Bạn ứng tuyển'}</Badge>
            )}
            {i.needsResponse && <Badge tone="warning">Cần phản hồi</Badge>}
            {closed && <Badge tone="neutral" icon="lock">{closedReasonLabel(i)}</Badge>}
          </View>
        </View>
      </Pressable>
    )
  }

  return (
    <View style={styles.root}>
      <View style={styles.top}>
        <View style={styles.search}>
          <Feather name="search" size={16} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput} value={query} onChangeText={setQuery}
            placeholder="Tìm theo tên hoặc công việc" placeholderTextColor={colors.textFaint}
          />
        </View>
      </View>
      <FilterPills
        value={tab}
        onChange={setTab}
        items={TABS.map((t) => ({ value: t.key, label: t.label, badge: unreadByTab[t.key] }))}
      />

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.brand} /></View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(i) => i.applicationId}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} />}
          ListHeaderComponent={error ? <Alert tone="danger" title="Lỗi">{error}</Alert> : null}
          ListEmptyComponent={
            <EmptyState
              icon="message-square"
              title={query ? 'Không tìm thấy cuộc trò chuyện' : 'Chưa có cuộc trò chuyện nào'}
              message={query ? 'Thử từ khoá khác.' : undefined}
            />
          }
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgApp },
  top: { paddingHorizontal: spacing.sp4, paddingTop: spacing.sp1 },
  title: { fontFamily: typography.fontBold, fontSize: typography.h2.fontSize, lineHeight: typography.h2.lineHeight, letterSpacing: typography.h2.letterSpacing, color: colors.textTitle },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sp2, paddingHorizontal: spacing.sp3,
    borderRadius: radius.pill, backgroundColor: colors.bgSunken,
  },
  searchInput: { flex: 1, minHeight: spacing.tapMin, fontFamily: typography.fontCore, fontSize: typography.body.fontSize, color: colors.textBody },
  chips: { gap: spacing.sp2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: spacing.sp4, paddingBottom: spacing.sp6, flexGrow: 1 },
  sep: { height: borderWidth.hair, backgroundColor: colors.borderSubtle, marginLeft: 48 + spacing.sp3 },
  row: {
    flexDirection: 'row', gap: spacing.sp3, paddingVertical: spacing.sp3, borderRadius: radius.md,
  },
  pressed: { backgroundColor: colors.bgSunken },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  name: { flex: 1, fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  bold: { fontFamily: typography.fontBold },
  time: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  task: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  preview: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  unread: {
    minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: radius.pill, backgroundColor: colors.brand,
    alignItems: 'center', justifyContent: 'center',
  },
  unreadText: {
    fontFamily: typography.fontBold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.fontSize + 2,
    includeFontPadding: false, textAlignVertical: 'center', color: colors.textOnBrand, transform: [{ translateY: -1 }],
  },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp1, marginTop: spacing.sp1 },
  empty: { textAlign: 'center', fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, marginTop: spacing.sp8 },
})
