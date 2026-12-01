import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { useFocusEffect } from '@react-navigation/native'
import { confirmDespiteScheduleConflict } from '../../../utils/scheduleConflict'
import type { NotificationType } from '../../../api/notifications'
import { useNotificationRefresh } from '../../../hooks/useNotificationRefresh'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { Feather } from '@expo/vector-icons'
import { acceptInvite, applyFromInquiry, declineInvite, getMyApplications, withdrawApplication } from '../../../api/tasks'
import type { MyApplicationResponse } from '../../../api/tasks'
import { getMyPlatformFeeObligations } from '../../../api/booking'
import type { MyPlatformFeeObligation } from '../../../api/booking'
import { getSystemParameters } from '../../../api/systemParameters'
import { ApiError } from '../../../api/client'
import { Alert } from '../../../components/Alert'
import { toast } from '../../../stores/toastStore'
import { confirmAlert } from '../../../stores/confirmStore'
import { useBankLinked } from '../../../hooks/useBankLinked'
import { BankLinkNotice } from '../../../components/BankLinkNotice'
import { Badge } from '../../../components/Badge'
import { UrgentBadge } from '../../../components/UrgentBadge'
import { Button } from '../../../components/Button'
import { startCall, useCallStore } from '../../call/callManager'
import { isCallWindowOpen } from '../../call/callWindow'
import { useTaskTimingParams } from '../../../utils/taskTiming'
import { Chip } from '../../../components/Chip'
import { EmptyState } from '../../../components/EmptyState'
import { FilterPills } from '../../../components/FilterPills'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { formatDistance } from '../../../utils/distance'
import {
  applicationLifecycleStep, applicationMatchingHint, applicationStatusBadge, ENDED_REASON_CHIPS, feeNoticeText, feeObligationOf, findScheduleClashes,
  formatBudget, formatVnd, formatWeekdayTime, isAccepted, isApplicationDimmed, isDone, isEnded, isMatching,
  isAcceptedNeedsAction, isPendingReconfirm, matchesEndedReason, rescheduleNoticeText,
} from '../applicationStatus'
import type { EndedReason } from '../applicationStatus'
import { LifecycleTracker } from '../../../components/LifecycleTracker'
import { useJobsBadgeStore } from '../../../stores/jobsBadgeStore'

type Props = {
  navigation: NativeStackNavigationProp<any>
}

type JobTab = 'matching' | 'needsAction' | 'accepted' | 'done' | 'ended'

const TAB_LABELS: Record<JobTab, string> = {
  matching: 'Đang ghép việc',
  needsAction: 'Cần bạn xử lý',
  accepted: 'Đã nhận',
  done: 'Đã xong',
  ended: 'Huỷ & từ chối',
}
const TABS: JobTab[] = ['matching', 'needsAction', 'accepted', 'done', 'ended']
// Tab lich su (so chi tang dan, Tasker khong can lam gi) -> khong hien so dem; 3 tab con lai luon
// hien ke ca 0 (2026-11-04, yeu cau nguoi dung). Dong bo voi TaskerJobsPage.tsx (web).
const TABS_WITHOUT_COUNT: JobTab[] = ['done', 'ended']

const EMPTY_TEXT: Record<JobTab, string> = {
  matching: 'Không có việc đang ghép.',
  needsAction: 'Không có việc cần bạn xử lý.',
  accepted: 'Bạn chưa nhận việc nào.',
  done: 'Chưa có việc hoàn thành.',
  ended: 'Không có việc bị huỷ hoặc từ chối.',
}

/**
 * Tab "Cong viec" cua Tasker - tuong ung "Viec cua toi" (TaskerJobsPage.tsx) tren web: 5 tab
 * Dang ghep viec/Can ban xu ly/Da nhan/Da xong/Huy & tu choi, ket hop don ung tuyen + de xuat doi
 * gio dang cho tra loi. Tu 2026-11-16 (hop nhat luong "Poster moi Tasker" ve module Task) loi moi
 * truc tiep KHONG con la 1 nguon du lieu rieng (truoc day goi getMyInvites() cua module Matching) -
 * no la mot don ung tuyen binh thuong voi status=INVITED trong chinh getMyApplications(), nen
 * khong can gop/merge 2 danh sach nua, chi can applicationStatus.ts (isMatching/isEnded/...) xu ly
 * dung status nay. Khac web co chu y: bo cot rail phai (lich sap toi/thu nhap - vi vi chua kha
 * dung) nhung giu canh bao trung gio; "Ung tuyen lai"/mo trang duyet viec tu the loi moi chua co vi
 * mobile chua co man duyet viec trong stack Tasker.
 */
