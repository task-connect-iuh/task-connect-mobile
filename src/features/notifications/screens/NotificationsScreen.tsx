import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import { Feather } from '@expo/vector-icons'
import { ApiError } from '../../../api/client'
import { getNotifications, getUnreadCount, markAllAsRead, markAsRead } from '../../../api/notifications'
import type { NotificationItemResponse, NotificationRecipientRole } from '../../../api/notifications'
import { Alert } from '../../../components/Alert'
import { confirmAlert } from '../../../stores/confirmStore'
import { keepMoneyTogether } from '../../../utils/textWrap'
import { Chip } from '../../../components/Chip'
import { SheetSelect } from '../../../components/SheetSelect'
import { useAuthStore } from '../../../stores/authStore'
import { useNotificationStore } from '../../../stores/notificationStore'
import { borderWidth, colors, radius, spacing, typography } from '../../../theme/tokens'
import { dayGroupLabel, formatNotificationTime, resolveNotificationTarget, TYPE_ICON } from '../notificationTarget'
import type { NotificationTarget } from '../notificationTarget'

// Dropdown vai tro (yeu cau nguoi dung 2026-11-04): Tat ca / Dang viec / Nhan viec - chi hien voi tai khoan 2 vai tro.
type RoleFilter = 'all' | 'poster' | 'tasker'

// 2 chip rieng canh dropdown, bat/tat, toi da 1 chip dang chon; 'none' = khong loc them.
type QuickFilter = 'none' | 'unread' | 'money'

// 1 feed that tren BE = 1 cap (vai tro, chi chua doc). Chip "Tien" loc tren feed khong-chi-chua-doc cung vai tro.
type FeedKey = `${RoleFilter}|${'any' | 'unread'}`

const PAGE_SIZE = 20

interface Feed {
  items: NotificationItemResponse[]
  page: number
  totalElements: number
  hasMore: boolean
}

/** Feed nao cung cap du lieu cho to hop bo loc dang chon. */
function feedOf(role: RoleFilter, quick: QuickFilter): FeedKey {
  return `${role}|${quick === 'unread' ? 'unread' : 'any'}`
}

const ROLE_LABEL = { poster: 'Người đăng việc', tasker: 'Tasker' } as const

// Cung nhan + icon voi RoleSwitch o dau man hinh de nguoi dung nhan ra ngay thong bao thuoc vai tro nao.
const ROLE_TAG: Record<NotificationRecipientRole, { label: string, icon: keyof typeof Feather.glyphMap }> = {
  POSTER: { label: 'Đăng việc', icon: 'edit-3' },
  TASKER: { label: 'Nhận việc', icon: 'briefcase' },
}

const EMPTY_COPY: Record<QuickFilter, { title: string, body: string }> = {
  none: { title: 'Chưa có thông báo nào', body: 'Các mốc quan trọng của công việc bạn đang theo dõi sẽ xuất hiện ở đây.' },
  unread: { title: 'Bạn đã đọc hết thông báo', body: 'Thông báo mới sẽ hiện ở đây khi có cập nhật.' },
  money: { title: 'Chưa có thông báo về tiền', body: 'Thanh toán, chi phí phát sinh và các khoản tiền khác sẽ hiện ở đây.' },
}

/**
 * Tab "Thong bao" (UC17) - port cua NotificationsPage.tsx + useNotificationFeed.ts (web): dropdown vai
 * tro (Tat ca/Dang viec/Nhan viec) + 2 chip "Chua doc"/"Tien" bat/tat, "Danh dau da doc het", bam 1 dong -> danh dau doc + dieu
 * huong dung man theo loai (notificationTarget.ts), tu doi vai tro khi thong bao thuoc vai tro con
 * lai. Khac web co chu dich cho mobile: nhom theo ngay (Hom nay/Hom qua/Truoc do), thoi gian tuong
 * doi, keo de lam moi va cuon de tai them trang (web chi tai 1 trang 20 dong).
 */
