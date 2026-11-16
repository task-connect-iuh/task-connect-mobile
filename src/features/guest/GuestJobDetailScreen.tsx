import { useCallback, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { Feather } from '@expo/vector-icons'
import { getPublicTask } from '../../api/publicTasks'
import type { PublicTaskItem } from '../../api/publicTasks'
import { ApiError } from '../../api/client'
import type { AuthStackParamList } from '../../app/navigation/types'
import { Alert } from '../../components/Alert'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { StickyActionBar } from '../../components/StickyActionBar'
import { colors, radius, spacing, typography } from '../../theme/tokens'
import { CATEGORY_ICON_BY_NAME } from '../poster/taskStatus'
import { formatBudget, formatWeekdayTime } from '../tasker/applicationStatus'

type Props = NativeStackScreenProps<AuthStackParamList, 'GuestJobDetail'>

// Khop SUPPLIES_LABEL o TaskerJobDetailScreen.tsx - cung goc nhin nguoi nhan viec doc tin dang.
const SUPPLIES_LABEL: Record<PublicTaskItem['suppliesStatus'], string> = {
  FULL: 'Poster chuẩn bị đủ',
  PARTIAL: 'Tasker tự chuẩn bị một phần',
  UNKNOWN: 'Chưa rõ',
}

/** Mot dong thong tin: icon + nhan nho + gia tri. */
function InfoRow({ icon, label, value, last }: { icon: keyof typeof Feather.glyphMap, label: string, value: string, last?: boolean }) {
  return (
    <View style={[styles.row, !last && styles.rowDivider]}>
      <View style={styles.rowIcon}><Feather name={icon} size={18} color={colors.brandStrong} /></View>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowValue}>{value}</Text>
      </View>
    </View>
  )
}

/**
 * Chi tiet 1 viec dang mo cho KHACH (che do khach mobile, 2026-11-12) - GET /public/tasks/{id}, cung quy tac web
 * PublicJobDetailPage.tsx: khong dia chi/ban do/anh/Poster, dong "Dia diem" ghi ro chi hien sau khi dang nhap. Viec khong con
 * mo (TSK-404-TASK_NOT_FOUND) co trang thai rieng. Thanh duoi: Dang nhap de ung tuyen / Dang ky (dang nhap xong app tu chuyen
 * sang stack Poster/Tasker, khong giu deep-link ve viec nay - Tasker tim lai o tab Tim viec).
 */
export function GuestJobDetailScreen({ navigation, route }: Props) {
  const { taskId } = route.params
  const [job, setJob] = useState<PublicTaskItem | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useFocusEffect(useCallback(() => {
    let cancelled = false
    getPublicTask(taskId)
      .then((response) => { if (!cancelled) { setJob(response); setNotFound(false); setError(null) } })
      .catch((err) => {
        if (cancelled) return
        if (err instanceof ApiError && err.code === 'TSK-404-TASK_NOT_FOUND') setNotFound(true)
        else setError(err instanceof ApiError ? err.message : 'Không tải được công việc. Kiểm tra mạng rồi thử lại.')
      })
    return () => { cancelled = true }
  }, [taskId]))

  const icon = (job && CATEGORY_ICON_BY_NAME[job.categoryName]) as keyof typeof Feather.glyphMap | undefined

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        {error ? <Alert tone="danger" title="Không tải được công việc">{error}</Alert> : null}

        {notFound ? (
          <EmptyState icon="slash" title="Việc này không còn mở" message="Công việc đã có người nhận, đã bị huỷ hoặc không tồn tại." />
        ) : null}

        {!job && !notFound && !error ? <View style={styles.loading}><ActivityIndicator color={colors.brand} /></View> : null}

        {job ? (
          <>
            <View style={styles.head}>
              <View style={styles.categoryPill}>
                <Feather name={icon ?? 'tool'} size={14} color={colors.brandStrong} />
                <Text style={styles.categoryText}>{job.categoryName}</Text>
              </View>
              <Text style={styles.title}>{job.title}</Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionLabel}>MÔ TẢ CÔNG VIỆC</Text>
              <Text style={styles.description}>{job.description}</Text>
            </View>

            <View style={[styles.card, styles.cardFlush]}>
              <InfoRow icon="clock" label="Thời gian" value={job.scheduledAt ? formatWeekdayTime(job.scheduledAt) : 'Thoả thuận'} />
              <InfoRow icon="package" label="Tình trạng vật tư" value={SUPPLIES_LABEL[job.suppliesStatus]} />
              <InfoRow icon="map-pin" label="Địa điểm" value="Hiện sau khi đăng nhập" last />
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionLabel}>NGÂN SÁCH</Text>
              <Text style={job.budgetAmount != null ? styles.money : styles.moneyMuted}>
                {job.budgetAmount != null ? formatBudget(job.budgetAmount) : 'Ngân sách thoả thuận'}
              </Text>
            </View>

            <View style={styles.hint}>
              <Feather name="info" size={16} color={colors.brandStrong} />
              <Text style={styles.hintText}>
                Để ứng tuyển, bạn cần đăng nhập, chọn vai trò Tasker, có CCCD đã được duyệt, tài khoản ngân hàng đứng tên bạn và chứng chỉ nghề của nhóm dịch vụ này.
              </Text>
            </View>
          </>
        ) : null}
      </ScrollView>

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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgApp },
  content: { padding: spacing.gutterMobile, gap: spacing.sp4, paddingBottom: spacing.sp8, flexGrow: 1 },
  loading: { paddingVertical: spacing.sp10, alignItems: 'center' },
  head: { gap: spacing.sp3 },
  categoryPill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.sp1, paddingHorizontal: spacing.sp3, paddingVertical: spacing.sp1, borderRadius: radius.pill, backgroundColor: colors.brandTint },
  categoryText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brandStrong },
  title: { fontFamily: typography.fontBlack, fontSize: typography.h2.fontSize, lineHeight: typography.h2.lineHeight, letterSpacing: typography.h2.letterSpacing, color: colors.textTitle },
  card: { gap: spacing.sp2, padding: spacing.sp4, borderRadius: radius.xl, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle },
  cardFlush: { paddingVertical: 0, gap: 0 },
  sectionLabel: { fontFamily: typography.fontBold, fontSize: typography.label.fontSize, letterSpacing: typography.label.letterSpacing, color: colors.textMuted },
  description: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, paddingVertical: spacing.sp3 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  rowIcon: { width: 36, height: 36, borderRadius: radius.pill, backgroundColor: colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: 2 },
  rowLabel: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  rowValue: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  money: { fontFamily: typography.fontBlack, fontSize: typography.amountLg.fontSize, lineHeight: typography.amountLg.lineHeight, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  moneyMuted: { fontFamily: typography.fontMedium, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textMuted },
  hint: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp2, padding: spacing.sp3, borderRadius: radius.md, backgroundColor: colors.brandTint },
  hintText: { flex: 1, fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brandStrong },
  barButton: { flex: 2 },
  barButtonSmall: { flex: 1 },
})
