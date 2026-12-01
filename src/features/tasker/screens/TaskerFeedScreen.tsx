import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, Image, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { useFocusEffect } from '@react-navigation/native'
import type { NotificationType } from '../../../api/notifications'
import { useNotificationRefresh } from '../../../hooks/useNotificationRefresh'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { Feather } from '@expo/vector-icons'
import { browseOpenTasks, getMyApplications } from '../../../api/tasks'
import type { TaskFeedItemResponse } from '../../../api/tasks'
import { getMyProfile, getMySkills, listServiceCategories } from '../../../api/users'
import type { KycStatus, ServiceCategoryResponse, TaskerSkillResponse } from '../../../api/users'
import { ApiError } from '../../../api/client'
import { Alert } from '../../../components/Alert'
import { Badge } from '../../../components/Badge'
import { UrgentBadge } from '../../../components/UrgentBadge'
import { Button } from '../../../components/Button'
import { EmptyState } from '../../../components/EmptyState'
import { SheetSelect } from '../../../components/SheetSelect'
import type { SheetOption } from '../../../components/SheetSelect'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { formatDistance } from '../../../utils/distance'
import { CATEGORY_ICON_BY_NAME } from '../../poster/taskStatus'
import { formatBudget, formatWeekdayTime } from '../applicationStatus'

type Props = {
  navigation: NativeStackNavigationProp<any>
  route: { params?: { q?: string } }
}

type SortMode = 'newest' | 'nearest' | 'pay'

const RADIUS_OPTIONS_KM = [2, 5, 10, 20, 50]
const RADIUS_SELECT_OPTIONS: SheetOption<string>[] = [
  { value: 'all', label: 'Mọi khoảng cách' },
  ...RADIUS_OPTIONS_KM.map((km) => ({ value: String(km), label: `${km} km` })),
]

/** Thong diep KYC chua xong, khop TaskerFeedPage.tsx (web): xem duoc feed nhung chua ung tuyen duoc. */
function kycNotice(status: KycStatus): string {
  if (status === 'VERIFYING') return 'Hồ sơ của bạn đang chờ duyệt (thường trong 24 giờ). Bạn xem được toàn bộ danh sách, nhưng chưa thể ứng tuyển.'
  if (status === 'REJECTED') return 'Hồ sơ xác minh danh tính bị từ chối. Nộp lại để có thể ứng tuyển việc.'
  return 'Bạn cần xác minh danh tính (KYC) trước khi ứng tuyển việc.'
}

/**
 * Tab "Tim viec" cua Tasker - tuong ung TaskerFeedPage.tsx (web, UC10 phan duyet viec): loc tu khoa + danh muc + ban kinh
 * (chi khi co distanceKm tu dia chi ho so), sap Moi nhat/Gan nhat/Tra cao, danh dau "Can chung chi" cho nhom chua co ky
 * nang VERIFIED, nhac "Ban tung ung tuyen viec nay". Khong hien so nguoi ung tuyen (giong web, tang bao mat).
 */
// Loai push lam doi dieu kien nhan viec (KYC/chung chi duoc duyet hoac bi tu choi) - xem useNotificationRefresh.
const FEED_REFRESH_TYPES = new Set<NotificationType>([
  'KYC_APPROVED', 'KYC_REJECTED', 'CERTIFICATION_APPROVED', 'CERTIFICATION_REJECTED',
])

