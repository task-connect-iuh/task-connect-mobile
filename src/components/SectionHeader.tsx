import { StyleSheet, Text, View } from 'react-native'
import { Pressable } from './Pressable'
import { colors, radius, spacing, typography } from '../theme/tokens'

interface SectionHeaderProps {
  title: string
  /** Link phu ben phai (vd "Xem tat ca") - bo qua thi chi hien tieu de. */
  actionLabel?: string
  onActionPress?: () => void
  /**
   * Ep tieu de nam tren 1 dong (tu thu nho chu toi da 20% neu thieu cho) thay vi xuong dong - dung cho tieu de ngan canh
   * link phai nhu "Thong bao gan day" + "Xem tat ca" (2026-11-02). Mac dinh false: tieu de dai van duoc xuong 2 dong.
   */
  singleLine?: boolean
}

// Ti le thu nho chu toi thieu khi singleLine (0.8 = 80% co chu goc) - du de "Thong bao gan day" lot vao 1 dong tren man nho.
const SINGLE_LINE_MIN_FONT_SCALE = 0.8

/** Tieu de nhom noi dung kieu app di dong (chu dam trai + link "Xem tat ca" phai) thay cho khung vien bao quanh nhom. */
export function SectionHeader({ title, actionLabel, onActionPress, singleLine }: SectionHeaderProps) {
  return (
    <View style={styles.row}>
      <Text
        style={styles.title}
        numberOfLines={singleLine ? 1 : 2}
        adjustsFontSizeToFit={singleLine}
        minimumFontScale={singleLine ? SINGLE_LINE_MIN_FONT_SCALE : undefined}
      >
        {title}
      </Text>
      {actionLabel && onActionPress ? (
        <Pressable onPress={onActionPress} hitSlop={12} style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}>
          <Text style={styles.action} numberOfLines={1}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  // gap + title co the co lai: tieu de dai khong con dinh sat vao link ben phai (vd "Viec da giao sap toi" + "Xem ca 10 viec").
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sp4, marginTop: spacing.sp2 },
  title: { flexShrink: 1,  fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, letterSpacing: typography.h3.letterSpacing, lineHeight: typography.h3.lineHeight, color: colors.textTitle },
  // Link dang pill nhat de tach biet ro khoi tieu de, khong bi co lai.
  actionBtn: { flexShrink: 0, paddingHorizontal: spacing.sp3, paddingVertical: spacing.sp1, borderRadius: radius.pill, backgroundColor: colors.brandTint },
  action: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textLink },
  pressed: { opacity: 0.6 },
})
