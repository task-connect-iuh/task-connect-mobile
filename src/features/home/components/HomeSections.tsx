import type { ReactNode } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import { Avatar } from '../../../components/Avatar'
import { Badge } from '../../../components/Badge'
import { LifecycleTracker } from '../../../components/LifecycleTracker'
import { colors, radius, spacing, typography } from '../../../theme/tokens'

// Cac khoi giao dien dung chung cho 2 man Tong quan (Poster/Tasker) tren mobile - doi ung cac khoi
// cua OverviewPage.tsx (web) nhung trinh bay theo kieu app di dong: the vi kieu vi dien tu, the
// "viec dang dien ra" lon kem tien trinh va nut hanh dong, dai ngang cuon duoc (avatar, the viec).

type IconName = keyof typeof Feather.glyphMap
type BadgeTone = 'success' | 'neutral' | 'warning' | 'danger' | 'brand' | 'info'

interface WalletRow {
  label: string
  value: string
}

interface WalletCardProps {
  icon: IconName
  title: string
  /** So tien lon (da dinh dang) hoac "—" khi chua co du lieu. */
  amount: string
  caption?: string
  rows: WalletRow[]
  /** Nut phu duoi the (vd "Rut tien" - dang khoa vi vi chua kha dung). */
  footer?: ReactNode}

