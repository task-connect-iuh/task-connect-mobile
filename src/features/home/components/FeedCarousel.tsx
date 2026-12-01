import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import type { TaskFeedItemResponse } from '../../../api/tasks'
import { UrgentBadge } from '../../../components/UrgentBadge'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { formatDistance } from '../../../utils/distance'
import { CATEGORY_ICON_BY_NAME } from '../../poster/taskStatus'
import { formatBudget, formatWeekdayTime } from '../../tasker/applicationStatus'

type IconName = keyof typeof Feather.glyphMap

interface FeedCarouselProps {
  jobs: TaskFeedItemResponse[]
  onOpen: (taskId: string) => void
  onSeeAll: () => void
}

/** Dai the viec moi cuon ngang (doi ung "Viec moi phu hop voi ban" cua web, web chi hien 2 the): the cuoi la loi tat "Xem tat ca" sang tab Tim viec. */
export function FeedCarousel({ jobs, onOpen, onSeeAll }: FeedCarouselProps) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.row} decelerationRate="fast" snapToInterval={CARD_W + spacing.sp3}>
      {jobs.map((job) => (
        <Pressable key={job.id} onPress={() => onOpen(job.id)} style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}>
          <View style={styles.head}>
            <View style={styles.icon}>
              <Feather name={(CATEGORY_ICON_BY_NAME[job.categoryName] ?? 'tool') as IconName} size={18} color={colors.brandStrong} />
            </View>
            <Text style={styles.category} numberOfLines={1}>{job.categoryName}</Text>
            {/* Viec gap (2026-11-15): nhan trung tinh o goc phai dong dau the, cung nhan voi feed day du. */}
            {job.urgent ? <UrgentBadge /> : null}
          </View>
          <Text style={styles.title} numberOfLines={2}>{job.title}</Text>
          <View style={styles.metaItem}>
            <Feather name="map-pin" size={14} color={colors.textMuted} />
            <Text style={styles.metaText} numberOfLines={1}>{job.distanceKm != null ? `Cách ${formatDistance(job.distanceKm)}` : job.addressText}</Text>
          </View>
          <View style={styles.metaItem}>
            <Feather name="clock" size={14} color={colors.textMuted} />
            <Text style={styles.metaText} numberOfLines={1}>{job.scheduledAt ? formatWeekdayTime(job.scheduledAt) : 'Thời gian thoả thuận'}</Text>
          </View>
          <Text style={job.budgetAmount != null ? styles.money : styles.moneyMuted}>
            {job.budgetAmount != null ? formatBudget(job.budgetAmount) : 'Ngân sách thoả thuận'}
          </Text>
        </Pressable>
      ))}
      <Pressable onPress={onSeeAll} style={({ pressed }) => [styles.card, styles.more, pressed && styles.morePressed]}>
        <View style={styles.moreIcon}><Feather name="arrow-right" size={22} color={colors.textOnBrand} /></View>
        <Text style={styles.moreText}>Xem tất cả việc đang mở</Text>
      </Pressable>
    </ScrollView>
  )
}

const CARD_W = 236

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -spacing.gutterMobile },
  row: { gap: spacing.sp3, paddingHorizontal: spacing.gutterMobile },
  card: { width: CARD_W, gap: spacing.sp2, padding: spacing.sp4, borderRadius: radius.xl, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle },
  cardPressed: { backgroundColor: colors.bgSunken },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  icon: { width: 32, height: 32, borderRadius: radius.pill, backgroundColor: colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  category: { flex: 1, fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.brandStrong },
  title: { minHeight: typography.body.lineHeight * 2, fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  metaText: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  money: { marginTop: spacing.sp1, fontFamily: typography.fontBlack, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  moneyMuted: { marginTop: spacing.sp1, fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  more: { width: 150, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandTint, borderColor: colors.brandTintStrong },
  morePressed: { backgroundColor: colors.brandTintStrong },
  moreIcon: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  moreText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brandStrong, textAlign: 'center' },
})
