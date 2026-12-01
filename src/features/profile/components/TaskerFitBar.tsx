import { useState } from 'react'
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { TaskerFit } from '../../../api/matching'
import { Button } from '../../../components/Button'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { TaskerFitPanel } from './TaskerFitPanel'

/**
 * Thanh "N% khop ky nang" tren the ung vien (2026-11-11, khop web TaskerFitBar.tsx): thanh tien do + nhan phan tram; BAM vao
 * thanh/nhan moi mo hop thoai chi tiet "Vi sao phu hop" + "Diem can luu y" (bam avatar thi chi mo ho so cong khai).
 * fitPercent null (chua du du lieu) thi thanh rong, nhan "Chua du du lieu khop ky nang", van bam duoc de xem ly do.
 */
export function TaskerFitBar({ fit, taskerName }: { fit: TaskerFit, taskerName: string }) {
  const [open, setOpen] = useState(false)
  const percent = fit.fitPercent
  const hasPercent = percent != null
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Xem vì sao phù hợp và điểm cần lưu ý" style={styles.row}>
        <View style={styles.track}>
          {percent != null ? <View style={[styles.fill, { width: `${percent}%` }, fit.lowFit && styles.fillLow]} /> : null}
        </View>
        <Text style={[styles.label, (fit.lowFit || !hasPercent) && styles.labelMuted]}>
          {percent != null ? `${percent}% khớp kỹ năng` : 'Chưa đủ dữ liệu khớp kỹ năng'}
        </Text>
      </Pressable>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={styles.safe}>
          <View style={styles.header}>
            <Text style={styles.title}>Độ khớp kỹ năng</Text>
            <Text style={styles.subtitle}>{taskerName}</Text>
          </View>
          <ScrollView contentContainerStyle={styles.body}>
            <TaskerFitPanel fit={fit} />
          </ScrollView>
          <View style={styles.footer}>
            <Button variant="secondary" onPress={() => setOpen(false)}>Đóng</Button>
          </View>
        </SafeAreaView>
      </Modal>
    </>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  track: { flex: 1, height: 8, borderRadius: radius.pill, backgroundColor: colors.bgSunken, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.brand },
  fillLow: { backgroundColor: colors.danger },
  label: { fontFamily: typography.fontBold, fontSize: typography.sm.fontSize, color: colors.brandStrong },
  labelMuted: { color: colors.textMuted },
  safe: { flex: 1, backgroundColor: colors.bgApp },
  header: { paddingHorizontal: spacing.gutterMobile, paddingVertical: spacing.sp3, gap: spacing.sp1 },
  title: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, color: colors.textTitle },
  subtitle: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, color: colors.textMuted },
  body: { paddingHorizontal: spacing.gutterMobile, paddingBottom: spacing.sp4 },
  footer: { paddingHorizontal: spacing.gutterMobile, paddingVertical: spacing.sp3 },
})
