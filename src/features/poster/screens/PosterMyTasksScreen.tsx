import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { useFocusEffect } from '@react-navigation/native'
import type { NotificationType } from '../../../api/notifications'
import { useNotificationRefresh } from '../../../hooks/useNotificationRefresh'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { Feather } from '@expo/vector-icons'
import { getMyPostedTasks } from '../../../api/poster'
import type { PosterTaskResponse } from '../../../api/poster'
import { ApiError } from '../../../api/client'
import { Alert } from '../../../components/Alert'
import { Badge } from '../../../components/Badge'
import { UrgentBadge } from '../../../components/UrgentBadge'
import { Chip } from '../../../components/Chip'
import { EmptyState } from '../../../components/EmptyState'
import { FilterPills } from '../../../components/FilterPills'
import { LifecycleTracker } from '../../../components/LifecycleTracker'
import { useJobsBadgeStore } from '../../../stores/jobsBadgeStore'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { isTaskOverdue, overdueNoticeText, useTaskTimingParams } from '../../../utils/taskTiming'
import { Button } from '../../../components/Button'
import { startCall, useCallStore } from '../../call/callManager'
import { isCallWindowOpen } from '../../call/callWindow'
import {
  CATEGORY_ICON_BY_NAME, formatBudget, formatWeekdayTime, isTaskDimmed, lifecycleStepFor, needsActionSummary,
  posterNeedsAction, TASK_STATUS_LABEL, TASK_STATUS_TONE,
} from '../taskStatus'

type Props = {
  navigation: NativeStackNavigationProp<any>
}

type TaskTab = 'matching' | 'needsAction' | 'assigned' | 'done' | 'ended'
type EndedReason = 'all' | 'cancel' | 'admin' | 'expired'

const TABS: TaskTab[] = ['matching', 'needsAction', 'assigned', 'done', 'ended']
const TAB_LABELS: Record<TaskTab, string> = {
  matching: 'Đang ghép việc',
  needsAction: 'Cần bạn xử lý',
  assigned: 'Đã giao',
  done: 'Đã xong',
  ended: 'Huỷ, từ chối & hết hạn',
}
const EMPTY_TEXT: Record<TaskTab, string> = {
  matching: 'Không có việc đang ghép.',
  needsAction: 'Không có việc cần bạn xử lý.',
  assigned: 'Chưa giao việc cho ai.',
  done: 'Chưa có việc hoàn tất.',
  ended: 'Không có việc bị huỷ, từ chối hoặc hết hạn.',
}
// Tab lich su (so chi tang dan, Poster khong can lam gi) -> khong hien so dem; 3 tab con lai luon
// hien ke ca 0 (2026-11-04, yeu cau nguoi dung). Dong bo voi MyTasksPage.tsx (web).
const TABS_WITHOUT_COUNT: TaskTab[] = ['done', 'ended']
const ENDED_REASON_CHIPS: { value: EndedReason; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'cancel', label: 'Đã huỷ' },
  { value: 'admin', label: 'Admin từ chối' },
  { value: 'expired', label: 'Hết hạn' },
]

// Tab membership khop MyTasksPage.tsx (web) - "Can ban xu ly" CHONG len cac tab khac (1 task
// OPEN co ung vien nam o ca "Dang ghep viec" lan "Can ban xu ly").
function inTab(t: PosterTaskResponse, tab: TaskTab): boolean {
  switch (tab) {
    case 'matching': return t.status === 'OPEN'
    case 'needsAction': return posterNeedsAction(t)
    case 'assigned': return t.status === 'ASSIGNED'
    case 'done': return t.status === 'COMPLETED' || t.status === 'CLOSED'
    case 'ended': return t.status === 'CANCELLED' || t.status === 'REJECTED' || t.status === 'EXPIRED'
  }
}

// Loai push lam doi danh sach viec cua Poster - nhu MY_TASKS_REFRESH_TYPES cua MyTasksPage.tsx (web).
const MY_TASKS_REFRESH_TYPES = new Set<NotificationType>([
  'TASK_APPLICATION_CREATED', 'TASK_APPLICATION_WITHDRAWN', 'TASK_TIME_RECONFIRMED', 'TASK_REJECTED_BY_ADMIN',
  // Doi ten tien to 2026-11-16 (hop nhat luong moi).
  'TASK_INVITE_ACCEPTED', 'TASK_INVITE_DECLINED', 'BOOKING_TASKER_MOVING', 'BOOKING_TASKER_ARRIVED',
  'BOOKING_REPORTED_COMPLETED', 'EXTRA_COST_SUBMITTED', 'PRICE_PROPOSAL_CREATED', 'REVIEW_RECEIVED', 'TASK_CLOSED',
  'TASK_OVERDUE', 'TASK_EXPIRED',
])

