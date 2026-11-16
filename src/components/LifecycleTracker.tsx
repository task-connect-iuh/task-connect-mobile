import { StyleSheet, Text, View } from 'react-native'
import { Feather } from '@expo/vector-icons'
import { colors, radius, spacing, typography } from '../theme/tokens'

interface Step {
  key: string
  label: string
  icon: keyof typeof Feather.glyphMap
}

// 6 buoc vong doi, khop JOB_LIFECYCLE_STEPS cua web (task-connect-fe .../JobLifecycleTracker.tsx) - doi
// icon sang Feather vi mobile khong co bo icon Lucide. Tu 2026-11-01 (yeu cau nguoi dung) bo buoc
// "Tam giu", thay bang "Cho xac nhan" (Tasker da bao xong, Poster chua nghiem thu); "Giai ngan" doi
// nhan thanh "Thanh toan" nhung giu key 'released' de van to mau tien (amber).
// Chi so buoc: 0 Dang viec, 1 Ghep viec, 2 Dang thuc hien, 3 Cho xac nhan, 4 Thanh toan, 5 Danh gia.
const STEPS: Step[] = [
  { key: 'posted', label: 'Đăng việc', icon: 'file-plus' },
  { key: 'matched', label: 'Ghép việc', icon: 'radio' },
  { key: 'inprogress', label: 'Đang làm', icon: 'tool' },
  { key: 'awaiting', label: 'Xác nhận', icon: 'clipboard' },
  { key: 'released', label: 'Thanh toán', icon: 'credit-card' },
  { key: 'reviewed', label: 'Đánh giá', icon: 'star' },
]

interface LifecycleTrackerProps {
  /** Chi so buoc hien tai (0-6) - buoc nho hon = da xong, bang = dang o buoc nay. */
  current: number
  /** Ban gon cho the trong danh sach: 6 doan mong + 1 dong "Buoc n/6 · nhan", tiet kiem chieu cao the. */
  compact?: boolean
}

/** Thanh 6 buoc vong doi cong viec, bo cuc ngang vua man hinh dien thoai (nhan ngan hon web).
 *  Chi 'released' (Thanh toan) mang mau tien (amber), giong LifecycleTracker cua @ds. */
export function LifecycleTracker({ current, compact }: LifecycleTrackerProps) {
  if (compact) {
    const activeStep = STEPS[current]
    const activeMoney = activeStep?.key === 'released'
    return (
      <View style={styles.compact}>
        <View style={styles.segments}>
          {STEPS.map((s, i) => (
            <View
              key={s.key}
              style={[styles.segment, i < current && styles.segmentDone, i === current && (activeMoney ? styles.segmentMoney : styles.segmentActive)]}
            />
          ))}
        </View>
        <Text style={[styles.compactLabel, activeMoney && styles.compactLabelMoney]} numberOfLines={1}>
          {activeStep ? `Bước ${current + 1}/${STEPS.length} · ${activeStep.label}` : 'Hoàn tất'}
        </Text>
      </View>
    )
  }

  return (
    <View style={styles.row}>
      {STEPS.map((s, i) => {
        const done = i < current
        const active = i === current
        const money = s.key === 'released'
        const fg = active ? (money ? colors.moneyStrong : colors.brandStrong) : done ? colors.brand : colors.textFaint
        const dotBg = active ? (money ? colors.money : colors.brand) : done ? colors.brandTintStrong : colors.bgSunken
        const iconColor = active ? (money ? colors.moneyFg : colors.textOnBrand) : fg
        return (
          <View key={s.key} style={styles.step}>
            <View style={styles.dotRow}>
              <View style={[styles.line, i > 0 && { backgroundColor: i <= current ? colors.brand : colors.border }]} />
              <View style={[styles.dot, { backgroundColor: dotBg }]}>
                <Feather name={done ? 'check' : s.icon} size={13} color={iconColor} />
              </View>
              <View style={[styles.line, i < STEPS.length - 1 && { backgroundColor: i < current ? colors.brand : colors.border }]} />
            </View>
            <Text style={[styles.label, { color: fg, fontFamily: active ? typography.fontSemibold : typography.fontCore }]} numberOfLines={2}>
              {s.label}
            </Text>
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  step: { flex: 1, alignItems: 'center', gap: spacing.sp1 },
  dotRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  line: { flex: 1, height: 2, marginHorizontal: 3 },
  dot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, textAlign: 'center' },
  compact: { gap: spacing.sp1 },
  segments: { flexDirection: 'row', gap: spacing.sp1 },
  segment: { flex: 1, height: 4, borderRadius: radius.pill, backgroundColor: colors.paper2 },
  segmentDone: { backgroundColor: colors.teal300 },
  segmentActive: { backgroundColor: colors.brand },
  segmentMoney: { backgroundColor: colors.money },
  compactLabel: { fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.brandStrong },
  compactLabelMoney: { color: colors.moneyStrong },
})