export function NotificationsScreen() {
  const navigation = useNavigation<any>()
  const session = useAuthStore((state) => state.session)
  const activeRole = useAuthStore((state) => state.activeRole)
  const setActiveRole = useAuthStore((state) => state.setActiveRole)
  const unreadCount = useNotificationStore((state) => state.unreadCount)
  const lastPush = useNotificationStore((state) => state.lastPush)

  const hasBothRoles = !!session?.account.roles.includes('poster') && !!session?.account.roles.includes('tasker')

  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all')
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('none')
  const [feeds, setFeeds] = useState<Partial<Record<FeedKey, Feed>>>({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [openingId, setOpeningId] = useState<string | null>(null)
  const currentKey = feedOf(roleFilter, quickFilter)
  const currentKeyRef = useRef(currentKey)
  currentKeyRef.current = currentKey

  /** Tai trang `page` cua 1 feed (chua doc loc readAt, vai tro loc recipientRole o BE) - trang 0 thay ca danh sach. */
  const fetchFeed = useCallback(async (key: FeedKey, page: number) => {
    const [role, read] = key.split('|') as [RoleFilter, 'any' | 'unread']
    const apiRole: NotificationRecipientRole | undefined = role === 'poster' ? 'POSTER' : role === 'tasker' ? 'TASKER' : undefined
    const res = await getNotifications(read === 'unread', page, PAGE_SIZE, apiRole)
    // Tong cua feed "Chua doc" (moi vai tro) la so chua doc that tai cung thoi diem - dong bo luon badge/chip,
    // tranh lech khi thong bao da duoc doc o thiet bi khac (web) ma backend khong day WebSocket nao.
    if (key === 'all|unread' && page === 0) useNotificationStore.getState().setUnreadCount(res.totalElements)
    setFeeds((all) => {
      const prev = all[key]
      return {
        ...all,
        [key]: {
          items: page === 0 || !prev ? res.content : [...prev.items, ...res.content.filter((n) => !prev.items.some((p) => p.id === n.id))],
          page,
          totalElements: res.totalElements,
          hasMore: page + 1 < res.totalPages,
        },
      }
    })
  }, [])

  /** Ap 1 bien doi len moi feed da tai - feed "Chua doc" dung bien doi rieng (bo dong thay vi danh dau). */
  const updateFeeds = (
    readFn: (f: Feed) => Feed,
    unreadFn: (f: Feed) => Feed,
  ) => {
    setFeeds((all) => {
      const next: Partial<Record<FeedKey, Feed>> = {}
      for (const key of Object.keys(all) as FeedKey[]) {
        const feed = all[key]
        if (feed) next[key] = key.endsWith('|unread') ? unreadFn(feed) : readFn(feed)
      }
      return next
    })
  }

  /** Tai lai trang dau cua feed mac dinh (Tat ca) + feed cua bo loc dang chon. */
  const reload = useCallback(async () => {
    setError('')
    try {
      const jobs = [fetchFeed('all|any', 0)]
      const key = currentKeyRef.current
      if (key !== 'all|any') jobs.push(fetchFeed(key, 0))
      // Backend chi day WebSocket khi co thong bao MOI, khong day khi doc o web/thiet bi khac - so
      // trong store co the van giu so cu, nen moi lan tai lai danh sach deu lay lai so that tu server.
      if (key !== 'all|unread') jobs.push(getUnreadCount().then((count) => useNotificationStore.getState().setUnreadCount(count)))
      await Promise.all(jobs)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tải được thông báo.')
    } finally {
      setLoading(false)
    }
  }, [fetchFeed])

  // Tai lai moi lan quay lai tab (vd vua xu ly xong viec o man khac).
  useFocusEffect(useCallback(() => { void reload() }, [reload]))

  // Co thong bao moi day ve qua WebSocket trong luc dang mo - tu lam moi nhu web.
  useEffect(() => {
    if (lastPush) void reload()
  }, [lastPush, reload])

  /** Tai lai feed cua to hop bo loc moi - luon tai lai vi feed cu co the da lech sau khi doc o bo loc khac. */
  const loadFilter = (role: RoleFilter, quick: QuickFilter) => {
    const key = feedOf(role, quick)
    if (!feeds[key]) setLoading(true)
    fetchFeed(key, 0)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Không tải được thông báo.'))
      .finally(() => setLoading(false))
  }

  /** Doi lua chon dropdown vai tro, giu nguyen chip dang bat. */
  const changeRole = (next: RoleFilter) => {
    setRoleFilter(next)
    loadFilter(next, quickFilter)
  }

  /** Bat 1 chip ("Chua doc"/"Tien"), bam lai chip dang bat thi tat. */
  const toggleQuick = (value: Exclude<QuickFilter, 'none'>) => {
    const next: QuickFilter = quickFilter === value ? 'none' : value
    setQuickFilter(next)
    loadFilter(roleFilter, next)
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await reload()
    setRefreshing(false)
  }

  // Chip "Tien" loc tren feed cua vai tro dang chon (BE chua co filter rieng) - cuon het thi tai them trang cua feed do.
  const handleLoadMore = () => {
    const feed = feeds[currentKey]
    if (!feed?.hasMore || loadingMore || loading) return
    setLoadingMore(true)
    fetchFeed(currentKey, feed.page + 1)
      .catch(() => { /* keo de lam moi de thu lai */ })
      .finally(() => setLoadingMore(false))
  }

  /** Danh dau 1 dong da doc tai cho (moi feed da tai) roi lay lai so badge that tu server. */
  const markReadLocal = async (id: string) => {
    try {
      await markAsRead(id)
      updateFeeds(
        (f) => ({ ...f, items: f.items.map((n) => (n.id === id ? { ...n, read: true } : n)) }),
        (f) => ({ ...f, items: f.items.filter((n) => n.id !== id), totalElements: Math.max(0, f.totalElements - 1) }),
      )
      useNotificationStore.getState().setUnreadCount(await getUnreadCount())
    } catch {
      // Khong chan dieu huong neu danh dau doc that bai - lan mo sau se thu lai.
    }
  }

  /** Dieu huong toi dich - doi vai tro truoc neu dich thuoc stack cua vai tro con lai. */
  const goTo = (target: NotificationTarget) => {
    if (target.role && target.role !== activeRole) {
      if (!session?.account.roles.includes(target.role)) {
        confirmAlert('Không mở được thông báo', `Thông báo này dành cho vai trò ${ROLE_LABEL[target.role]}, tài khoản của bạn chưa có vai trò này.`)
        return
      }
      // Stack hien tai se bi thay - stack moi tu dieu huong qua usePendingNotificationTarget.
      useNotificationStore.getState().setPendingTarget(target)
      setActiveRole(target.role)
      return
    }
    if (target.screen === 'TaskerMyJobs') navigation.navigate('TaskerTabs', { screen: 'TaskerMyJobs' })
    else navigation.navigate(target.screen, target.params)
  }

  const handleOpen = async (item: NotificationItemResponse) => {
    if (openingId) return
    setOpeningId(item.id)
    try {
      if (!item.read) await markReadLocal(item.id)
      const target = await resolveNotificationTarget(item)
      if (target) goTo(target)
    } finally {
      setOpeningId(null)
    }
  }

  const handleMarkAll = async () => {
    try {
      await markAllAsRead()
      updateFeeds(
        (f) => ({ ...f, items: f.items.map((n) => ({ ...n, read: true })) }),
        (f) => ({ ...f, items: [], totalElements: 0, hasMore: false }),
      )
      useNotificationStore.getState().setUnreadCount(0)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không đánh dấu được, thử lại sau.')
    }
  }

  const currentFeed = feeds[currentKey]
  const feedItems = currentFeed?.items ?? []
  const visible = quickFilter === 'money' ? feedItems.filter((n) => n.moneyRelated) : feedItems

  // Nhom theo ngay giu dung thu tu moi nhat truoc cua backend.
  const sections = useMemo(() => {
    const groups: { title: string, data: NotificationItemResponse[] }[] = []
    visible.forEach((item) => {
      const title = dayGroupLabel(item.createdAt)
      const last = groups[groups.length - 1]
      if (last?.title === title) last.data.push(item)
      else groups.push({ title, data: [item] })
    })
    return groups
  }, [visible])

  const renderItem = ({ item }: { item: NotificationItemResponse }) => {
    const unread = !item.read
    const opening = openingId === item.id
    const roleTag = hasBothRoles && item.recipientRole ? ROLE_TAG[item.recipientRole] : null
    return (
      <Pressable
        onPress={() => void handleOpen(item)}
        disabled={!!openingId}
        style={({ pressed }) => [
          styles.row,
          item.moneyRelated ? styles.rowMoney : unread ? styles.rowUnread : null,
          pressed && (item.moneyRelated ? styles.rowMoneyPressed : unread ? styles.rowUnreadPressed : styles.rowPressed),
        ]}
      >
        <View style={[styles.iconTile, (unread || item.moneyRelated) && styles.iconTileOnTint]}>
          <Feather name={TYPE_ICON[item.type] ?? 'bell'} size={18} color={item.moneyRelated ? colors.amber700 : colors.teal700} />
        </View>
        <View style={styles.rowBody}>
          <Text style={[styles.rowTitle, unread && styles.rowTitleUnread]} numberOfLines={2}>{item.title}</Text>
          <Text style={styles.rowText} numberOfLines={3} textBreakStrategy="balanced">{keepMoneyTogether(item.body)}</Text>
          <View style={styles.rowMeta}>
            {/* Chi icon (yeu cau nguoi dung 2026-11-04), ten vai tro van doc duoc qua trinh doc man hinh. */}
            {roleTag ? (
              <View accessible accessibilityLabel={roleTag.label}>
                <Feather name={roleTag.icon} size={13} color={colors.textMuted} />
              </View>
            ) : null}
            <Text style={styles.rowTime}>{formatNotificationTime(item.createdAt)}</Text>
          </View>
        </View>
        <View style={styles.rowTrail}>
          {opening ? <ActivityIndicator size="small" color={colors.brand} /> : unread ? <View style={styles.dot} /> : null}
        </View>
      </Pressable>
    )
  }

  return (
    <View style={styles.root}>
      <View style={styles.top}>
        <View style={styles.topLine}>
          <Text style={styles.subtitle}>
            {unreadCount > 0 ? `${unreadCount} thông báo chưa đọc` : 'Không có thông báo chưa đọc'}
          </Text>
          {unreadCount > 0 ? (
            <Pressable onPress={() => void handleMarkAll()} hitSlop={8} style={({ pressed }) => [styles.markAll, pressed && styles.markAllPressed]}>
              <Feather name="check-square" size={14} color={colors.brandStrong} />
              <Text style={styles.markAllText}>Đọc hết</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      {/* Yeu cau nguoi dung 2026-11-04: dropdown vai tro (mac dinh "Tat ca", giong bo loc man Tim viec) +
          2 chip rieng "Chua doc"/"Tien" bat/tat, ket hop duoc voi nhau. */}
      <View style={styles.filterRow}>
        {hasBothRoles ? (
          <SheetSelect<RoleFilter>
            title="Lọc theo vai trò"
            value={roleFilter}
            defaultValue="all"
            onChange={changeRole}
            options={[
              { value: 'all', label: 'Tất cả', icon: 'bell' },
              { value: 'poster', label: ROLE_TAG.POSTER.label, icon: ROLE_TAG.POSTER.icon },
              { value: 'tasker', label: ROLE_TAG.TASKER.label, icon: ROLE_TAG.TASKER.icon },
            ]}
          />
        ) : null}
        <Chip selected={quickFilter === 'unread'} onPress={() => toggleQuick('unread')}>{`Chưa đọc ${unreadCount}`}</Chip>
        <Chip selected={quickFilter === 'money'} onPress={() => toggleQuick('money')}>Tiền</Chip>
      </View>

      {loading && visible.length === 0 ? (
        <View style={styles.center}><ActivityIndicator size="large" color={colors.brand} /></View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          renderSectionHeader={({ section }) => <Text style={styles.sectionHeader}>{section.title}</Text>}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} colors={[colors.brand]} tintColor={colors.brand} />}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          ListHeaderComponent={error ? <View style={styles.errorBox}><Alert tone="danger" title="Không tải được dữ liệu">{error}</Alert></View> : null}
          ListFooterComponent={loadingMore
            ? <ActivityIndicator style={styles.footer} color={colors.brand} />
            : quickFilter === 'money' && currentFeed?.hasMore && visible.length > 0
              ? <Text style={styles.footerHint}>Cuộn tiếp để tải thêm thông báo cũ hơn</Text>
              : null}
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <Feather name={quickFilter === 'money' ? 'credit-card' : 'bell'} size={28} color={colors.textFaint} />
              </View>
              <Text style={styles.emptyTitle}>{EMPTY_COPY[quickFilter].title}</Text>
              <Text style={styles.emptyBody}>{EMPTY_COPY[quickFilter].body}</Text>
            </View>
          }
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgApp },
  top: {
    gap: spacing.sp3, paddingHorizontal: spacing.gutterMobile, paddingTop: spacing.sp1,
  },
  topLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sp3 },
  subtitle: { flex: 1, fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  markAll: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sp1, minHeight: spacing.controlHSm,
    paddingHorizontal: spacing.sp3, borderRadius: radius.pill, backgroundColor: colors.brandTint,
  },
  markAllPressed: { backgroundColor: colors.bgSunken, transform: [{ translateY: 1 }] },
  markAllText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brandStrong },
  chips: { gap: spacing.sp2 },
  filterRow: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sp2,
    paddingHorizontal: spacing.gutterMobile, paddingVertical: spacing.sp3,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingBottom: spacing.sp8, flexGrow: 1 },
  errorBox: { padding: spacing.gutterMobile, paddingBottom: 0 },
  sectionHeader: {
    paddingHorizontal: spacing.gutterMobile, paddingTop: spacing.sp4, paddingBottom: spacing.sp2,
    fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: typography.label.letterSpacing },
  row: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp3,
    paddingHorizontal: spacing.gutterMobile, paddingVertical: spacing.sp3,
    backgroundColor: colors.surfaceCard, borderBottomWidth: borderWidth.hair, borderBottomColor: colors.borderSubtle,
  },
  rowPressed: { backgroundColor: colors.bgSunken },
  rowUnread: { backgroundColor: colors.brandTint },
  rowUnreadPressed: { backgroundColor: colors.brandTintStrong },
  rowMoney: { backgroundColor: colors.moneyTint },
  rowMoneyPressed: { backgroundColor: colors.moneyTintStrong },
  iconTile: {
    width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.bgSunken,
    alignItems: 'center', justifyContent: 'center',
  },
  iconTileOnTint: { backgroundColor: colors.surfaceCard },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: 21, color: colors.textBody },
  rowTitleUnread: { fontFamily: typography.fontBold, color: colors.textTitle },
  rowText: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  rowMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sp2, marginTop: 2 },
  rowTime: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textFaint },
  rowTrail: { width: 20, alignItems: 'center', paddingTop: spacing.sp1 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand },
  footer: { paddingVertical: spacing.sp4 },
  footerHint: {
    textAlign: 'center', paddingVertical: spacing.sp4,
    fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textFaint,
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sp8, paddingVertical: spacing.sp16, gap: spacing.sp2 },
  emptyIcon: {
    width: 64, height: 64, borderRadius: radius.pill, backgroundColor: colors.bgSunken,
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sp2,
  },
  emptyTitle: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle, textAlign: 'center' },
  emptyBody: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, textAlign: 'center' },
})
