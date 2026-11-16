import { StyleSheet, Text, View } from 'react-native'
import { Feather } from '@expo/vector-icons'
import type { TaskerFit } from '../../../api/matching'
import { colors, radius, spacing, typography } from '../../../theme/tokens'

/**
 * Khoi "Do khop voi cong viec nay" tren ho so Tasker khi Poster xem (2026-11-11, khop web TaskerFitPanel.tsx): phan tram do
 * khop, ly do phu hop, diem can luu y. Du lieu tinh theo luat o backend (khoang cach, kinh nghiem, lich ranh), khong dung AI.
 * fitPercent null (chua du du lieu) chi hien diem luu y.
 */
export function TaskerFitPanel({ fit }: { fit: TaskerFit }) {
  return (
    <View style={styles.wrap}>
      <View style={styles.headRow}>
        <Text style={styles.label}>ĐỘ KHỚP VỚI CÔNG VIỆC NÀY</Text>
        {fit.fitPercent != null ? (
          <Text style={[styles.percent, fit.lowFit && styles.percentLow]}>{fit.fitPercent}%</Text>
        ) : null}
      </View>

      {fit.reasons.length > 0 ? (
        <View style={styles.reasonBox}>
          <Text style={[styles.label, styles.reasonTitle]}>VÌ SAO PHÙ HỢP</Text>
          {fit.reasons.map((reason) => (
            <View key={reason} style={styles.itemRow}>
              <Feather name="check-circle" size={15} color={colors.success} style={styles.itemIcon} />
              <Text style={styles.itemText}>{reason}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {fit.concerns.length > 0 ? (
        <View style={styles.concernBox}>
          <Text style={[styles.label, styles.concernTitle]}>ĐIỂM CẦN LƯU Ý</Text>
          {fit.concerns.map((concern) => (
            <View key={concern} style={styles.itemRow}>
              <Feather name="alert-triangle" size={15} color={colors.warning} style={styles.itemIcon} />
              <Text style={styles.itemText}>{concern}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Text style={styles.caption}>
        Độ khớp tính theo khoảng cách, kinh nghiệm và lịch rảnh so với công việc này — không phải cam kết về chất lượng.
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sp3 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sp3 },
  label: { fontFamily: typography.fontMedium, fontSize: typography.label.fontSize, color: colors.textMuted },
  percent: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, color: colors.brandStrong },
  percentLow: { color: colors.danger },
  reasonBox: { gap: spacing.sp2, padding: spacing.sp4, borderRadius: radius.md, backgroundColor: colors.successTint, borderWidth: 1, borderColor: colors.teal200 },
  reasonTitle: { color: colors.brandStrong },
  concernBox: { gap: spacing.sp2, padding: spacing.sp4, borderRadius: radius.md, backgroundColor: colors.warningTint, borderWidth: 1, borderColor: colors.amber200 },
  concernTitle: { color: colors.amber700 },
  itemRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp2 },
  itemIcon: { marginTop: 2 },
  itemText: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  caption: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
})