/** The tien kieu vi dien tu (GrabPay/MoMo): nen money tint, so tien lon tabular, cac dong phu ben duoi - amber chi dung cho tien. */
export function WalletCard({ icon, title, amount, caption, rows, footer }: WalletCardProps) {
  return (
    <View style={styles.wallet}>
      <View style={styles.walletHead}>
        <View style={styles.walletIcon}><Feather name={icon} size={18} color={colors.moneyFg} /></View>
        <Text style={styles.walletTitle}>{title}</Text>
      </View>
      <Text style={styles.walletAmount}>{amount}</Text>
      {caption ? <Text style={styles.walletCaption}>{caption}</Text> : null}
      {rows.length > 0 ? (
        <View style={styles.walletRows}>
          {rows.map((r) => (
            <View key={r.label} style={styles.walletRow}>
              <Text style={styles.walletRowLabel}>{r.label}</Text>
              <Text style={styles.walletRowValue}>{r.value}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {footer}
    </View>
  )
}

interface SpotlightMeta {
  icon: IconName
  text: string
}

interface SpotlightCardProps {
  badge?: { label: string, tone: BadgeTone } | null
  title: string
  meta: SpotlightMeta[]
  moneyLabel: string
  /** null = chua co so tien (hien moneyFallback mau xam). */
  moneyValue: string | null
  moneyFallback: string
  lifecycleStep: number | null
  note?: string | null
  onPress: () => void
  actions: { label: string, icon: IconName, onPress: () => void, primary?: boolean }[]
}

/** The "viec dang dien ra" noi bat (kieu the chuyen di dang chay cua Grab): badge trang thai, tieu de, meta, so tien, tien trinh 6 buoc va hang nut hanh dong nhanh. */
export function SpotlightCard({ badge, title, meta, moneyLabel, moneyValue, moneyFallback, lifecycleStep, note, onPress, actions }: SpotlightCardProps) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.spot, pressed && styles.spotPressed]}>
      <View style={styles.spotTop}>
        <View style={styles.flex1}>
          {badge ? <Badge tone={badge.tone}>{badge.label}</Badge> : null}
          <Text style={styles.spotTitle} numberOfLines={2}>{title}</Text>
        </View>
        <View style={styles.spotMoney}>
          <Text style={styles.spotMoneyLabel}>{moneyLabel}</Text>
          {moneyValue != null
            ? <Text style={styles.spotMoneyValue}>{moneyValue}</Text>
            : <Text style={styles.spotMoneyFallback}>{moneyFallback}</Text>}
        </View>
      </View>

      <View style={styles.spotMeta}>
        {meta.map((m) => (
          <View key={`${m.icon}-${m.text}`} style={styles.spotMetaItem}>
            <Feather name={m.icon} size={15} color={colors.textMuted} />
            <Text style={styles.spotMetaText} numberOfLines={1}>{m.text}</Text>
          </View>
        ))}
      </View>

      {lifecycleStep != null ? <LifecycleTracker current={lifecycleStep} /> : null}
      {note ? <Text style={styles.spotNote} numberOfLines={2}>{note}</Text> : null}

      {actions.length > 0 ? (
        <View style={styles.spotActions}>
          {actions.map((a) => (
            <Pressable
              key={a.label}
              onPress={a.onPress}
              style={({ pressed }) => [styles.spotBtn, a.primary ? styles.spotBtnPrimary : styles.spotBtnGhost, pressed && (a.primary ? styles.spotBtnPrimaryPressed : styles.spotBtnGhostPressed)]}
            >
              <Feather name={a.icon} size={16} color={a.primary ? colors.textOnBrand : colors.brandStrong} />
              <Text style={[styles.spotBtnText, a.primary && styles.spotBtnTextPrimary]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{a.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </Pressable>
  )
}

interface PersonItem {
  name: string
  caption: string
}

/** Dai ngang cuon duoc cac nguoi tung lam viec cung (kieu "lien he gan day" cua Messenger) - chi hien thi, khong co hanh dong. */
export function PeopleStrip({ people }: { people: PersonItem[] }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.peopleRow}>
      {people.map((p) => (
        <View key={p.name} style={styles.person}>
          <Avatar name={p.name} size={56} />
          <Text style={styles.personName} numberOfLines={1}>{p.name}</Text>
          <Text style={styles.personCaption} numberOfLines={1}>{p.caption}</Text>
        </View>
      ))}
    </ScrollView>
  )
}

/** Khoi rong gon dat trong the trang - dung cho cac muc chua co du lieu (khong co viec dang chay, chua co thong bao...). */
export function InlineEmpty({ icon, title, message }: { icon: IconName, title: string, message?: string }) {
  return (
    <View style={styles.inlineEmpty}>
      <View style={styles.inlineEmptyIcon}><Feather name={icon} size={20} color={colors.brandStrong} /></View>
      <View style={styles.flex1}>
        <Text style={styles.inlineEmptyTitle}>{title}</Text>
        {message ? <Text style={styles.inlineEmptyText}>{message}</Text> : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  // Bu lai padding ngang cua than man de dai ngang cuon sat mep man hinh.
  bleed: { marginHorizontal: -spacing.gutterMobile },

  wallet: { gap: spacing.sp2, padding: spacing.sp5, borderRadius: radius.xl, backgroundColor: colors.moneyTint, borderWidth: 1, borderColor: colors.moneyTintStrong },
  walletHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  walletIcon: { width: 32, height: 32, borderRadius: radius.pill, backgroundColor: colors.money, alignItems: 'center', justifyContent: 'center' },
  walletTitle: { flex: 1, fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  walletAmount: { fontFamily: typography.fontBlack, fontSize: typography.amountLg.fontSize, lineHeight: typography.amountLg.lineHeight, color: colors.textOnMoney, fontVariant: ['tabular-nums'] },
  walletCaption: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  walletRows: { marginTop: spacing.sp2, paddingTop: spacing.sp3, gap: spacing.sp2, borderTopWidth: 1, borderTopColor: colors.moneyTintStrong },
  walletRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sp3 },
  walletRowLabel: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  walletRowValue: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle, fontVariant: ['tabular-nums'] },

  spot: { gap: spacing.sp3, padding: spacing.sp4, borderRadius: radius.xl, backgroundColor: colors.surfaceCard, borderWidth: 2, borderColor: colors.brandTintStrong },
  spotPressed: { backgroundColor: colors.bgSunken },
  spotTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp3 },
  spotTitle: { marginTop: spacing.sp2, fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  spotMoney: { alignItems: 'flex-end', maxWidth: 140 },
  spotMoneyLabel: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  spotMoneyValue: { fontFamily: typography.fontBlack, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  spotMoneyFallback: { fontFamily: typography.fontMedium, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textMuted },
  spotMeta: { gap: spacing.sp1 },
  spotMetaItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  spotMetaText: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  spotNote: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  spotActions: { flexDirection: 'row', gap: spacing.sp2, paddingTop: spacing.sp3, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  spotBtn: { flex: 1, minHeight: spacing.controlH, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sp2, paddingHorizontal: spacing.sp3, borderRadius: radius.pill },
  spotBtnPrimary: { backgroundColor: colors.brand },
  spotBtnPrimaryPressed: { backgroundColor: colors.brandStrong },
  spotBtnGhost: { backgroundColor: colors.brandTint },
  spotBtnGhostPressed: { backgroundColor: colors.brandTintStrong },
  spotBtnText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brandStrong },
  spotBtnTextPrimary: { color: colors.textOnBrand },

  peopleRow: { gap: spacing.sp4, paddingHorizontal: spacing.gutterMobile },
  person: { width: 76, alignItems: 'center', gap: 2 },
  personName: { marginTop: spacing.sp1, fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textTitle },
  personCaption: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },

  inlineEmpty: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, padding: spacing.sp4, borderRadius: radius.xl, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle },
  inlineEmptyIcon: { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  inlineEmptyTitle: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  inlineEmptyText: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
})
