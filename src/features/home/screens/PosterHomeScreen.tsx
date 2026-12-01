import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { getMyPostedTasks } from '../../../api/poster'
import type { PosterTaskResponse } from '../../../api/poster'
import { getMyProfile, listServiceCategories } from '../../../api/users'
import type { ProfileResponse, ServiceCategoryResponse } from '../../../api/users'
import { ApiError } from '../../../api/client'
import { Alert } from '../../../components/Alert'
import { ListRow, RowGroup } from '../../../components/ListRow'
import { SectionHeader } from '../../../components/SectionHeader'
import { useAuthStore } from '../../../stores/authStore'
import { colors, spacing } from '../../../theme/tokens'
import { FadeInView } from '../../../components/FadeInView'
import {
  CATEGORY_ICON_BY_NAME, formatBudget, formatWeekdayTime, lifecycleStepFor, needsActionSummary, posterNeedsAction,
  TASK_STATUS_LABEL, TASK_STATUS_TONE,
} from '../../poster/taskStatus'
import { CategoryLauncher } from '../components/CategoryLauncher'
import { HomeHero } from '../components/HomeHero'
import { InlineEmpty, PeopleStrip, SpotlightCard, WalletCard } from '../components/HomeSections'
import { RecentNotifications } from '../components/RecentNotifications'
import { ReputationCard } from '../components/ReputationCard'
import { greetingByHour } from '../greeting'
import { StatsSection } from '../stats/StatsSection'
import type { KpiStat } from '../stats/StatsSection'
import { ledgerFromTasks } from '../stats/statsLedger'
import { startCall } from '../../call/callManager'
import { isCallWindowOpen } from '../../call/callWindow'
import { useTaskTimingParams } from '../../../utils/taskTiming'

type Props = {
  navigation: NativeStackNavigationProp<any>
}

type IconName = Parameters<typeof ListRow>[0]['icon']

/**
 * Tab Tong quan cua Poster - doi ung PosterOverview cua OverviewPage.tsx (web), du cac khoi cot loi: so lieu nhanh,
 * "Can ban xu ly" (3 viec cu nhat), the viec da giao sap toi (kem tien trinh + nhan Tasker), the tien (da chi nam nay,
 * tien dang luu/da giai ngan - vi chua kha dung nen "—" nhu web), Thong ke, thong bao gan day, Tasker da thue.
 * Rieng mobile: o "Ban can sua gi hom nay?" va luoi 5 nhom dich vu (bam = mo Dang viec chon san nhom) kieu Grab,
 * Tasker da thue la dai avatar cuon ngang, keo de lam moi.
 */
