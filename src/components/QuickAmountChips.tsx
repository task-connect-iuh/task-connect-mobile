import { StyleSheet, Text, View } from 'react-native'
import { Pressable } from './Pressable'
import { colors, radius, spacing, typography } from '../theme/tokens'

// Cac moc cong them nhanh, tinh theo nghin dong (+10.000, +50.000, +100.000, +200.000).
const QUICK_AMOUNTS_THOUSAND = [10, 50, 100, 200]

interface QuickAmountChipsProps {
  /** Gia tri hien tai cua o nhap (chuoi chu so, rong neu chua nhap). */
  value: string
  /** Nhan gia tri moi (chuoi chu so) sau khi cong them mot moc. */
  onChange: (value: string) => void
  disabled?: boolean
  /** So don vi cua o nhap tren 1 nghin dong: 1 neu o nhap tinh bang nghin dong (mac dinh), 1000 neu tinh bang dong. */
  unitsPerThousand?: number
}

/**
 * Hang nut cong nhanh "+10.000 / +50.000 / +100.000 / +200.000" dat duoi o nhap tien: moi moc la 1 pill rieng nen
 * nhen, rong bang nhau, khong xuong dong. Moi lan bam CONG THEM moc do vao gia tri dang nhap, khong ghi de.
 * Dung mau teal cua hanh dong, khong dung amber vi day la nut bam chu chua phai so tien.
 */
export function QuickAmountChips({ value, onChange, disabled, unitsPerThousand = 1 }: QuickAmountChipsProps) {
  return (
    <View style={styles.row}>
      {QUICK_AMOUNTS_THOUSAND.map((k) => {
        const amountText = (k * 1000).toLocaleString('vi-VN')
        return (
          <Pressable
            key={k}
            disabled={disabled}
            onPress={() => onChange(String((Number(value) || 0) + k * unitsPerThousand))}
            // Pill cao 40 de nhin gon, hitSlop bu cho du vung cham 48 theo 23-mobile.md.
            hitSlop={{ top: spacing.sp1, bottom: spacing.sp1 }}
            accessibilityRole="button"
            accessibilityLabel={`Cộng thêm ${amountText} đồng`}
            style={({ pressed }) => [styles.pill, pressed && styles.pillPressed, disabled && styles.pillDisabled]}
          >
            <Text style={[styles.label, disabled && styles.labelDisabled]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{`+${amountText}`}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sp1, marginTop: spacing.sp2 },
  pill: { flex: 1, minWidth: 0, height: spacing.controlHSm + spacing.sp1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sp1, borderRadius: radius.pill, backgroundColor: colors.brandTint },
  pillPressed: { backgroundColor: colors.brandTintStrong },
  pillDisabled: { backgroundColor: colors.paper2 },
  label: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brandStrong, fontVariant: ['tabular-nums'] },
  labelDisabled: { color: colors.textMuted },
})
