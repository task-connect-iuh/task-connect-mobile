import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Pressable } from '../../components/Pressable'
import { useFocusEffect } from '@react-navigation/native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { Feather } from '@expo/vector-icons'
import { listPublicTasks } from '../../api/publicTasks'
import type { PublicTaskItem } from '../../api/publicTasks'
import { ApiError } from '../../api/client'
import type { AuthStackParamList } from '../../app/navigation/types'
import { Alert } from '../../components/Alert'
import { Button } from '../../components/Button'
import { Chip } from '../../components/Chip'
import { EmptyState } from '../../components/EmptyState'
import { StickyActionBar } from '../../components/StickyActionBar'
import { colors, radius, spacing, typography } from '../../theme/tokens'
import { CATEGORY_ICON_BY_NAME } from '../poster/taskStatus'
import { formatBudget, formatWeekdayTime } from '../tasker/applicationStatus'

type Props = NativeStackScreenProps<AuthStackParamList, 'GuestJobs'>

/**
 * Viec dang mo cho KHACH chua dang nhap (che do khach mobile, 2026-11-12) - cung API GET /public/tasks va cung quy tac voi web
 * PublicJobsPage.tsx: KHONG dia chi/khoang cach/anh/Poster (BE khong tra), toi da 30 viec moi nhat. Loc tu khoa + nhom dich vu
 * phia app tren danh sach da tai, nhom suy ra tu chinh danh sach (khach khong goi duoc API danh muc). Tai lai moi lan quay vao
 * man (useFocusEffect, theo phan hoi nguoi dung) va keo de lam moi. Thanh duoi: Dang nhap de ung tuyen / Dang ky.
 */
export function GuestJobsScreen({ navigation }: Props) {
  const [jobs, setJobs] = useState<PublicTaskItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [q, setQ] = useState('')
  const [categoryId, setCategoryId] = useState('all')

  const load = useCallback(async () => {
    try {
      setJobs(await listPublicTasks())
      setError(null)
    } catch (err) {
      // 429 (gioi han theo IP) co thong diep rieng cua BE - hien nguyen van de khach biet cho thu lai.
      setError(err instanceof ApiError ? err.message : 'Không tải được danh sách việc. Kiểm tra mạng rồi thử lại.')
    }
  }, [])

  useFocusEffect(useCallback(() => { void load() }, [load]))

  async function handleRefresh() {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }

  const categories = useMemo(() => {
    const seen = new Map<string, string>()
    for (const job of jobs ?? []) if (!seen.has(job.categoryId)) seen.set(job.categoryId, job.categoryName)
    return [...seen].map(([id, name]) => ({ id, name }))
  }, [jobs])

  const filtered = useMemo(() => (jobs ?? [])
    .filter((job) => categoryId === 'all' || job.categoryId === categoryId)
    .filter((job) => job.title.toLowerCase().includes(q.trim().toLowerCase())), [jobs, categoryId, q])

  if (jobs === null && !error) {
    return <View style={styles.center}><ActivityIndicator color={colors.brand} /></View>
  }

  const header = (
    <View>
      <View style={styles.notice}>
        <Feather name="eye-off" size={16} color={colors.brandStrong} />
        <Text style={styles.noticeText}>Địa chỉ và người đăng chỉ hiện sau khi bạn đăng nhập với vai trò Tasker.</Text>
      </View>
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
            <Pressable onPress={() => setQ('')} hitSlop={8} accessibilityLabel="Xoá từ khoá">
              <Feather name="x" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>
      {categories.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chipRow}>
          <Chip selected={categoryId === 'all'} onPress={() => setCategoryId('all')}>Tất cả</Chip>
          {categories.map((c) => <Chip key={c.id} selected={categoryId === c.id} onPress={() => setCategoryId(c.id)}>{c.name}</Chip>)}
        </ScrollView>
      ) : null}
      <View style={styles.metaRow}>
        <Text style={styles.count}>{`${filtered.length} việc đang mở`}</Text>
        {categoryId !== 'all' || q ? (
          <Pressable onPress={() => { setCategoryId('all'); setQ('') }} hitSlop={8}>
            <Text style={styles.clear}>Xoá bộ lọc</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <View style={styles.errorWrap}><Alert tone="danger" title="Không tải được danh sách">{error}</Alert></View> : null}
    </View>
  )

  return (
    <View style={styles.screen}>
      <FlatList
        style={styles.screen}
        data={filtered}
        keyExtractor={(job) => job.id}
        ListHeaderComponent={header}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} colors={[colors.brand]} tintColor={colors.brand} />}
        renderItem={({ item }) => <GuestJobCard job={item} onPress={() => navigation.navigate('GuestJobDetail', { taskId: item.id })} />}
        ListEmptyComponent={jobs ? (
          jobs.length === 0
            ? <EmptyState icon="briefcase" title="Hiện chưa có việc nào đang mở" message="Hãy quay lại sau, hoặc tạo tài khoản để được báo khi có việc mới." />
            : <EmptyState icon="search" title="Không có việc nào khớp bộ lọc" message="Thử đổi từ khoá hoặc chọn nhóm dịch vụ khác." />
        ) : null}
      />
      <StickyActionBar>
        <View style={styles.barButton}>
          <Button onPress={() => navigation.navigate('Login')}>Đăng nhập để ứng tuyển</Button>
        </View>
        <View style={styles.barButtonSmall}>
          <Button variant="secondary" onPress={() => navigation.navigate('Register')}>Đăng ký</Button>
        </View>
      </StickyActionBar>
    </View>
  )
}