export function TaskerFeedScreen({ navigation, route }: Props) {
  const [jobs, setJobs] = useState<TaskFeedItemResponse[] | null>(null)
  const [categories, setCategories] = useState<ServiceCategoryResponse[]>([])
  const [skills, setSkills] = useState<TaskerSkillResponse[] | null>(null)
  const [kycStatus, setKycStatus] = useState<KycStatus | null>(null)
  const [withdrawnTaskIds, setWithdrawnTaskIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const [q, setQ] = useState('')
  const [categoryId, setCategoryId] = useState('all')
  const [sort, setSort] = useState<SortMode>('newest')
  const [radius, setRadius] = useState('all')

  // Tu khoa go tu o "Tim viec quanh ban" o Tong quan: moi lan dieu huong toi tab voi q moi thi ap vao o tim kiem.
  const incomingQ = route.params?.q
  useEffect(() => {
    if (incomingQ !== undefined) setQ(incomingQ)
  }, [incomingQ])

  const load = useCallback(async () => {
    const [feed, cats, mySkills, profile, apps] = await Promise.allSettled([
      browseOpenTasks(), listServiceCategories(), getMySkills(), getMyProfile(), getMyApplications(),
    ])
    if (feed.status === 'fulfilled') {
      setJobs(feed.value)
      setError('')
    } else {
      setError(feed.reason instanceof ApiError ? feed.reason.message : 'Không tải được danh sách công việc.')
    }
    // Phan phu hong khong chan feed - chi mat tinh nang tuong ung (giong web).
    if (cats.status === 'fulfilled') setCategories(cats.value)
    if (mySkills.status === 'fulfilled') setSkills(mySkills.value)
    if (profile.status === 'fulfilled') setKycStatus(profile.value.kycStatus)
    if (apps.status === 'fulfilled') {
      const latestByTask = new Map<string, (typeof apps.value)[number]>()
      for (const a of apps.value) {
        const latest = latestByTask.get(a.taskId)
        if (!latest || new Date(a.createdAt).getTime() > new Date(latest.createdAt).getTime()) latestByTask.set(a.taskId, a)
      }
      setWithdrawnTaskIds(new Set([...latestByTask].filter(([, a]) => a.status === 'WITHDRAWN').map(([id]) => id)))
    }
  }, [])

  // Tai lai moi lan quay lai tab (vd sau khi ung tuyen xong o man chi tiet).
  useFocusEffect(useCallback(() => { void load().finally(() => setLoading(false)) }, [load]))

  // Dieu kien nhan viec doi luc Tasker dang mo san Tim viec (WebSocket) - tai lai de the khoa/mo khoa cap nhat ngay (2026-10-28).
  useNotificationRefresh(FEED_REFRESH_TYPES, () => { void load() })

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }, [load])

  const hasProfileLocation = useMemo(() => (jobs ?? []).some((j) => j.distanceKm != null), [jobs])
  const radiusKm = hasProfileLocation && radius !== 'all' ? Number(radius) : null
  const verifiedCategoryIds = useMemo(
    () => new Set((skills ?? []).filter((s) => s.verificationStatus === 'VERIFIED').map((s) => s.categoryId)),
    [skills],
  )

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = (jobs ?? [])
      .filter((j) => categoryId === 'all' || j.categoryId === categoryId)
      .filter((j) => !needle || j.title.toLowerCase().includes(needle))
      .filter((j) => radiusKm == null || (j.distanceKm != null && j.distanceKm <= radiusKm))
    return [...list].sort((a, b) => {
      if (sort === 'pay') return (b.budgetAmount ?? 0) - (a.budgetAmount ?? 0)
      if (sort === 'nearest') return (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })
  }, [jobs, q, categoryId, sort, radiusKm])

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color={colors.brand} /></View>
  }

  const sortItems: SheetOption<SortMode>[] = [
    { value: 'newest', label: 'Mới nhất', icon: 'clock' },
    ...(hasProfileLocation ? [{ value: 'nearest' as const, label: 'Gần nhất', icon: 'map-pin' as const }] : []),
    { value: 'pay', label: 'Trả cao', icon: 'trending-up' },
  ]
  const categoryItems: SheetOption<string>[] = [
    { value: 'all', label: 'Tất cả nhóm', icon: 'grid' },
    ...categories.map((c) => ({ value: c.id, label: c.name, icon: (CATEGORY_ICON_BY_NAME[c.name] ?? 'tool') as keyof typeof Feather.glyphMap })),
  ]

  const header = (
    <View>
      <View style={styles.searchWrap}>
        <View style={styles.searchBox}>
          <Feather name="search" size={18} color={colors.textFaint} />
          <TextInput
            style={styles.searchInput}
            value={q}
            onChangeText={setQ}
            placeholder="Tìm việc: sửa điện, sửa nước…"
            placeholderTextColor={colors.textFaint}
            returnKeyType="search"
          />
          {q ? (
            <Pressable onPress={() => setQ('')} hitSlop={8}>
              <Feather name="x" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Bo loc gon 1 hang vuot ngang: moi bo loc la 1 o chon mo tam lua chon, khong xuong dong chiem cho danh sach. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filterRow}>
        <SheetSelect title="Nhóm dịch vụ" value={categoryId} options={categoryItems} onChange={setCategoryId} defaultValue="all" />
        <SheetSelect title="Sắp xếp" value={sort} options={sortItems} onChange={setSort} defaultValue="newest" />
        {hasProfileLocation ? (
          <SheetSelect title="Khoảng cách" value={radius} options={RADIUS_SELECT_OPTIONS} onChange={setRadius} defaultValue="all" icon="navigation" />
        ) : null}
      </ScrollView>

      <View style={styles.metaRow}>
        <Text style={styles.count}>{`${filtered.length} việc`}</Text>
        {categoryId !== 'all' || sort !== 'newest' || radius !== 'all' ? (
          <Pressable onPress={() => { setCategoryId('all'); setSort('newest'); setRadius('all') }} hitSlop={8}>
            <Text style={styles.clear}>Xoá bộ lọc</Text>
          </Pressable>
        ) : null}
      </View>

      {error ? <View style={styles.notice}><Alert tone="danger" title="Không tải được dữ liệu">{error}</Alert></View> : null}
      {kycStatus && kycStatus !== 'VERIFIED' ? (
        <View style={styles.notice}>
          <Alert
            tone="warning"
            title="Chưa thể ứng tuyển"
            footer={<Button variant="secondary" onPress={() => navigation.navigate('TaskerKyc')}>{kycStatus === 'VERIFYING' || kycStatus === 'REJECTED' ? 'Xem hồ sơ xác minh' : 'Đến xác minh'}</Button>}
          >
            {kycNotice(kycStatus)}
          </Alert>
        </View>
      ) : null}
    </View>
  )

  return (
    <FlatList
      style={styles.screen}
      data={filtered}
      keyExtractor={(j) => j.id}
      ListHeaderComponent={header}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} colors={[colors.brand]} tintColor={colors.brand} />}
      renderItem={({ item }) => (
        <FeedJobCard
          job={item}
          needsCertificate={skills != null && !verifiedCategoryIds.has(item.categoryId)}
          previouslyWithdrawn={withdrawnTaskIds.has(item.id)}
          onPress={() => navigation.navigate('TaskerJobDetail', { taskId: item.id })}
        />
      )}
      ListEmptyComponent={jobs ? (
        <EmptyState icon="search" title="Không có việc nào khớp bộ lọc" message="Thử đổi từ khoá, tăng bán kính hoặc bỏ bớt danh mục." />
      ) : null}
    />
  )
}