// Loai push lam doi danh sach don cua Tasker - nhu JOBS_REFRESH_TYPES cua TaskerJobsPage.tsx (web).
// Doi ten tien to 2026-11-16 (hop nhat luong moi): TASK_INVITE_* khop dung backend, them 2 gia tri
// con thieu EXPIRED/REVOKED - thieu 2 loai nay thi Tasker dang mo san danh sach se khong tu cap
// nhat khi Poster thu hoi loi moi hoac loi moi tu het han.
const JOBS_REFRESH_TYPES = new Set<NotificationType>([
  'TASK_INVITE_RECEIVED', 'TASK_INVITE_EXPIRED', 'TASK_INVITE_REVOKED',
  'TASK_ASSIGNED', 'TASK_CANCELLED', 'TASK_EXPIRED', 'TASK_OVERDUE_APPLICANT', 'TASK_TIME_CHANGED_NEEDS_RECONFIRM',
  'TASK_APPLICATION_REJECTED', 'TASK_APPLICATION_REJECTED_AUTO', 'TASK_APPLICATION_REJECTED_BY_ADMIN',
  'BOOKING_COMPLETED', 'PAYMENT_RELEASED', 'TASK_CLOSED',
])

export function TaskerMyJobsScreen({ navigation }: Props) {
  const [tab, setTab] = useState<JobTab>('matching')
  const [endedReason, setEndedReason] = useState<EndedReason>('all')
  const [q, setQ] = useState('')
  const [applications, setApplications] = useState<MyApplicationResponse[] | null>(null)
  // Nghia vu phi nen tang chua nop (luong tra tien mat) - viec con no thuoc tab "Can ban xu ly" (2026-11-08, dong bo web).
  const [feeObligations, setFeeObligations] = useState<MyPlatformFeeObligation[]>([])
  const [platformFeeRate, setPlatformFeeRate] = useState<number | null>(null)
  // Cua so trung gio (phut) doc tu /system-parameters, dung cho banner "sat gio nhau"; null cho den khi tai xong.
  const [conflictWindowMinutes, setConflictWindowMinutes] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const { bankMissing } = useBankLinked()

  const load = useCallback(async () => {
    const [apps, fees] = await Promise.allSettled([getMyApplications(), getMyPlatformFeeObligations()])
    // Loi API phi nen tang chi mat dong nhac, khong chan trang.
    if (fees.status === 'fulfilled') setFeeObligations(fees.value)
    if (apps.status === 'fulfilled') {
      setApplications(apps.value)
      setError('')
    } else {
      setError(apps.reason instanceof ApiError ? apps.reason.message : 'Không tải được danh sách việc.')
    }
  }, [])

  // Tai lai moi lan quay lai tab (vd sau khi rut/xac nhan o man chi tiet hoac tra loi trong chat).
  useFocusEffect(
    useCallback(() => {
      let active = true
      void load().finally(() => { if (active) setLoading(false) })
      return () => { active = false }
    }, [load]),
  )

  useFocusEffect(
    useCallback(() => {
      if (platformFeeRate != null && conflictWindowMinutes != null) return
      getSystemParameters().then((p) => {
        setPlatformFeeRate(p.platformFeeRate)
        setConflictWindowMinutes(p.bookingConflictWindowMinutes)
      }).catch(() => { /* fallback nhan "Ngan sach", khong canh bao sat gio */ })
    }, [platformFeeRate, conflictWindowMinutes]),
  )

  // Nhan loi moi, duoc chon, bi tu choi/huy, doi gio... luc Tasker dang mo san danh sach (WebSocket) - tu tai lai (2026-10-28).
  useNotificationRefresh(JOBS_REFRESH_TYPES, () => { void load() })

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }, [load])

  const apps = applications ?? []
  const accepted = useMemo(() => apps.filter(isAccepted), [apps])
  const acceptedOngoing = useMemo(() => accepted.filter((a) => !isDone(a)), [accepted])
  const done = useMemo(() => accepted.filter(isDone), [accepted])
  // isMatching() da bao gom status INVITED (xem WAITING_STATUSES trong applicationStatus.ts) nen
  // loi moi truc tiep tu nhien xuat hien o day, khong can merge rieng nhu truoc 2026-11-16.
  const matchingApps = useMemo(() => apps.filter(isMatching), [apps])
  const needsActionAll = useMemo(
    () => [...apps.filter(isPendingReconfirm), ...accepted.filter((a) => isAcceptedNeedsAction(a) || feeObligationOf(a, feeObligations) != null)],
    [apps, accepted, feeObligations],
  )
  // Dong bo badge tab Cong viec ngay sau moi lan tai lai (vd vua xac nhan lai gio).
  useEffect(() => {
    if (applications) useJobsBadgeStore.getState().setNeedsActionCount(needsActionAll.length)
  }, [applications, needsActionAll])
  const endedApps = useMemo(() => apps.filter(isEnded), [apps])
  const clashes = useMemo(() => findScheduleClashes(acceptedOngoing, conflictWindowMinutes), [acceptedOngoing, conflictWindowMinutes])

  const counts: Record<JobTab, number> = {
    matching: matchingApps.length,
    needsAction: needsActionAll.length,
    accepted: acceptedOngoing.length,
    done: done.length,
    ended: endedApps.length,
  }

  const items = useMemo<MyApplicationResponse[]>(() => {
    const needle = q.trim().toLowerCase()
    const byQuery = (list: MyApplicationResponse[]) => (
      needle ? list.filter((x) => x.taskTitle.toLowerCase().includes(needle)) : list
    )
    const appsByTab = tab === 'needsAction' ? needsActionAll
      : tab === 'accepted' ? acceptedOngoing
      : tab === 'done' ? done
      : tab === 'matching' ? matchingApps
      : endedApps.filter((a) => matchesEndedReason(a, endedReason))
    const filtered = byQuery(appsByTab)
    // 2 tab "matching"/"ended" sap theo createdAt moi nhat truoc (giu dung thu tu da dung tu khi
    // loi moi con la the rieng tron chung vao danh sach nay); cac tab con lai day don da ket thuc
    // xuong cuoi - khop dung logic shownApplications cua TaskerJobsPage.tsx (web).
    if (tab === 'matching' || tab === 'ended') {
      return [...filtered].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    }
    return [...filtered].sort((a, b) => Number(isApplicationDimmed(a)) - Number(isApplicationDimmed(b)))
  }, [tab, endedReason, q, needsActionAll, acceptedOngoing, done, matchingApps, endedApps])

  const runAction = useCallback(async (id: string, fn: () => Promise<unknown>, fallback: string, success?: string) => {
    setBusyId(id)
    try {
      await fn()
      if (success) toast.success(success)
      await load()
    } catch (err) {
      toast.danger(err instanceof ApiError ? err.message : fallback)
    } finally {
      setBusyId(null)
    }
  }, [load])

  const confirmWithdraw = (a: MyApplicationResponse) => {
    confirmAlert(
      'Rút ứng tuyển việc này?',
      'Người đăng việc sẽ không còn thấy bạn trong danh sách ứng viên. Bạn có thể ứng tuyển lại nếu việc vẫn đang mở.',
      [
        { text: 'Đóng', style: 'cancel' },
        {
          text: 'Rút ứng tuyển',
          style: 'destructive',
          onPress: () => void runAction(a.applicationId, () => withdrawApplication(a.taskId, a.applicationId), 'Rút ứng tuyển thất bại, thử lại sau.', 'Đã rút ứng tuyển.'),
        },
      ],
    )
  }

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

          {clashes.map((c) => (
            <Alert key={`${c.first.applicationId}-${c.second.applicationId}`} tone="warning" title="Hai việc đã nhận sát giờ nhau">
              {`${c.first.taskTitle} và ${c.second.taskTitle} cách nhau chỉ ${c.gapMinutes < 0 ? 'trùng giờ' : `${c.gapMinutes} phút`}. Nhắn tin với người đăng việc để sắp xếp lại lịch.`}
            </Alert>
          ))}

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

          {bankMissing && apps.some((a) => (a.status === 'INVITED' && a.taskStatus === 'OPEN') || (a.status === 'INQUIRING' && a.taskStatus === 'OPEN')) ? (
            <BankLinkNotice title="Cần liên kết tài khoản ngân hàng để ứng tuyển hoặc nhận lời mời" />
          ) : null}

          {items.length === 0 ? (
            <EmptyState
              icon="inbox"
              title="Chưa có việc nào ở đây"
              message={q.trim() ? 'Không có việc nào khớp từ khoá tìm kiếm.' : EMPTY_TEXT[tab]}
            />
          ) : (
            items.map((app) => (
              <ApplicationCard
                key={app.applicationId}
                app={app}
                platformFeeRate={platformFeeRate}
                feeObligation={feeObligationOf(app, feeObligations)}
                busy={busyId === app.applicationId}
                bankMissing={bankMissing}
                onOpen={() => navigation.navigate('TaskerMyJobDetail', { applicationId: app.applicationId })}
                onChat={() => navigation.navigate('ChatDetail', { applicationId: app.applicationId })}
                onWithdraw={() => confirmWithdraw(app)}
                onApplyFromInquiry={() => void (async () => {
                  // Canh bao mem trung gio truoc khi chuyen don INQUIRING -> PENDING.
                  if (!(await confirmDespiteScheduleConflict(app.taskId))) return
                  await runAction(
                    app.applicationId,
                    () => applyFromInquiry(app.taskId, app.applicationId),
                    'Gửi ứng tuyển thất bại, thử lại sau.',
                    'Đã gửi ứng tuyển.',
                  )
                })()}
                onAcceptInvite={() => void runAction(
                  app.applicationId,
                  () => acceptInvite(app.taskId, app.applicationId),
                  'Nhận lời mời thất bại, thử lại sau.',
                  `Đã nhận lời mời cho việc "${app.taskTitle}". Chờ người đăng xác nhận chọn bạn.`,
                )}
                onDeclineInvite={() => void runAction(
                  app.applicationId,
                  () => declineInvite(app.taskId, app.applicationId),
                  'Từ chối lời mời thất bại, thử lại sau.',
                  'Đã từ chối lời mời này.',
                )}
              />
            ))
          )}
        </View>
      </ScrollView>
    </View>
  )
}