export function PosterMyTasksScreen({ navigation }: Props) {
  const [tab, setTab] = useState<TaskTab>('needsAction')
  const [endedReason, setEndedReason] = useState<EndedReason>('all')
  const [q, setQ] = useState('')
  const [tasks, setTasks] = useState<PosterTaskResponse[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const loadTasks = useCallback(async () => {
    try {
      setTasks(await getMyPostedTasks())
      setError('')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tải được danh sách công việc.')
    } finally {
      setLoading(false)
    }
  }, [])

  // Doi tab/quay lai man hinh thi tai lai (quy uoc chung cua app).
  useFocusEffect(useCallback(() => { void loadTasks() }, [loadTasks]))

  // Co ung vien moi/rut, Tasker nhan loi moi, Tasker di chuyen/den noi/bao xong... luc Poster dang mo san danh sach (WebSocket) - tu tai lai (2026-10-28).
  useNotificationRefresh(MY_TASKS_REFRESH_TYPES, () => { void loadTasks() })

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    await loadTasks()
    setRefreshing(false)
  }, [loadTasks])

  const counts = useMemo(() => {
    const c: Record<TaskTab, number> = { matching: 0, needsAction: 0, assigned: 0, done: 0, ended: 0 }
    for (const t of tasks ?? []) for (const k of TABS) if (inTab(t, k)) c[k]++
    return c
  }, [tasks])
  // Dong bo badge tab Cong viec ngay sau moi lan tai lai.
  useEffect(() => {
    if (tasks) useJobsBadgeStore.getState().setNeedsActionCount(counts.needsAction)
  }, [tasks, counts])

  const shown = useMemo(() => {
    let list = (tasks ?? []).filter((t) => inTab(t, tab))
    if (tab === 'ended') {
      if (endedReason === 'cancel') list = list.filter((t) => t.status === 'CANCELLED')
      else if (endedReason === 'admin') list = list.filter((t) => t.status === 'REJECTED')
      else if (endedReason === 'expired') list = list.filter((t) => t.status === 'EXPIRED')
    }
    const needle = q.trim().toLowerCase()
    if (needle) list = list.filter((t) => t.title.toLowerCase().includes(needle))
    return [...list].sort((a, b) => Number(isTaskDimmed(a)) - Number(isTaskDimmed(b)))
  }, [tasks, tab, endedReason, q])

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.centerFill}>
          <ActivityIndicator size="large" color={colors.brand} />
          <Text style={styles.loadingText}>Đang tải...</Text>
        </View>
      </View>
    )
  }

  return (
    <View style={styles.container}>
      <FilterPills
        value={tab}
        onChange={setTab}
        items={TABS.map((t) => ({ value: t, label: TAB_LABELS[t], count: TABS_WITHOUT_COUNT.includes(t) ? undefined : counts[t], alert: t === 'needsAction' && counts[t] > 0 }))}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} colors={[colors.brand]} tintColor={colors.brand} />}
      >
        <View style={styles.listContainer}>
          {error ? <Alert tone="danger" title="Không tải được dữ liệu">{error}</Alert> : null}

          <View style={styles.searchBox}>
            <Feather name="search" size={16} color={colors.textFaint} />
            <TextInput
              style={styles.searchInput}
              value={q}
              onChangeText={setQ}
              placeholder="Tìm theo tên công việc…"
              placeholderTextColor={colors.textFaint}
              returnKeyType="search"
            />
            {q ? (
              <Pressable onPress={() => setQ('')} hitSlop={8}>
                <Feather name="x" size={16} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          {tab === 'ended' ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {ENDED_REASON_CHIPS.map((c) => (
                <Chip key={c.value} selected={endedReason === c.value} onPress={() => setEndedReason(c.value)}>{c.label}</Chip>
              ))}
            </ScrollView>
          ) : null}

          {shown.length === 0 ? (
            <EmptyState
              icon="inbox"
              title={tasks && tasks.length === 0 ? 'Bạn chưa đăng công việc nào' : 'Chưa có việc nào ở đây'}
              message={q.trim() ? 'Không có việc nào khớp từ khoá tìm kiếm.' : EMPTY_TEXT[tab]}
            />
          ) : (
            shown.map((task) => (
              <TaskCard
                key={task.id} task={task}
                onOpen={() => navigation.navigate('PosterTaskDetail', { taskId: task.id })}
                onChat={() => { if (task.winningApplicationId) navigation.navigate('ChatDetail', { applicationId: task.winningApplicationId, counterpartName: task.taskerName ?? undefined }) }}
              />
            ))
          )}
        </View>
      </ScrollView>
    </View>
  )
}