export function PosterHomeScreen({ navigation }: Props) {
  const roles = useAuthStore((s) => s.session?.account.roles)
  const setActiveRole = useAuthStore((s) => s.setActiveRole)
  // Chi doi vai tro truc tiep duoc khi tai khoan co du ca 2 vai tro.
  const canSwitchRole = !!roles?.includes('poster') && !!roles.includes('tasker')

  const [tasks, setTasks] = useState<PosterTaskResponse[] | null>(null)
  const [profile, setProfile] = useState<ProfileResponse | null>(null)
  const [categories, setCategories] = useState<ServiceCategoryResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const [t, p, c] = await Promise.allSettled([getMyPostedTasks(), getMyProfile(), listServiceCategories()])
    if (t.status === 'fulfilled') {
      setTasks(t.value)
      setError('')
    } else {
      setError(t.reason instanceof ApiError ? t.reason.message : 'Không tải được dữ liệu tổng quan.')
    }
    if (p.status === 'fulfilled') setProfile(p.value)
    if (c.status === 'fulfilled') setCategories(c.value)
  }, [])

  // Tai lai moi lan quay ve tab (quy uoc chung cua app).
  useFocusEffect(useCallback(() => { void load().finally(() => setLoading(false)) }, [load]))

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    setRefreshKey((k) => k + 1)
    await load()
    setRefreshing(false)
  }, [load])

  const list = useMemo(() => tasks ?? [], [tasks])
  const matching = useMemo(() => list.filter((t) => t.status === 'OPEN'), [list])
  const assigned = useMemo(() => list.filter((t) => t.status === 'ASSIGNED'), [list])
  const needsActionAll = useMemo(() => list.filter(posterNeedsAction), [list])
  // Khop web: 3 viec can xu ly CU NHAT (cho lau nhat len dau).
  const needsActionTop = useMemo(
    () => [...needsActionAll].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()).slice(0, 3),
    [needsActionAll],
  )
  // The noi bat: viec da giao co gio hen gan nhat (khong gio hen xep cuoi) - khop web.
  // Moc mo khoa xuat phat - nut Goi o the viec noi bat chi hien khi trong cua so cho phep goi (2026-11-16, dong bo web).
  const { startMovingLeadMinutes } = useTaskTimingParams()
  const highlight = useMemo(() => [...assigned].sort((a, b) => {
    const at = a.scheduledAt ? new Date(a.scheduledAt).getTime() : Infinity
    const bt = b.scheduledAt ? new Date(b.scheduledAt).getTime() : Infinity
    return at - bt
  })[0] ?? null, [assigned])
  // Lich ngan duoi the noi bat (2026-11-09, yeu cau nguoi dung - thay cho khoi "Lich viec sap toi" o rail
  // MyTasksPage.tsx web): toi da 3 viec da giao TIEP THEO co gio hen trong tuong lai, bo viec dang noi bat.
  const upcomingAfterHighlight = useMemo(() => {
    const now = Date.now()
    return assigned
      .filter((t) => t.id !== highlight?.id && t.scheduledAt && new Date(t.scheduledAt).getTime() > now)
      .sort((a, b) => new Date(a.scheduledAt!).getTime() - new Date(b.scheduledAt!).getTime())
      .slice(0, 3)
  }, [assigned, highlight])

  const doneTasks = useMemo(() => list.filter((t) => t.status === 'COMPLETED' || t.status === 'CLOSED'), [list])
  const currentYear = new Date().getFullYear()
  // "Da chi nam nay": viec hoan tat co lan doi trang thai cuoi trong nam (updatedAt), lay gia chot, khong co thi ngan sach - khop web.
  const spentThisYear = useMemo(() => {
    const thisYear = doneTasks.filter((t) => new Date(t.updatedAt).getFullYear() === currentYear)
    return { amount: thisYear.reduce((sum, t) => sum + (t.finalAmount ?? t.budgetAmount ?? 0), 0), count: thisYear.length }
  }, [doneTasks, currentYear])
  // "Cho ban hoan tat thanh toan": tong tien cac viec ASSIGNED Tasker da bao xong, cho Poster nghiem thu - khop web.
  const awaitingPayment = useMemo(() => {
    const waiting = list.filter((t) => t.status === 'ASSIGNED' && t.awaitingCompletionConfirm)
    return { amount: waiting.reduce((sum, t) => sum + (t.finalAmount ?? t.budgetAmount ?? 0), 0), count: waiting.length }
  }, [list])
  // Tasker da thue: dem so viec hoan tat theo ten Tasker, lay 10 nguoi nhieu nhat (web lay 3, mobile cuon ngang nen hien nhieu hon).
  const rehireList = useMemo(() => {
    const counts = new Map<string, number>()
    for (const t of doneTasks) if (t.taskerName) counts.set(t.taskerName, (counts.get(t.taskerName) ?? 0) + 1)
    return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 10)
  }, [doneTasks])

  // Khoi "Thong ke": so tien suy ra tu Task THAT (xem stats/statsModel.ts), KPI la so dem viec - khop web OverviewPage.
  const ledger = useMemo(() => (tasks ? ledgerFromTasks(tasks) : null), [tasks])
  const kpis: KpiStat[] = [
    { label: 'Việc đã đăng', value: String(list.length) },
    { label: 'Đang chạy', value: String(assigned.length) },
    { label: 'Hoàn tất', value: String(doneTasks.length) },
    { label: 'Tỷ lệ hoàn tất', value: list.length > 0 ? `${Math.round((doneTasks.length / list.length) * 100)}%` : '—' },
  ]

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color={colors.brand} /></View>
  }

  const highlightAmount = highlight ? (highlight.finalAmount ?? highlight.budgetAmount) : null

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
        roleLabel="Đăng việc"
        onRolePress={canSwitchRole ? () => setActiveRole('tasker') : undefined}
        entry={{ placeholder: 'Bạn cần sửa gì hôm nay?', icon: 'tool', onSubmit: (text) => navigation.navigate('PosterPostTask', text ? { title: text } : undefined) }}
        stats={[
          { label: 'Đang ghép\nviệc', value: matching.length, onPress: () => navigation.navigate('PosterMyTasks') },
          { label: 'Cần bạn\nxử lý', value: needsActionAll.length, alert: true, onPress: () => navigation.navigate('PosterMyTasks') },
          { label: 'Đã giao', value: assigned.length, onPress: () => navigation.navigate('PosterMyTasks') },
        ]}
      />

      {/* Than trang xuat hien mem sau hero mot nhip (80ms, tran stagger DS); hero khong animate vi truot xuong se lo dai nen giay duoi thanh trang thai - xem FadeInView.tsx. */}
      <FadeInView style={styles.body} delay={80}>
        {error ? <Alert tone="danger" title="Không tải được dữ liệu">{error}</Alert> : null}

        {categories.length > 0 ? (
          <>
            <SectionHeader title="Bạn cần dịch vụ gì?" />
            <CategoryLauncher categories={categories} onPick={(categoryId) => navigation.navigate('PosterPostTask', { categoryId })} />
          </>
        ) : null}

        <SectionHeader
          title="Cần bạn xử lý"
          actionLabel={needsActionAll.length > 0 ? 'Mở Việc của tôi' : undefined}
          onActionPress={() => navigation.navigate('PosterMyTasks')}
        />
        {needsActionTop.length === 0 ? (
          tasks ? <InlineEmpty icon="check-circle" title="Không có gì cần xử lý ngay" message="Mọi việc đang ổn, quay lại sau nhé." /> : null
        ) : (
          <RowGroup>
            {needsActionTop.map((t, i, arr) => (
              <ListRow
                key={t.id}
                icon={(CATEGORY_ICON_BY_NAME[t.categoryName] ?? 'tool') as IconName}
                tone="warning"
                title={t.title}
                subtitle={needsActionSummary(t).message}
                subtitleLines={3}
                meta={t.categoryName}
                last={i === arr.length - 1}
                onPress={() => navigation.navigate('PosterTaskDetail', { taskId: t.id })}
              />
            ))}
          </RowGroup>
        )}

        <SectionHeader
          title="Việc đã giao sắp tới"
          actionLabel={assigned.length > 1 ? `Xem cả ${assigned.length} việc` : undefined}
          onActionPress={() => navigation.navigate('PosterMyTasks')}
        />
        {highlight ? (
          <SpotlightCard
            badge={{ label: TASK_STATUS_LABEL[highlight.status], tone: TASK_STATUS_TONE[highlight.status] }}
            title={highlight.title}
            meta={[
              { icon: (CATEGORY_ICON_BY_NAME[highlight.categoryName] ?? 'tool') as NonNullable<IconName>, text: highlight.categoryName },
              { icon: 'clock', text: highlight.scheduledAt ? formatWeekdayTime(highlight.scheduledAt) : 'Chưa xác định' },
              ...(highlight.taskerName ? [{ icon: 'user' as const, text: highlight.taskerName }] : []),
            ]}
            moneyLabel={highlight.finalAmount != null ? 'Chi phí đã chốt' : highlight.budgetAmount != null ? 'Ngân sách ban đầu' : 'Ngân sách'}
            moneyValue={highlightAmount != null ? formatBudget(highlightAmount) : null}
            moneyFallback="Thoả thuận"
            lifecycleStep={lifecycleStepFor(highlight.status, highlight.awaitingCompletionConfirm)}
            onPress={() => navigation.navigate('PosterTaskDetail', { taskId: highlight.id })}
            actions={[
              // PosterTaskResponse khong co bookingStatus: viec ASSIGNED chua bao xong coi nhu booking CONFIRMED tro di.
              ...(highlight.winningApplicationId && highlight.status === 'ASSIGNED' && !highlight.awaitingCompletionConfirm
                && isCallWindowOpen('CONFIRMED', highlight.scheduledAt, startMovingLeadMinutes) ? [{
                label: 'Gọi',
                icon: 'phone' as const,
                onPress: () => { if (highlight.winningApplicationId) void startCall(highlight.winningApplicationId, highlight.taskerName ?? 'Tasker') },
              }] : []),
              ...(highlight.winningApplicationId ? [{
                label: 'Nhắn tin',
                icon: 'message-square' as const,
                primary: true,
                onPress: () => navigation.navigate('ChatDetail', { applicationId: highlight.winningApplicationId, counterpartName: highlight.taskerName ?? undefined }),
              }] : []),
            ]}
          />
        ) : tasks ? (
          <InlineEmpty icon="briefcase" title="Chưa có việc nào đang chạy" message="Khi bạn chọn Tasker cho một việc, việc đó sẽ hiện ở đây để bạn theo dõi." />
        ) : null}
        {upcomingAfterHighlight.length > 0 ? (
          <RowGroup>
            {upcomingAfterHighlight.map((t, i, arr) => (
              <ListRow
                key={t.id}
                icon="calendar"
                tone="brand"
                title={t.title}
                subtitle={t.taskerName ? `${formatWeekdayTime(t.scheduledAt!)} · ${t.taskerName}` : formatWeekdayTime(t.scheduledAt!)}
                last={i === arr.length - 1}
                onPress={() => navigation.navigate('PosterTaskDetail', { taskId: t.id })}
              />
            ))}
          </RowGroup>
        ) : null}

        <SectionHeader title="Chi tiêu" />
        <WalletCard
          icon="credit-card"
          title={`Đã chi năm ${currentYear}`}
          amount={spentThisYear.count > 0 ? formatBudget(spentThisYear.amount) : '—'}
          caption={spentThisYear.count > 0 ? `${spentThisYear.count} việc đã thanh toán` : 'Chưa có việc nào hoàn tất trong năm nay.'}
          rows={[
            { label: 'Đang lưu trên hệ thống', value: '—' },
            {
              label: awaitingPayment.count > 0 ? `Chờ bạn hoàn tất thanh toán (${awaitingPayment.count} việc)` : 'Chờ bạn hoàn tất thanh toán',
              value: tasks ? formatBudget(awaitingPayment.amount) : '—',
            },
          ]}
        />

        <StatsSection role="poster" ledger={ledger} kpiLabel="Việc đã đăng" kpis={kpis} />

        {/* Uy tin cua ban voi Tasker (2026-12-01, khop web cot phai Tong quan) - mobile 1 cot nen dat sau Thong ke. */}
        <ReputationCard role="poster" refreshKey={refreshKey} onOpenPublicProfile={() => navigation.navigate('Profile', { tab: 'public', at: Date.now() })} />

        <RecentNotifications refreshKey={refreshKey} />

        <SectionHeader title="Tasker bạn đã thuê" />
        {rehireList.length > 0
          ? <PeopleStrip people={rehireList.map((p) => ({ name: p.name, caption: `${p.count} việc hoàn tất` }))} />
          : <InlineEmpty icon="users" title="Chưa có Tasker nào" message="Chưa có việc nào hoàn tất để gợi ý mời lại." />}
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