function MetaItem({ icon, text }: { icon: keyof typeof Feather.glyphMap, text: string }) {
  return (
    <View style={styles.metaRow}>
      <Feather name={icon} size={14} color={colors.textMuted} />
      <Text style={styles.metaText} numberOfLines={1}>{text}</Text>
    </View>
  )
}

function PayoutBlock({ base, feeRate }: { base: number | null, feeRate: number | null }) {
  if (base == null) {
    return (
      <View style={styles.payout}>
        <Text style={styles.payoutLabel}>Bạn nhận được</Text>
        <Text style={styles.payoutMuted}>Chưa chốt giá</Text>
      </View>
    )
  }
  if (feeRate == null) {
    return (
      <View style={styles.payout}>
        <Text style={styles.payoutLabel}>Ngân sách</Text>
        <Text style={styles.payoutValue}>{formatBudget(base)}</Text>
      </View>
    )
  }
  return (
    <View style={styles.payout}>
      <Text style={styles.payoutLabel}>Bạn nhận được</Text>
      <Text style={[styles.payoutValue, { color: colors.brand }]}>{formatVnd(base * (1 - feeRate))}</Text>
    </View>
  )
}

/**
 * "còn 5 giờ 20 phút" - thoi gian con lai cua 1 loi moi truc tiep (expiresAt cua don INVITED, do
 * BE tinh tu invite_expiry_hours trong system_parameters nen man nay KHONG hardcode so gio). Tra
 * null khi khong co han hoac da qua han (luc do tien trinh quet se doi sang INVITE_EXPIRED) - port
 * tu TaskerJobsPage.tsx (web).
 */