function TaskCard({ task, onOpen, onChat }: { task: PosterTaskResponse; onOpen: () => void; onChat: () => void }) {
  const { graceHours, startMovingLeadMinutes } = useTaskTimingParams()
  const callPhase = useCallStore((state) => state.phase)
  // Nut Goi ngoai the (2026-11-16, dong bo web): PosterTaskResponse khong co bookingStatus - viec ASSIGNED chua bao xong coi
  // nhu booking dang CONFIRMED tro di, chi hien tu moc mo khoa xuat phat (BE van quyet dinh cuoi).
  const showCall = task.status === 'ASSIGNED' && task.winningApplicationId != null && !task.awaitingCompletionConfirm
    && isCallWindowOpen('CONFIRMED', task.scheduledAt, startMovingLeadMinutes)
  const step = lifecycleStepFor(task.status, task.awaitingCompletionConfirm)
  const summary = posterNeedsAction(task) ? needsActionSummary(task) : null
  const icon = (CATEGORY_ICON_BY_NAME[task.categoryName] ?? 'tool') as keyof typeof Feather.glyphMap
  const amountLabel = task.finalAmount != null ? 'Chi phí đã chốt' : 'Ngân sách ban đầu'
  const amount = task.finalAmount ?? task.budgetAmount

  return (
    <Pressable style={[styles.card, isTaskDimmed(task) && styles.cardDimmed]} onPress={onOpen}>
      <View style={styles.badgeRow}>
        <Badge tone={TASK_STATUS_TONE[task.status]}>{TASK_STATUS_LABEL[task.status]}</Badge>
        {task.status === 'OPEN' && task.urgent ? <UrgentBadge /> : null}
        {task.status === 'OPEN' && task.newApplicantCount > 0 ? (
          <View style={styles.newPill}>
            <Text style={styles.newPillText}>{task.newApplicantCount > 9 ? '9+' : task.newApplicantCount} mới</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={2}>{task.title}</Text>
        </View>
        <View style={styles.payout}>
          <Text style={styles.payoutLabel} numberOfLines={1}>{amount != null ? amountLabel : 'Ngân sách'}</Text>
          <Text style={amount != null ? styles.payoutValue : styles.payoutMuted} numberOfLines={1}>{formatBudget(amount)}</Text>
        </View>
      </View>

      <View style={styles.meta}>
        <MetaItem icon={icon} text={task.categoryName} />
        <MetaItem icon="clock" text={task.scheduledAt ? formatWeekdayTime(task.scheduledAt) : 'Chưa xác định'} />
        {task.status === 'OPEN' && (task.pendingApplicantCount > 0 || task.inquiringApplicantCount > 0) ? (
          <MetaItem
            icon="users"
            text={[
              task.pendingApplicantCount > 0 ? `${task.pendingApplicantCount} ứng tuyển` : null,
              task.inquiringApplicantCount > 0 ? `${task.inquiringApplicantCount} hỏi thêm` : null,
            ].filter(Boolean).join(' · ')}
          />
        ) : null}
        {task.status !== 'OPEN' && task.taskerName ? <MetaItem icon="user" text={task.taskerName} /> : null}
      </View>

      {step != null ? <LifecycleTracker current={step} compact /> : null}

      {/* Viec OPEN da qua gio hen (2026-11-13): nhac sua gio/huy truoc khi viec tu het han. */}
      {task.scheduledAt && isTaskOverdue(task) ? (
        <View style={styles.summary}>
          <Feather name="clock" size={16} color={colors.amber700} />
          <Text style={styles.summaryText}>{overdueNoticeText({ ...task, scheduledAt: task.scheduledAt }, graceHours)}</Text>
        </View>
      ) : null}

      {summary ? (
        <View style={styles.summary}>
          <Feather name="alert-circle" size={16} color={colors.brandStrong} />
          <Text style={styles.summaryText}>{summary.message}</Text>
        </View>
      ) : null}

      {/* Viec da giao: Nhan tin + Goi dien chung 1 dong (yeu cau nguoi dung 2026-11-16, dong bo web "Nhan {tasker}"). */}
      {task.status === 'ASSIGNED' && task.winningApplicationId ? (
        <View style={styles.actionRow}>
          <View style={styles.actionHalf}>
            <Button variant="secondary" onPress={onChat} icon={<Feather name="message-square" size={16} color={colors.brand} />}>
              {showCall ? 'Nhắn tin' : `Nhắn ${task.taskerName ?? 'Tasker'}`}
            </Button>
          </View>
          {showCall ? (
            <View style={styles.actionHalf}>
              <Button variant="secondary" disabled={callPhase !== 'idle'}
                onPress={() => { if (task.winningApplicationId) void startCall(task.winningApplicationId, task.taskerName ?? 'Tasker') }}
                icon={<Feather name="phone" size={16} color={colors.brand} />}>
                Gọi điện
              </Button>
            </View>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  )
}

function MetaItem({ icon, text }: { icon: keyof typeof Feather.glyphMap; text: string }) {
  return (
    <View style={styles.metaRow}>
      <Feather name={icon} size={14} color={colors.textMuted} />
      <Text style={styles.metaText} numberOfLines={1}>{text}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgApp },
  // Hang 2 nut ngang nhau o cuoi the viec da giao (Nhan tin / Goi dien).
  actionRow: { flexDirection: 'row', gap: spacing.sp2, paddingTop: spacing.sp3, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  actionHalf: { flex: 1 },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sp3 },
  loadingText: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textMuted },
  tabBar: { flexGrow: 0, backgroundColor: colors.surfaceCard, borderBottomWidth: 1, borderBottomColor: colors.border },
  tabBarContent: { flexDirection: 'row' },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sp2,
    paddingVertical: spacing.sp3,
    paddingHorizontal: spacing.sp4,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: colors.brand },
  tabText: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  tabTextActive: { fontFamily: typography.fontSemibold, color: colors.brand },
  countPill: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: radius.pill, backgroundColor: colors.bgSunken, alignItems: 'center', justifyContent: 'center' },
  countPillAlert: { backgroundColor: colors.danger },
  countText: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.fontSize + 2, includeFontPadding: false, textAlignVertical: 'center', color: colors.textMuted, transform: [{ translateY: -1 }] },
  countTextAlert: { color: colors.textOnBrand },
  scrollContent: { flexGrow: 1 },
  listContainer: { paddingHorizontal: spacing.gutterMobile, paddingBottom: spacing.sp6, gap: spacing.sp3 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sp2,
    paddingHorizontal: spacing.sp3,
    minHeight: spacing.controlH,
    backgroundColor: colors.bgSunken,
    borderRadius: radius.pill,
  },
  searchInput: { flex: 1, paddingVertical: spacing.sp3, fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  chipRow: { flexDirection: 'row', gap: spacing.sp2 },
  emptyContainer: { alignItems: 'center', paddingVertical: spacing.sp8, gap: spacing.sp3 },
  emptyTitle: { fontFamily: typography.fontSemibold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  emptyText: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textMuted, textAlign: 'center' },
  card: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.sp4,
    gap: spacing.sp3,
  },
  cardDimmed: { backgroundColor: colors.bgSunken },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sp2 },
  newPill: { paddingHorizontal: spacing.sp2, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.brand },
  newPillText: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textOnBrand },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp3 },
  title: { fontFamily: typography.fontSemibold, fontSize: typography.bodyLg.fontSize, color: colors.textTitle, lineHeight: typography.bodyLg.lineHeight },
  // Khong gioi han be rong cot tien (truoc la maxWidth 130 lam "Ngân sách ban đầu" roi 1 chu xuong dong) - tieu de ben
  // trai co flex 1 nen tu co lai nhuong cho cot nay.
  payout: { alignItems: 'flex-end', flexShrink: 0 },
  payoutLabel: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  payoutValue: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  payoutMuted: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textMuted },
  meta: { gap: spacing.sp2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  metaText: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  summary: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sp2,
    padding: spacing.sp3,
    borderRadius: radius.md,
    backgroundColor: colors.brandTint,
  },
  summaryText: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
})
