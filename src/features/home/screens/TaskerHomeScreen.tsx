import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { browseOpenTasks, getMyApplications, getMyEarnings } from '../../../api/tasks'
import type { EarningLedgerEntry, MyApplicationResponse, TaskFeedItemResponse } from '../../../api/tasks'
import { getOverviewSummary } from '../../../api/payment'
import type { OverviewSummary } from '../../../api/payment'
import { getMyPlatformFeeObligations } from '../../../api/booking'
import type { MyPlatformFeeObligation } from '../../../api/booking'
import { formatVnd } from '../../tasker/applicationStatus'
import { getSystemParameters } from '../../../api/systemParameters'
import { getMyProfile } from '../../../api/users'
import type { KycStatus, ProfileResponse } from '../../../api/users'
import { ApiError } from '../../../api/client'
import { Alert } from '../../../components/Alert'
import { Button } from '../../../components/Button'
import { ListRow, RowGroup } from '../../../components/ListRow'
import { SectionHeader } from '../../../components/SectionHeader'
import { useAuthStore } from '../../../stores/authStore'
import { colors, spacing } from '../../../theme/tokens'
import { FadeInView } from '../../../components/FadeInView'
import { formatDistance } from '../../../utils/distance'
import { CATEGORY_ICON_BY_NAME } from '../../poster/taskStatus'
import {
  applicationLifecycleStep, applicationStatusBadge, feeObligationOf, formatBudget, formatWeekdayTime, isAccepted, isDone, isMatching,
  needsTaskerAction, rescheduleNoticeText,
} from '../../tasker/applicationStatus'
import { FeedCarousel } from '../components/FeedCarousel'
import { HomeHero } from '../components/HomeHero'
import { InlineEmpty, SpotlightCard, WalletCard } from '../components/HomeSections'
import { RecentNotifications } from '../components/RecentNotifications'
import { ReputationCard } from '../components/ReputationCard'
import { greetingByHour } from '../greeting'
import { StatsSection } from '../stats/StatsSection'
import type { KpiStat } from '../stats/StatsSection'
import { ledgerFromApplications } from '../stats/statsLedger'
import { startCall } from '../../call/callManager'
import { isCallWindowOpen } from '../../call/callWindow'
import { useTaskTimingParams } from '../../../utils/taskTiming'

type Props = {
  navigation: NativeStackNavigationProp<any>
}

type IconName = Parameters<typeof ListRow>[0]['icon']

const FEED_PREVIEW = 6

/** Thong diep KYC chua xong - khop TaskerOverview (web). */
function kycReason(status: KycStatus): string {
  if (status === 'VERIFYING') return 'Hồ sơ của bạn đang chờ duyệt (thường trong 24 giờ). Bạn chưa thể ứng tuyển việc cho tới khi được duyệt.'
  if (status === 'REJECTED') return 'Hồ sơ xác minh danh tính bị từ chối. Nộp lại để có thể ứng tuyển việc.'
  return 'Bạn cần xác minh danh tính (KYC) trước khi ứng tuyển việc.'
}

/** Don co de xuat gia moi tu Poster dang cho Tasker tra loi - web dua vao "Can ban xu ly" cua Tong quan. */
function hasPosterPriceProposal(a: MyApplicationResponse): boolean {
  return a.pendingProposalAmount != null && a.pendingProposalProposedBy === 'POSTER'
}

/** Dong mo ta + tone cho 1 viec can Tasker xu ly (doi gio / de xuat doi gio / de xuat gia) - copy khop web. */
function actionCopy(a: MyApplicationResponse, fee: MyPlatformFeeObligation | null): { text: string, tone: 'warning' | 'money', icon: NonNullable<IconName> } {
  // Viec tra tien mat con no phi nen tang (2026-11-08) - khop dong tuong ung o TaskerOverview (web).
  if (fee && !needsTaskerAction(a)) {
    return {
      text: fee.status === 'OVERDUE'
        ? `Đã quá hạn nộp phí nền tảng ${formatVnd(fee.amount)}, bạn sẽ không nhận được việc mới cho đến khi nộp xong.`
        : `Cần nộp phí nền tảng ${formatVnd(fee.amount)} trước ${new Date(fee.dueAt).toLocaleString('vi-VN')}.`,
      tone: 'warning',
      icon: 'credit-card',
    }
  }
  const reschedule = rescheduleNoticeText(a)
  if (reschedule) return { text: reschedule, tone: 'warning', icon: 'calendar' }
  if (needsTaskerAction(a) && a.priceRejectionPending && !a.timeChangePending) {
    return { text: 'Người đăng việc đã từ chối đề xuất giá của bạn, hãy xác nhận vẫn nhận việc.', tone: 'warning', icon: 'dollar-sign' }
  }
  if (needsTaskerAction(a)) {
    return { text: `Người đăng việc đổi giờ hẹn sang ${a.taskScheduledAt ? formatWeekdayTime(a.taskScheduledAt) : 'giờ chưa xác định'}.`, tone: 'warning', icon: 'calendar' }
  }
  return { text: `Người đăng việc vừa đề xuất giá mới ${formatBudget(a.pendingProposalAmount)} cho việc này.`, tone: 'money', icon: 'dollar-sign' }
}