interface FeedJobCardProps {
  job: TaskFeedItemResponse
  needsCertificate: boolean
  previouslyWithdrawn: boolean
  onPress: () => void
}

/**
 * The 1 viec trong feed: icon nhom dich vu tron + tieu de + khoang cach/gio hen + so tien (amber chi cho tien); khong hien dia
 * chi day du (chi o man chi tiet, giong web). Viec co anh thi them 1 KHOI ANH BIA tren dau the, rong het noi dung, cao 144dp
 * (+N neu nhieu anh) - cung quy tac FeedJobCard o TaskerFeedPage.tsx (web, 2026-11-04; da thu o vuong o goc roi cot doc ben
 * phai, nguoi dung chon lai anh tren dau). Anh nam trong padding the, bo goc rieng, khong tran sat vien. Khong anh thi giu
 * nguyen, URL hong thi an.
 */
function FeedJobCard({ job, needsCertificate, previouslyWithdrawn, onPress }: FeedJobCardProps) {
  const icon = (CATEGORY_ICON_BY_NAME[job.categoryName] ?? 'tool') as keyof typeof Feather.glyphMap
  const [imageFailed, setImageFailed] = useState(false)
  const coverUrl = !imageFailed ? job.imageUrls[0] : undefined
  const extraImageCount = job.imageUrls.length - 1
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}>
      {coverUrl ? (
        <View style={styles.cover}>
          <Image source={{ uri: coverUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setImageFailed(true)} accessibilityIgnoresInvertColors />
          {extraImageCount > 0 ? (
            <View style={styles.coverCount} accessibilityLabel={`Còn ${extraImageCount} ảnh khác`}>
              <Text style={styles.coverCountText} allowFontScaling={false}>+{extraImageCount}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.cardBody}>
        <View style={styles.cardTop}>
          <View style={styles.iconWrap}><Feather name={icon} size={20} color={colors.brandStrong} /></View>
          <View style={styles.cardTopText}>
            <Text style={styles.category}>{job.categoryName}</Text>
            <Text style={styles.title} numberOfLines={2}>{job.title}</Text>
          </View>
        </View>

        <View style={styles.metaCol}>
          <View style={styles.metaItem}>
            <Feather name="map-pin" size={15} color={colors.textMuted} />
            <Text style={styles.metaText} numberOfLines={1}>{job.distanceKm != null ? `Cách bạn ${formatDistance(job.distanceKm)}` : job.addressText}</Text>
          </View>
          <View style={styles.metaItem}>
            <Feather name="clock" size={15} color={colors.textMuted} />
            <Text style={styles.metaText} numberOfLines={1}>{job.scheduledAt ? formatWeekdayTime(job.scheduledAt) : 'Thời gian thoả thuận'}</Text>
          </View>
        </View>

        <View style={styles.cardBottom}>
          <Text style={job.budgetAmount != null ? styles.money : styles.moneyMuted}>
            {job.budgetAmount != null ? formatBudget(job.budgetAmount) : 'Ngân sách thoả thuận'}
          </Text>
          <View style={styles.badges}>
            {job.urgent ? <UrgentBadge /> : null}
            {previouslyWithdrawn ? <Badge tone="info" icon="clock">Từng ứng tuyển</Badge> : null}
            {needsCertificate ? <Badge tone="warning" icon="lock">Cần chứng chỉ</Badge> : null}
          </View>
        </View>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgApp },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgApp },
  list: { paddingBottom: spacing.sp8, flexGrow: 1 },
  searchWrap: { paddingHorizontal: spacing.gutterMobile, paddingTop: spacing.sp1 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2, minHeight: spacing.controlH, paddingHorizontal: spacing.sp4, borderRadius: radius.pill, backgroundColor: colors.bgSunken },
  searchInput: { flex: 1, paddingVertical: spacing.sp3, fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  filterScroll: { flexGrow: 0, flexShrink: 0 },
  filterRow: { flexDirection: 'row', gap: spacing.sp2, paddingHorizontal: spacing.gutterMobile, paddingTop: spacing.sp3, paddingBottom: spacing.sp2 },
  clear: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textLink },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.gutterMobile, paddingBottom: spacing.sp3, gap: spacing.sp3 },
  count: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  notice: { paddingHorizontal: spacing.gutterMobile, paddingBottom: spacing.sp3 },
  // Anh bia (cover) tren, cardBody duoi; the van padding sp4 de anh co khoang trong xung quanh, khong tran sat vien the (yeu cau nguoi dung).
  card: { gap: spacing.sp3, padding: spacing.sp4, marginHorizontal: spacing.gutterMobile, marginBottom: spacing.sp3, borderRadius: radius.xl, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle },
  cardBody: { gap: spacing.sp3 },
  cardPressed: { backgroundColor: colors.bgSunken },
  cardTop: { flexDirection: 'row', gap: spacing.sp3 },
  iconWrap: { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  cardTopText: { flex: 1, gap: 2 },
  // Anh bia hien trang cao 144dp (sp20 + sp16), bang web.
  cover: { width: '100%', height: spacing.sp20 + spacing.sp16, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.bgSunken },
  coverCount: { position: 'absolute', right: spacing.sp2, bottom: spacing.sp2, paddingHorizontal: spacing.sp2, borderRadius: radius.pill, backgroundColor: colors.teal900 },
  coverCountText: { fontFamily: typography.fontBold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.onDeep, fontVariant: ['tabular-nums'] },
  category: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brandStrong },
  title: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  metaCol: { gap: spacing.sp2 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  metaText: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  cardBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sp2, flexWrap: 'wrap' },
  money: { fontFamily: typography.fontBlack, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  moneyMuted: { fontFamily: typography.fontMedium, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textMuted },
  badges: { flexDirection: 'row', gap: spacing.sp2, flexWrap: 'wrap' },
})