function formatInviteRemaining(expiresAt: string | null): string | null {
  if (!expiresAt) return null
  const remainMinutes = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 60000)
  if (remainMinutes <= 0) return null
  const hours = Math.floor(remainMinutes / 60)
  const minutes = remainMinutes % 60
  if (hours === 0) return `còn ${minutes} phút`
  return minutes === 0 ? `còn ${hours} giờ` : `còn ${hours} giờ ${minutes} phút`
}

interface ApplicationCardProps {
  app: MyApplicationResponse
  platformFeeRate: number | null
  /** Nghia vu phi nen tang chua nop cua viec nay (luong tra tien mat) - hien thong bao + nut Thanh toan. */
  feeObligation: MyPlatformFeeObligation | null
  busy: boolean
  onOpen: () => void
  onChat: () => void
  onWithdraw: () => void
  onApplyFromInquiry: () => void
  /** Chap nhan/tu choi loi moi truc tiep (status INVITED) - them 2026-11-16, truoc do loi moi la 1 the rieng (InviteCard). */
  onAcceptInvite: () => void
  onDeclineInvite: () => void
  /** Chua co tai khoan ngan hang VERIFIED - khoa nut Ung tuyen/Nhan loi moi (BE chan, xem useBankLinked). */
  bankMissing: boolean
}