/** Moc thoi gian phat sinh viec can xu ly - de sap cu nhat len dau (khop web). */
function triggeredAt(a: MyApplicationResponse, fee: MyPlatformFeeObligation | null): number {
  // Viec no phi nen tang: moc la han nop - gan han hien truoc (khop web).
  if (fee && !needsTaskerAction(a)) return new Date(fee.dueAt).getTime()
  const iso = hasPosterPriceProposal(a) && !needsTaskerAction(a) ? (a.pendingProposalAt ?? a.createdAt) : (a.timeChangedAt ?? a.respondedAt ?? a.createdAt)
  return new Date(iso).getTime()
}

/**
 * Tab Tong quan cua Tasker - doi ung TaskerOverview cua OverviewPage.tsx (web), du cac khoi cot loi: nhac KYC dau
 * trang, so lieu nhanh, "Can ban xu ly" (doi gio / de xuat gia, 3 viec cu nhat), the viec da nhan sap toi (tien thuc
 * nhan sau phi, tien trinh, nhan nguoi dang), the vi (tien dang giu / co the rut - vi chua kha dung nen "—" nhu web),
 * Thong ke, viec moi phu hop, thong bao gan day. Rieng mobile: o "Tim viec quanh ban", dau tich da xac minh canh ten,
 * viec moi la dai the cuon ngang, loi tat ho so nghe.
 */