/** The 1 viec cho khach - cung bo cuc FeedJobCard cua Tasker nhung khong co dia chi/khoang cach/anh; them 2 dong mo ta ngan. */
function GuestJobCard({ job, onPress }: { job: PublicTaskItem, onPress: () => void }) {
  const icon = (CATEGORY_ICON_BY_NAME[job.categoryName] ?? 'tool') as keyof typeof Feather.glyphMap
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.cardPressed]} accessibilityRole="button">
      <View style={styles.cardTop}>
        <View style={styles.iconWrap}><Feather name={icon} size={20} color={colors.brandStrong} /></View>
        <View style={styles.cardTopText}>
          <Text style={styles.category}>{job.categoryName}</Text>
          <Text style={styles.title} numberOfLines={2}>{job.title}</Text>
        </View>
      </View>
      <Text style={styles.desc} numberOfLines={2}>{job.description}</Text>
      <View style={styles.metaItem}>
        <Feather name="clock" size={15} color={colors.textMuted} />
        <Text style={styles.metaText} numberOfLines={1}>{job.scheduledAt ? formatWeekdayTime(job.scheduledAt) : 'Thời gian thoả thuận'}</Text>
      </View>
      <View style={styles.cardBottom}>
        <Text style={job.budgetAmount != null ? styles.money : styles.moneyMuted}>
          {job.budgetAmount != null ? formatBudget(job.budgetAmount) : 'Ngân sách thoả thuận'}
        </Text>
        <Feather name="chevron-right" size={20} color={colors.textFaint} />
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgApp },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgApp },
  list: { paddingBottom: spacing.sp8, flexGrow: 1 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp2, marginHorizontal: spacing.gutterMobile, marginTop: spacing.sp2, marginBottom: spacing.sp3, padding: spacing.sp3, borderRadius: radius.md, backgroundColor: colors.brandTint },
  noticeText: { flex: 1, fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brandStrong },
  searchWrap: { paddingHorizontal: spacing.gutterMobile },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2, minHeight: spacing.controlH, paddingHorizontal: spacing.sp4, borderRadius: radius.pill, backgroundColor: colors.bgSunken },
  searchInput: { flex: 1, paddingVertical: spacing.sp3, fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  chipScroll: { flexGrow: 0, flexShrink: 0 },
  chipRow: { flexDirection: 'row', gap: spacing.sp2, paddingHorizontal: spacing.gutterMobile, paddingTop: spacing.sp3, paddingBottom: spacing.sp2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.gutterMobile, paddingVertical: spacing.sp3, gap: spacing.sp3 },
  count: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  clear: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textLink },
  errorWrap: { paddingHorizontal: spacing.gutterMobile, paddingBottom: spacing.sp3 },
  card: { gap: spacing.sp3, padding: spacing.sp4, marginHorizontal: spacing.gutterMobile, marginBottom: spacing.sp3, borderRadius: radius.xl, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle },
  cardPressed: { backgroundColor: colors.bgSunken },
  cardTop: { flexDirection: 'row', gap: spacing.sp3 },
  iconWrap: { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  cardTopText: { flex: 1, gap: 2 },
  category: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brandStrong },
  title: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  desc: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  metaText: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  cardBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sp2 },
  money: { fontFamily: typography.fontBlack, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  moneyMuted: { fontFamily: typography.fontMedium, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textMuted },
  barButton: { flex: 2 },
  barButtonSmall: { flex: 1 },
})
