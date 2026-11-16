import { useState } from 'react'
import { StyleSheet, Switch, Text, View } from 'react-native'
import { Feather } from '@expo/vector-icons'
import { ApiError } from '../../../api/client'
import { updateMyWorkStatus } from '../../../api/users'
import type { ProfileResponse } from '../../../api/users'
import { toast } from '../../../stores/toastStore'
import { colors, radius, spacing, typography } from '../../../theme/tokens'

interface TaskerWorkStatusCardProps {
  /** Ho so da tai san cua man Ho so. */
  profile: ProfileResponse
  /** Goi khi doi trang thai thanh cong, de man cha cap nhat ho so cua no. */
  onProfileUpdated: (next: ProfileResponse) => void
}

/**
 * Trang thai nhan viec cua Tasker (2026-11-15, V115), dong bo voi TaskerWorkStatusCard o web: 2 cong tac that - "Nhan viec
 * moi" (tat thi van xem duoc feed nhung khong xuat hien trong goi y cho Poster va khong nhan thong bao viec gap) va "Nhan
 * viec gap" (thong bao khi co viec gap dung nhom dich vu da xac minh; chi bat duoc khi dang nhan viec moi). Tat "Nhan viec
 * moi" thi tu tat luon "Nhan viec gap" (BE tu choi to hop nguoc lai).
 * 2026-11-15 (lam gon): chi con o tab Ho so; tieu de ngoai + 2 dong icon/1 dong mo ta ngan theo trang thai, thay the
 * nhan in hoa va doan giai thich dai.
 */
export function TaskerWorkStatusCard({ profile, onProfileUpdated }: TaskerWorkStatusCardProps) {
  const [busy, setBusy] = useState(false)
  const accepting = profile.acceptingNewJobs
  const urgent = profile.acceptsUrgentJobs

  /** Gui 2 cong tac len BE; loi thi bao toast, Switch tu ve gia tri cu vi profile chua doi. */
  const save = (acceptingNewJobs: boolean, acceptsUrgentJobs: boolean) => {
    setBusy(true)
    updateMyWorkStatus({ acceptingNewJobs, acceptsUrgentJobs })
      .then(onProfileUpdated)
      .catch((err) => toast.danger(err instanceof ApiError ? err.message : 'Không lưu được trạng thái nhận việc, thử lại sau.'))
      .finally(() => setBusy(false))
  }

  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Text style={styles.headTitle}>Trạng thái nhận việc</Text>
        <View style={[styles.statusPill, accepting ? styles.statusPillOn : styles.statusPillOff]}>
          <View style={[styles.dot, { backgroundColor: accepting ? colors.brand : colors.textFaint }]} />
          <Text style={[styles.statusText, { color: accepting ? colors.brandStrong : colors.textMuted }]}>{accepting ? 'Đang mở' : 'Tạm nghỉ'}</Text>
        </View>
      </View>

      <View style={styles.card}>
        <StatusRow
          icon="briefcase"
          iconBg={accepting ? colors.brandTint : colors.bgSunken}
          iconFg={accepting ? colors.brand : colors.textFaint}
          title="Nhận việc mới"
          hint={accepting ? 'Bạn đang hiện trong gợi ý cho người đăng việc.' : 'Đang ẩn khỏi gợi ý, bạn vẫn xem được việc.'}
          value={accepting}
          disabled={busy}
          onChange={(value) => save(value, value ? urgent : false)}
        />
        <View style={styles.divider} />
        <StatusRow
          icon="zap"
          iconBg={urgent ? colors.moneyTint : colors.bgSunken}
          iconFg={urgent ? colors.moneyStrong : colors.textFaint}
          title="Nhận việc gấp"
          hint={accepting ? 'Báo ngay khi có việc gấp đúng nhóm bạn đã xác minh.' : 'Bật "Nhận việc mới" trước.'}
          value={urgent}
          disabled={busy || !accepting}
          onChange={(value) => save(accepting, value)}
        />
      </View>
    </View>
  )
}

/** 1 dong cong tac: icon tron to mau theo trang thai, tieu de + 1 dong mo ta, Switch ben phai. */
function StatusRow({ icon, iconBg, iconFg, title, hint, value, disabled, onChange }: {
  icon: keyof typeof Feather.glyphMap
  iconBg: string
  iconFg: string
  title: string
  hint: string
  value: boolean
  disabled: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: iconBg }]}><Feather name={icon} size={18} color={iconFg} /></View>
      <View style={styles.rowText}>
        <Text style={[styles.title, disabled && !value && styles.titleDisabled]}>{title}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        accessibilityLabel={title}
        trackColor={{ true: colors.brand, false: colors.border }}
        thumbColor={colors.white}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  section: { gap: spacing.sp3 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sp3, paddingHorizontal: spacing.sp1 },
  headTitle: { flexShrink: 1, fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.sp3, paddingVertical: 2, borderRadius: radius.pill },
  statusPillOn: { backgroundColor: colors.brandTint },
  statusPillOff: { backgroundColor: colors.bgSunken },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight },
  card: { borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.surfaceCard },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, paddingHorizontal: spacing.sp4, paddingVertical: spacing.sp3 },
  divider: { height: 1, marginLeft: spacing.sp4 + 40 + spacing.sp3, backgroundColor: colors.borderSubtle },
  icon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: 2 },
  title: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  titleDisabled: { color: colors.textMuted },
  hint: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
})