export function TaskerHomeScreen({ navigation }: Props) {
  const roles = useAuthStore((s) => s.session?.account.roles)
  const setActiveRole = useAuthStore((s) => s.setActiveRole)
  // Chi doi vai tro truc tiep duoc khi tai khoan co du ca 2 vai tro.
  const canSwitchRole = !!roles?.includes('poster') && !!roles.includes('tasker')

  const [apps, setApps] = useState<MyApplicationResponse[] | null>(null)
  const [feed, setFeed] = useState<TaskFeedItemResponse[] | null>(null)
  const [profile, setProfile] = useState<ProfileResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [error, setError] = useState('')
  const [feeRate, setFeeRate] = useState<number | null>(null)
  const [feeRateFailed, setFeeRateFailed] = useState(false)
  // So thu nhap that (chi tra tu dong ve ngan hang) cho the tien - null = chua tai/loi, the hien "—".
  const [earnings, setEarnings] = useState<EarningLedgerEntry[] | null>(null)
  // Tien dang tam giu cho Tasker (GET /payment/overview) - null = chua tai/loi, the hien "—".
  const [overview, setOverview] = useState<OverviewSummary | null>(null)
  // Nghia vu phi nen tang chua nop (luong tra tien mat) - viec con no thuoc "Can ban xu ly" (2026-11-08, dong bo web).
  const [feeObligations, setFeeObligations] = useState<MyPlatformFeeObligation[]>([])

  const load = useCallback(async () => {
    const [a, p, f, fd, e, ov, fo] = await Promise.allSettled([getMyApplications(), getMyProfile(), getSystemParameters(), browseOpenTasks(), getMyEarnings(), getOverviewSummary(), getMyPlatformFeeObligations()])
    if (fo.status === 'fulfilled') setFeeObligations(fo.value)
    if (e.status === 'fulfilled') setEarnings(e.value)
    if (ov.status === 'fulfilled') setOverview(ov.value)
    if (a.status === 'fulfilled') {
      setApps(a.value)
      setError('')
    } else {
      setError(a.reason instanceof ApiError ? a.reason.message : 'Không tải được dữ liệu tổng quan.')
    }
    if (p.status === 'fulfilled') setProfile(p.value)
    if (f.status === 'fulfilled') { setFeeRate(f.value.platformFeeRate); setFeeRateFailed(false) } else setFeeRateFailed(true)
    // Feed hong khong chan trang - chi an khoi "Viec moi phu hop".
    if (fd.status === 'fulfilled') setFeed(fd.value)
  }, [])

  // Tai lai moi lan quay ve tab (quy uoc chung cua app).
  useFocusEffect(useCallback(() => { void load().finally(() => setLoading(false)) }, [load]))

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    setRefreshKey((k) => k + 1)
    await load()
    setRefreshing(false)
  }, [load])

  const list = useMemo(() => apps ?? [], [apps])
  const matching = useMemo(() => list.filter(isMatching), [list])
  const ongoing = useMemo(() => list.filter((a) => isAccepted(a) && !isDone(a)), [list])
  const needsActionAll = useMemo(
    () => list.filter((a) => needsTaskerAction(a) || hasPosterPriceProposal(a) || feeObligationOf(a, feeObligations) != null),
    [list, feeObligations],
  )
  const needsActionTop = useMemo(
    () => [...needsActionAll].sort((x, y) => triggeredAt(x, feeObligationOf(x, feeObligations)) - triggeredAt(y, feeObligationOf(y, feeObligations))).slice(0, 3),
    [needsActionAll, feeObligations],
  )
  // The noi bat: don da co booking, viec dang ASSIGNED, gio hen gan nhat - khop web.
  const activeApps = useMemo(() => list.filter((a) => a.hasBooking && a.taskStatus === 'ASSIGNED'), [list])
  // Moc mo khoa xuat phat - nut Goi o the viec noi bat chi hien khi trong cua so cho phep goi (2026-11-16, dong bo web).
  const { startMovingLeadMinutes } = useTaskTimingParams()
  const highlight = useMemo(() => [...activeApps].sort((x, y) => {
    const xt = x.taskScheduledAt ? new Date(x.taskScheduledAt).getTime() : Infinity
    const yt = y.taskScheduledAt ? new Date(y.taskScheduledAt).getTime() : Infinity
    return xt - yt
  })[0] ?? null, [activeApps])

  // Khoi "Thong ke": so tien suy ra tu don THAT da co booking (xem stats/statsModel.ts) - khop web OverviewPage.
  const ledger = useMemo(() => (apps ? ledgerFromApplications(apps, feeRate) : null), [apps, feeRate])
  const bookedCount = useMemo(() => list.filter((a) => a.hasBooking).length, [list])
  const doneCount = useMemo(() => list.filter((a) => a.hasBooking && isDone(a)).length, [list])
  // Tong thu nhap thang hien tai tu so thu nhap - cung cach tinh voi the tong cua TaskerEarningsScreen / ThuNhapPage web.
  const earningsMonth = useMemo(() => {
    if (!earnings) return null
    const now = new Date()
    const month = earnings.filter((r) => {
      const d = new Date(r.createdAt)
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
    })
    return { total: month.reduce((acc, r) => acc + r.amount, 0), count: month.length }
  }, [earnings])
  const kpis: KpiStat[] = [
    { label: 'Việc đã nhận', value: String(bookedCount) },
    { label: 'Đang chạy', value: String(activeApps.length) },
    { label: 'Hoàn tất', value: String(doneCount) },
    { label: 'Tỷ lệ hoàn tất', value: bookedCount > 0 ? `${Math.round((doneCount / bookedCount) * 100)}%` : '—' },
  ]

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color={colors.brand} /></View>
  }

  const kycStatus = profile?.kycStatus ?? null
  const payoutBase = highlight ? (highlight.agreedPriceAmount ?? highlight.taskBudgetAmount) : null
  const highlightBadge = highlight ? applicationStatusBadge(highlight) : null

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} colors={[colors.brand]} tintColor={colors.brand} />}
    >
      <HomeHero
        greeting={greetingByHour()}
        name={profile?.fullName ?? 'bạn'}
        avatarUrl={profile?.avatarUrl}
        verified={kycStatus === 'VERIFIED'}
        roleLabel="Nhận việc"
        onRolePress={canSwitchRole ? () => setActiveRole('poster') : undefined}
        entry={{ placeholder: 'Tìm việc quanh bạn…', icon: 'search', onSubmit: (text) => navigation.navigate('TaskerFeed', { q: text }) }}
        stats={[
          { label: 'Đang ghép\nviệc', value: matching.length, onPress: () => navigation.navigate('TaskerMyJobs') },
          { label: 'Cần bạn\nxử lý', value: needsActionAll.length, alert: true, onPress: () => navigation.navigate('TaskerMyJobs') },
          { label: 'Đã nhận', value: ongoing.length, onPress: () => navigation.navigate('TaskerMyJobs') },
        ]}
      />

      {/* Than trang xuat hien mem sau hero mot nhip (80ms, tran stagger DS); hero khong animate vi truot xuong se lo dai nen giay duoi thanh trang thai - xem FadeInView.tsx. */}
      <FadeInView style={styles.body} delay={80}>
        {error ? <Alert tone="danger" title="Không tải được dữ liệu">{error}</Alert> : null}

        {kycStatus && kycStatus !== 'VERIFIED' ? (
          <Alert
            tone={kycStatus === 'REJECTED' ? 'danger' : 'warning'}
            title={kycStatus === 'VERIFYING' ? 'Đang chờ duyệt danh tính' : 'Chưa xác minh danh tính'}
            footer={(
              <Button variant="secondary" onPress={() => navigation.navigate('TaskerKyc')}>
                {kycStatus === 'VERIFYING' || kycStatus === 'REJECTED' ? 'Xem hồ sơ xác minh' : 'Đến xác minh'}
              </Button>
            )}
          >
            {kycReason(kycStatus)}
          </Alert>
        ) : null}

        <SectionHeader
          title="Cần bạn xử lý"
          actionLabel={needsActionAll.length > 0 ? 'Mở Việc của tôi' : undefined}
          onActionPress={() => navigation.navigate('TaskerMyJobs')}
        />
        {needsActionTop.length === 0 ? (
          apps ? <InlineEmpty icon="check-circle" title="Không có gì cần xử lý ngay" message="Mọi việc đang ổn, quay lại sau nhé." /> : null
        ) : (
          <RowGroup>
            {needsActionTop.map((a, i, arr) => {
              const copy = actionCopy(a, feeObligationOf(a, feeObligations))
              return (
                <ListRow
                  key={a.applicationId}
                  icon={copy.icon}
                  tone={copy.tone}
                  title={a.taskTitle}
                  subtitle={copy.text}
                  subtitleLines={3}
                  meta={a.categoryName}
                  last={i === arr.length - 1}
                  onPress={() => navigation.navigate('TaskerMyJobDetail', { applicationId: a.applicationId })}
                />
              )
            })}
          </RowGroup>
        )}

        <SectionHeader
          title="Việc đã nhận sắp tới"
          actionLabel={activeApps.length > 1 ? `Xem cả ${activeApps.length} việc` : undefined}
          onActionPress={() => navigation.navigate('TaskerMyJobs')}
        />
        {highlight ? (
          <SpotlightCard
            badge={highlightBadge}
            title={highlight.taskTitle}
            meta={[
              { icon: (CATEGORY_ICON_BY_NAME[highlight.categoryName] ?? 'tool') as NonNullable<IconName>, text: highlight.categoryName },
              { icon: 'clock', text: highlight.taskScheduledAt ? formatWeekdayTime(highlight.taskScheduledAt) : 'Thời gian thoả thuận' },
              { icon: 'user', text: highlight.posterName ?? 'Người đăng việc' },
              ...(highlight.distanceKm != null ? [{ icon: 'map-pin' as const, text: `Cách ${formatDistance(highlight.distanceKm)}` }] : []),
            ]}
            // Tien thuc nhan = gia chot (hoac ngan sach) tru phi nen tang; chua lay duoc phi thi hien so goc voi nhan "Ngan sach" - khop web.
            moneyLabel={payoutBase != null && feeRate == null ? 'Ngân sách' : 'Bạn nhận được'}
            moneyValue={payoutBase != null ? formatBudget(feeRate != null ? Math.round(payoutBase * (1 - feeRate)) : payoutBase) : null}
            moneyFallback="Chưa chốt giá"
            lifecycleStep={applicationLifecycleStep(highlight)}
            note={highlight.message ? `Lời nhắn của bạn: ${highlight.message}` : null}
            onPress={() => navigation.navigate('TaskerMyJobDetail', { applicationId: highlight.applicationId })}
            actions={[
              // Don trung qua "Chon nguoi nay" khong chuyen ACCEPTED (gia tri legacy, xem isAccepted()) - chi dua vao bookingStatus.
              ...(isCallWindowOpen(highlight.bookingStatus, highlight.taskScheduledAt, startMovingLeadMinutes) ? [{
                label: 'Gọi',
                icon: 'phone' as const,
                onPress: () => void startCall(highlight.applicationId, highlight.posterName ?? 'Người đăng'),
              }] : []),
              {
                label: 'Nhắn tin',
                icon: 'message-square',
                primary: true,
                onPress: () => navigation.navigate('ChatDetail', { applicationId: highlight.applicationId, counterpartName: highlight.posterName ?? undefined }),
              },
            ]}
          />
        ) : apps ? (
          <InlineEmpty icon="briefcase" title="Bạn chưa có việc đang nhận" message="Khi một việc được giao cho bạn, việc đó sẽ hiện ở đây." />
        ) : null}

        {feed ? (
          <>
            <SectionHeader title="Việc mới phù hợp với bạn" actionLabel="Xem tất cả" onActionPress={() => navigation.navigate('TaskerFeed')} />
            {feed.length > 0 ? (
              <FeedCarousel
                jobs={feed.slice(0, FEED_PREVIEW)}
                onOpen={(taskId) => navigation.navigate('TaskerJobDetail', { taskId })}
                onSeeAll={() => navigation.navigate('TaskerFeed')}
              />
            ) : (
              <InlineEmpty icon="search" title="Chưa có việc mới gần bạn" message="Quay lại sau hoặc mở rộng tìm kiếm trong tab Tìm việc." />
            )}
          </>
        ) : null}

        {/* 1 the tien gop giong Poster ("Chi tieu"): so lon = thu nhap thang nay, dong phu = tien he thong dang giu cho Tasker +
            so viec da hoan tat. Khong dung tu "rut tien": tien cong tu chuyen ve ngan hang khi nguoi dang nghiem thu, chi tiet o
            TaskerEarningsScreen (bam "Xem chi tiet"). */}
        <SectionHeader title="Thu nhập" actionLabel="Xem chi tiết" onActionPress={() => navigation.navigate('TaskerEarnings')} />
        <WalletCard
          icon="dollar-sign"
          title={`Thu nhập tháng ${new Date().getMonth() + 1}`}
          amount={earningsMonth ? formatVnd(earningsMonth.total) : '—'}
          caption={earningsMonth ? `${earningsMonth.count} việc đến ${new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}` : undefined}
          rows={[
            { label: 'Hệ thống đang giữ cho bạn (sau phí)', value: overview ? formatVnd(overview.heldAsTasker) : '—' },
            { label: 'Việc đã hoàn tất', value: apps ? String(doneCount) : '—' },
          ]}
        />

        <StatsSection
          role="tasker" ledger={ledger} kpiLabel="Việc đã nhận" kpis={kpis}
          amountNote={feeRateFailed ? 'Chưa lấy được phí nền tảng, số tiền hiển thị chưa trừ phí.' : undefined}
        />

        {/* Uy tin cua ban (2026-12-01, khop web cot phai Tong quan) - mobile 1 cot nen dat sau Thong ke, truoc Thong bao. */}
        <ReputationCard role="tasker" refreshKey={refreshKey} onOpenPublicProfile={() => navigation.navigate('Profile', { tab: 'public', at: Date.now() })} />

        {/* Trang thai nhan viec chi con o tab Ho so (bo khoi Tong quan 2026-11-15 theo yeu cau nguoi dung). */}
        <RecentNotifications refreshKey={refreshKey} />

        <SectionHeader title="Hồ sơ nghề" />
        <RowGroup>
          <ListRow
            icon="shield"
            tone={kycStatus === 'VERIFIED' ? 'brand' : 'warning'}
            title="Xác thực danh tính"
            subtitle={kycStatus === 'VERIFIED' ? 'Danh tính của bạn đã được xác minh.' : 'Cần xác minh trước khi ứng tuyển việc'}
            onPress={() => navigation.navigate('TaskerKyc')}
          />
          <ListRow icon="award" title="Kỹ năng & chứng chỉ" subtitle="Nhóm dịch vụ và chứng chỉ của bạn" onPress={() => navigation.navigate('TaskerSkills')} />
          <ListRow icon="credit-card" title="Thu nhập" subtitle="Cần một tài khoản ngân hàng đã xác minh để ứng tuyển" last onPress={() => navigation.navigate('TaskerEarnings')} />
        </RowGroup>
      </FadeInView>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgApp },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgApp },
  content: { paddingBottom: spacing.sp10 },
  body: { padding: spacing.gutterMobile, gap: spacing.sp4 },
})
