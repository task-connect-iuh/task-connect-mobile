import { useCallback, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Feather } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import { getMyPerformance, getMyPosterPerformance, getMyReputation } from '../../../api/reviews'
import type { PosterPerformance, ReputationView, TaskerPerformance } from '../../../api/reviews'
import { SectionHeader } from '../../../components/SectionHeader'
import { colors, radius, spacing, typography } from '../../../theme/tokens'

const pct = (value: number | null) => (value != null ? `${value}%` : '—')

/**
 * Khoi "Uy tin cua ban" tren Tong quan (2026-12-01, khop web features/overview/ReputationCard.tsx) - cung chi so voi the
 * ho so cong khai (PublicProfileCards): Tasker = diem sao + % hoan thanh cong viec, % dung gio, so viec da hoan tat;
 * Poster = diem sao + % thanh toan dung han, thoi gian thanh toan trung binh, so viec da hoan tat. Chi du lieu that.
 * Chua co sao + chua co viec hoan tat -> 1 khoi icon + 2 dong. Loi tai -> an ca khoi.
 * onOpenPublicProfile: mo tab Ho so o che do "... thay gi".
 */
export function ReputationCard({ role, refreshKey, onOpenPublicProfile }: { role: 'tasker' | 'poster', refreshKey: number, onOpenPublicProfile: () => void }) {
  const [reputation, setReputation] = useState<ReputationView | null>(null)
  const [taskerPerf, setTaskerPerf] = useState<TaskerPerformance | null>(null)
  const [posterPerf, setPosterPerf] = useState<PosterPerformance | null>(null)
  const [failed, setFailed] = useState(false)

  // Tai lai moi lan quay ve tab Tong quan (quy uoc chung cua app) va khi keo lam moi (refreshKey).
  useFocusEffect(useCallback(() => {
    let cancelled = false
    const perfRequest = role === 'tasker' ? getMyPerformance() : getMyPosterPerformance()
    Promise.all([getMyReputation(), perfRequest])
      .then(([rep, perf]) => {
        if (cancelled) return
        setFailed(false)
        setReputation(role === 'tasker' ? rep.asTasker : rep.asPoster)
        if (role === 'tasker') setTaskerPerf(perf as TaskerPerformance)
        else setPosterPerf(perf as PosterPerformance)
      })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [role, refreshKey]))

  const completedCount = role === 'tasker' ? taskerPerf?.completedCount : posterPerf?.completedCount
  if (failed || reputation == null || completedCount == null) return null

  const hasRating = reputation.averageScore != null && reputation.reviewCount > 0
  const rows: { label: string, value: string }[] = role === 'tasker' && taskerPerf
    ? [
        { label: 'Hoàn thành công việc', value: pct(taskerPerf.completionRatePercent) },
        { label: 'Đúng giờ', value: pct(taskerPerf.onTimeRatePercent) },
      ]
    : posterPerf
      ? [
          { label: 'Thanh toán đúng hạn', value: pct(posterPerf.onTimePayoutRatePercent) },
          { label: 'Thời gian thanh toán trung bình', value: posterPerf.avgPayoutHours != null ? `${posterPerf.avgPayoutHours} giờ` : '—' },
        ]
      : []
  rows.push({ label: 'Việc đã hoàn tất', value: completedCount.toLocaleString('vi-VN') })

  return (
    <>
      <SectionHeader title={role === 'tasker' ? 'Uy tín của bạn' : 'Uy tín với Tasker'} actionLabel="Xem hồ sơ" onActionPress={onOpenPublicProfile} />
      <View style={styles.card}>
        {completedCount === 0 && !hasRating
          ? (
              // Chua co gi: 1 khoi icon + 2 dong (khop web) thay vi nhieu dong chu xam xep chong.
              <View style={styles.emptyRow}>
                <View style={styles.emptyIcon}><Feather name="star" size={18} color={colors.brandStrong} /></View>
                <View style={styles.flex1}>
                  <Text style={styles.emptyTitle}>Chưa có đánh giá</Text>
                  <Text style={styles.muted}>Điểm sao và chỉ số sẽ hiện sau việc hoàn tất đầu tiên.</Text>
                </View>
              </View>
            )
          : (
              <>
                {hasRating
                  ? (
                      <View style={styles.scoreRow}>
                        <Feather name="star" size={20} color={colors.brandStrong} />
                        <Text style={styles.score}>{(Math.round(reputation.averageScore! * 10) / 10).toFixed(1)}</Text>
                        <Text style={styles.muted}>{`(${reputation.reviewCount})`}</Text>
                      </View>
                    )
                  : <Text style={styles.muted}>Chưa có đánh giá</Text>}
                {completedCount === 0
                  ? <Text style={styles.muted}>Chỉ số sẽ hiện sau việc hoàn tất đầu tiên.</Text>
                  : (
                      <View>
                        {rows.map((row, i) => (
                          <View key={row.label} style={[styles.row, i === rows.length - 1 && styles.rowLast]}>
                            <Text style={styles.rowLabel}>{row.label}</Text>
                            <Text style={styles.rowValue}>{row.value}</Text>
                          </View>
                        ))}
                      </View>
                    )}
              </>
            )}
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  card: { gap: spacing.sp3, padding: spacing.sp4, borderRadius: radius.xl, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  score: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, color: colors.textTitle, fontVariant: ['tabular-nums'] },
  muted: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sp3, paddingVertical: spacing.sp3, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  rowLast: { borderBottomWidth: 0, paddingBottom: 0 },
  rowLabel: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  rowValue: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle, fontVariant: ['tabular-nums'] },
  flex1: { flex: 1 },
  emptyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  emptyIcon: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
})