/** The 1 don ung tuyen - phong theo ApplicationRow (web): badge + chu thich, tieu de, meta, so tien
 *  "Ban nhan duoc", LifecycleTracker, thong bao doi gio/de xuat gia/cho phan hoi, hang nut hanh dong. */
function ApplicationCard({
  app, platformFeeRate, feeObligation, busy, bankMissing, onOpen, onChat, onWithdraw, onApplyFromInquiry, onAcceptInvite, onDeclineInvite,
}: ApplicationCardProps) {
  const dimmed = isApplicationDimmed(app)
  const badge = applicationStatusBadge(app)
  const hint = applicationMatchingHint(app)
  const step = applicationLifecycleStep(app)
  const payoutBase = app.agreedPriceAmount ?? app.taskBudgetAmount
  // Nut Goi ngoai the (2026-11-16, dong bo web): chi hien khi booking trong cua so cho phep goi (khop BE ChatCallService).
  const { startMovingLeadMinutes } = useTaskTimingParams()
  const callPhase = useCallStore((state) => state.phase)
  // Don trung qua "Chon nguoi nay" khong chuyen ACCEPTED (gia tri legacy, xem isAccepted()) - chi dua vao bookingStatus.
  const showCall = isCallWindowOpen(app.bookingStatus, app.taskScheduledAt, startMovingLeadMinutes)
  // Loi moi truc tiep dang cho chinh Tasker tra loi - chi khi viec con OPEN va chua co booking
  // (viec da giao/huy thi loi moi khong con y nghia du status chua kip doi) - khop openInvite cua
  // TaskerJobsPage.tsx (web).
  const openInvite = app.status === 'INVITED' && app.taskStatus === 'OPEN' && !app.hasBooking
  const inviteRemaining = openInvite ? formatInviteRemaining(app.expiresAt) : null

  const notices: { key: string, at: string, tone: 'warning' | 'info', text: string }[] = []
  if (app.status === 'TIME_CHANGED_NEEDS_RECONFIRM' && app.taskStatus === 'OPEN' && app.timeChangePending && app.timeChangedAt) {
    notices.push({
      key: 'time',
      at: app.timeChangedAt,
      tone: 'warning',
      text: `Người đăng việc thay đổi thời gian mong muốn sang ${app.taskScheduledAt ? formatWeekdayTime(app.taskScheduledAt) : 'giờ chưa xác định'}.`,
    })
  }
  // Poster tu choi de xuat gia (2026-11-06): moc that la luc don chuyen sang cho xac nhan (respondedAt).
  if (app.status === 'TIME_CHANGED_NEEDS_RECONFIRM' && app.taskStatus === 'OPEN' && app.priceRejectionPending && app.respondedAt) {
    notices.push({
      key: 'price-rejected',
      at: app.respondedAt,
      tone: 'warning',
      text: `Người đăng việc đã từ chối đề xuất giá của bạn. Nếu bạn vẫn nhận việc, giá chốt là ${formatBudget(app.taskBudgetAmount)} theo ngân sách đã đăng.`,
    })
  }
  if (app.pendingProposalAmount != null && app.pendingProposalProposedBy === 'POSTER' && app.pendingProposalAt) {
    notices.push({
      key: 'price',
      at: app.pendingProposalAt,
      tone: 'info',
      text: `Người đăng việc vừa đề xuất giá mới ${formatBudget(app.pendingProposalAmount)} cho việc này.`,
    })
  }
  notices.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
  // Viec DA nhan ma Poster vua de xuat doi gio lam viec, Tasker chua tra loi - cung dieu kien dua
  // viec vao tab "Can ban xu ly" (xem needsActionAll), chua co moc thoi gian that nen xep sau cac
  // thong bao co thoi gian. Khop ApplicationRow ben web (tin nhan chat thuong khong tinh).
  const rescheduleNotice = rescheduleNoticeText(app)
  const noticeLines = [...notices.map((n) => n.text), ...(rescheduleNotice ? [rescheduleNotice] : [])]

  const canWithdraw = (app.status === 'PENDING' || app.status === 'TIME_CHANGED_NEEDS_RECONFIRM') && app.taskStatus === 'OPEN'
  const canApply = app.status === 'INQUIRING' && app.taskStatus === 'OPEN'

  return (
    <Pressable style={[styles.card, dimmed && styles.cardDimmed]} onPress={onOpen}>
      <View style={styles.badgeRow}>
        {badge ? <Badge tone={badge.tone}>{badge.label}</Badge> : null}
        {app.taskStatus === 'REJECTED' ? <Badge tone="danger">Việc bị admin từ chối</Badge> : null}
        {hint ? <Badge tone="neutral">{hint}</Badge> : null}
        {app.taskUrgent && app.taskStatus === 'OPEN' ? <UrgentBadge /> : null}
      </View>

      <View style={styles.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.category}>{app.categoryName}</Text>
          <Text style={styles.title} numberOfLines={2}>{app.taskTitle}</Text>
        </View>
        <PayoutBlock base={payoutBase} feeRate={platformFeeRate} />
      </View>

      <View style={styles.meta}>
        <MetaItem icon="clock" text={app.taskScheduledAt ? formatWeekdayTime(app.taskScheduledAt) : 'Thời gian thoả thuận'} />
        <MetaItem icon="user" text={app.posterName ?? 'Người đăng việc'} />
        <MetaItem icon="map-pin" text={app.taskAddressText} />
        {app.distanceKm != null ? <MetaItem icon="navigation" text={`Cách ${formatDistance(app.distanceKm)}`} /> : null}
      </View>

      {step != null ? <LifecycleTracker current={step} compact /> : null}

      {/* message cua don do POSTER tao (loi moi truc tiep) la loi nhan cua NGUOI DANG, khong phai
          cua Tasker - doi nhan theo initiatedBy thay vi luon ghi "Lời nhắn của bạn" (sua 2026-11-16,
          truoc do man nay luon ghi sai la loi nhan cua Tasker ke ca voi don loai moi). */}
      {app.message ? (
        <Text style={styles.message}>
          {app.initiatedBy === 'POSTER'
            ? `Lời nhắn của ${app.posterName ?? 'người đăng việc'}: `
            : 'Lời nhắn của bạn: '}
          <Text style={styles.messageBody}>{app.message}</Text>
        </Text>
      ) : null}

      {/* Banner loi moi truc tiep dang cho tra loi - nut hanh dong that nam o hang nut duoi the. */}
      {openInvite ? (
        <Alert tone="info" title={`${app.posterName ?? 'Người đăng việc'} mời bạn nhận việc này.`}>
          {inviteRemaining
            ? `Bạn ${inviteRemaining} để phản hồi, sau đó lời mời tự hết hạn.`
            : 'Phản hồi sớm để không mất lượt - lời mời sẽ tự hết hạn.'}
        </Alert>
      ) : null}

      {noticeLines.length > 0 ? (
        <Alert
          tone={notices[0]?.tone ?? 'warning'}
          title={noticeLines.length > 1
            ? 'Có cập nhật từ người đăng'
            : (notices.length === 0 ? 'Đề xuất đổi giờ làm việc' : (notices[0].key === 'time' ? 'Đổi thời gian' : 'Đề xuất giá mới'))}
        >
          {noticeLines.join('\n')}
        </Alert>
      ) : null}

      {feeObligation ? (
        <Alert tone={feeObligation.status === 'OVERDUE' ? 'danger' : 'warning'} title={feeObligation.status === 'OVERDUE' ? 'Quá hạn nộp phí nền tảng' : 'Cần nộp phí nền tảng'}>
          {feeNoticeText(feeObligation)}
        </Alert>
      ) : null}

      <View style={styles.actions}>
        {/* Nhan tin + Goi dien chung 1 dong (yeu cau nguoi dung 2026-11-16); khong goi duoc thi nut nhan tin chiem ca dong. */}
        <View style={styles.actionRow}>
          <View style={styles.actionHalf}>
            <Button variant="secondary" onPress={onChat} icon={<Feather name="message-square" size={16} color={colors.brand} />}>
              {showCall ? 'Nhắn tin' : 'Nhắn người đăng'}
            </Button>
          </View>
          {showCall ? (
            <View style={styles.actionHalf}>
              <Button variant="secondary" disabled={callPhase !== 'idle'}
                onPress={() => void startCall(app.applicationId, app.posterName ?? 'Người đăng')}
                icon={<Feather name="phone" size={16} color={colors.brand} />}>
                Gọi điện
              </Button>
            </View>
          ) : null}
        </View>
        {feeObligation ? (
          <View style={styles.actionBtn}>
            <Button onPress={onOpen} icon={<Feather name="credit-card" size={16} color={colors.textOnBrand} />}>
              {`Thanh toán ${formatVnd(feeObligation.amount)}`}
            </Button>
          </View>
        ) : null}
        {openInvite ? (
          // Chap nhan loi moi CHI tao ung vien PENDING, Poster van phai bam "Chon nguoi nay" + chon
          // phuong thuc thanh toan moi thanh giao viec that (chot 2026-11-16) - nen noi "nhan loi
          // moi", tranh hua la da co viec (khop ApplicationRow ben web).
          <View style={styles.actionRow}>
            <View style={styles.actionHalf}>
              <Button onPress={onAcceptInvite} loading={busy} disabled={bankMissing}>Nhận lời mời</Button>
            </View>
            <View style={styles.actionHalf}>
              <Button variant="secondary" onPress={onDeclineInvite} disabled={busy}>Từ chối</Button>
            </View>
          </View>
        ) : null}
        {canApply ? (
          <View style={styles.actionBtn}>
            <Button onPress={onApplyFromInquiry} loading={busy} disabled={bankMissing}>Ứng tuyển</Button>
          </View>
        ) : null}
        {canWithdraw ? (
          <View style={styles.actionBtn}>
            <Button variant="danger" onPress={onWithdraw} loading={busy}>Rút ứng tuyển</Button>
          </View>
        ) : null}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgApp },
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
  countText: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.fontSize + 2, includeFontPadding: false, textAlignVertical: 'center', color: colors.textMuted },
  countTextAlert: { color: colors.textOnBrand },
  scrollContent: { flexGrow: 1 },
  listContainer: { paddingHorizontal: spacing.gutterMobile, paddingBottom: spacing.sp6, gap: spacing.sp3 },  searchBox: {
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
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp3 },
  category: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  title: { fontFamily: typography.fontSemibold, fontSize: typography.bodyLg.fontSize, color: colors.textTitle, lineHeight: typography.bodyLg.lineHeight },
  payout: { alignItems: 'flex-end', maxWidth: 130 },
  payoutLabel: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  payoutValue: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  payoutMuted: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  meta: { gap: spacing.sp2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  metaText: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody, flex: 1 },
  message: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  messageBody: { color: colors.textBody },
  actions: { gap: spacing.sp2, paddingTop: spacing.sp3, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  actionBtn: {},
  // Hang 2 nut ngang nhau (Nhan tin / Goi dien, hoac Nhan loi moi / Tu choi).
  actionRow: { flexDirection: 'row', gap: spacing.sp2 },
  actionHalf: { flex: 1 },
})
