import { StyleSheet, Text, View } from 'react-native'
import type { StyleProp, ViewStyle } from 'react-native'
import { Feather } from '@expo/vector-icons'
import type { PosterPerformance, ReputationView, TaskerPerformance } from '../../../api/reviews'
import type { PublicProfileResponse } from '../../../api/users'
import { Avatar } from '../../../components/Avatar'
import { Badge } from '../../../components/Badge'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { summarizeAvailabilityLines } from '../../../utils/availabilitySummary'
import { LOCATION_TYPE_OPTIONS } from '../../../utils/locationType'

// The ho so cong khai theo vai (tach tu ProfileScreen.tsx 2026-11-11 de dung lai o hop thoai xem ho so Poster):
// TaskerPublicCard = Poster xem Tasker, PosterPublicCard = Tasker xem Poster. Khop web PublicProfileView.tsx.

/**
 * Hang chip cua Tasker: "Da xac minh danh tinh" (KYC VERIFIED), "% hoan tat", "Dung gio %" (khop web TaskerStatBadges) - dung
 * chung cho the cong khai va header "Ho so cua toi". Phan tram chi hien khi co du lieu; khong chip nao thi khong render gi.
 * identityVerified bo trong (mac dinh false) = khong hien chip xac minh: header "Ho so cua toi" cua Tasker chi giu 2 chip
 * phan tram (2026-11-15), the cong khai (Poster xem Tasker) van truyen vao.
 * 2026-11-15: moi chip 1 mau rieng (xac minh = slate, hoan tat = teal, dung gio = amber) thay vi cung 1 mau xanh;
 * align "center" de can giua khi dat duoi ten o dau trang can giua.
 */
export function TaskerStatBadges({ identityVerified = false, performance, align = 'start', style }: {
  identityVerified?: boolean
  performance?: TaskerPerformance
  align?: 'start' | 'center'
  style?: StyleProp<ViewStyle>
}) {
  const completion = performance?.completionRatePercent
  const onTime = performance?.onTimeRatePercent
  if (!identityVerified && completion == null && onTime == null) return null
  return (
    <View style={[styles.badges, align === 'center' && styles.badgesCenter, style]}>
      {identityVerified ? <StatPill tone="slate" icon="shield">Đã xác minh danh tính</StatPill> : null}
      {completion != null ? <StatPill tone="teal" icon="check-circle">{`${completion}% hoàn tất`}</StatPill> : null}
      {onTime != null ? <StatPill tone="amber" icon="clock">{`Đúng giờ ${onTime}%`}</StatPill> : null}
    </View>
  )
}

// Cap mau nen/chu cua chip chi so - lay tu token (slate = info, teal = brand, amber = money), du tuong phan chu tren nen nhat.
const PILL_TONES = {
  slate: { bg: colors.infoTint, fg: colors.info },
  teal: { bg: colors.brandTintStrong, fg: colors.brandStrong },
  amber: { bg: colors.moneyTintStrong, fg: colors.textOnMoney },
} as const

/** Chip chi so cua Tasker: nen nhat + icon + chu dam cung tong mau. */
function StatPill({ tone, icon, children }: { tone: keyof typeof PILL_TONES, icon: keyof typeof Feather.glyphMap, children: string }) {
  const { bg, fg } = PILL_TONES[tone]
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Feather name={icon} size={13} color={fg} />
      <Text style={[styles.pillText, { color: fg }]} numberOfLines={1}>{children}</Text>
    </View>
  )
}

/** Hang thong tin phu (khu vuc, loai dia diem, so viec...) xep ngang, tu xuong dong - giong hang meta cua web PublicProfileView. */
function MetaList({ items }: { items: { icon: keyof typeof Feather.glyphMap, text: string }[] }) {
  if (items.length === 0) return null
  return (
    <View style={styles.metaWrap}>
      {items.map((item) => (
        <View key={item.text} style={styles.metaItem}>
          <Feather name={item.icon} size={13} color={colors.textMuted} />
          <Text style={styles.metaText}>{item.text}</Text>
        </View>
      ))}
    </View>
  )
}

/** Khoang gia cua 1 nhom dich vu, vd "150.000₫ – 300.000₫"; null khi Tasker khong khai gia (khop web PublicProfileView.tsx). */
function priceRangeLabel(priceMin: number | null | undefined, priceMax: number | null | undefined): string | null {
  if (priceMin == null && priceMax == null) return null
  const fmt = (value: number | null | undefined) => (value != null ? `${value.toLocaleString('vi-VN')}₫` : '—')
  return `${fmt(priceMin)} – ${fmt(priceMax)}`
}

/**
 * The Poster nhin tu Tasker (khop web PublicProfileView.tsx, role "poster", 2026-11-10): ten, diem sao kem luot danh gia,
 * khu vuc, loai dia diem, so viec da hoan tat, gioi thieu va nhom viec thuong thue. Khong co thong tin lien lac, dia chi
 * cu the hay luu y khi toi nha.
 */
export function PosterPublicCard({ profile, reputation, performance }: { profile: PublicProfileResponse, reputation?: ReputationView, performance?: PosterPerformance }) {
  const name = profile.fullName || 'Chưa đặt tên'
  const hasRating = reputation != null && reputation.averageScore != null && reputation.reviewCount > 0
  const locationTypeLabel = LOCATION_TYPE_OPTIONS.find((o) => o.value === profile.locationType)?.label
  const jobCategories = profile.jobCategoryNames ?? []
  const metaItems: { icon: 'map-pin' | 'home' | 'briefcase', text: string }[] = []
  if (profile.operatingArea) metaItems.push({ icon: 'map-pin', text: profile.operatingArea })
  if (locationTypeLabel) metaItems.push({ icon: 'home', text: locationTypeLabel })
  if (performance) metaItems.push({ icon: 'briefcase', text: `${performance.completedCount} việc đã hoàn tất` })

  return (
    <View style={styles.previewCard}>
      <View style={styles.hero}>
        <Avatar name={name} src={profile.avatarUrl} size={72} />
        <View style={styles.heroText}>
          <Text style={styles.cardTitle}>{name}</Text>
          {hasRating
            ? (
                <Text style={styles.muted}>
                  <Feather name="star" size={13} color={colors.brandStrong} /> <Text style={styles.dataValue}>{(Math.round(reputation.averageScore! * 10) / 10).toFixed(1)}</Text> ({reputation.reviewCount})
                </Text>
              )
            : <Text style={styles.muted}>Chưa có đánh giá</Text>}
        </View>
      </View>
      <MetaList items={metaItems} />
      <Text style={styles.sectionLabel}>GIỚI THIỆU</Text>
      <Text style={profile.bio ? styles.bioText : styles.hint}>{profile.bio || 'Chưa có giới thiệu bản thân'}</Text>
      {jobCategories.length > 0 ? (
        <>
          <Text style={styles.sectionLabel}>THƯỜNG THUÊ VIỆC</Text>
          <View style={styles.badges}>
            {jobCategories.map((categoryName) => <Badge key={categoryName} tone="neutral" icon="clipboard">{categoryName}</Badge>)}
          </View>
        </>
      ) : null}
    </View>
  )
}

/**
 * The nang luc Tasker nhin tu Poster (khop web PublicProfileView.tsx, role "tasker", 2026-11-10): ten, diem sao kem
 * luot danh gia, % hoan tat, % dung gio, khu vuc, ban kinh uu tien, gio ranh, so viec da hoan tat, gioi thieu, nhom
 * dich vu da xac minh kem khoang gia. Khong co thong tin lien lac; % chi hien khi da co du lieu (khac null).
 */
export function TaskerPublicCard({ profile, reputation, performance }: { profile: PublicProfileResponse, reputation?: ReputationView, performance?: TaskerPerformance }) {
  const name = profile.fullName || 'Chưa đặt tên'
  const skills = profile.verifiedSkills ?? []
  const availabilityLines = summarizeAvailabilityLines(profile.availability ?? [])
  const isFlexible = profile.availabilityMode === 'FLEXIBLE'
  const hasRating = reputation != null && reputation.averageScore != null && reputation.reviewCount > 0
  const metaItems: { icon: 'map-pin' | 'crosshair' | 'briefcase', text: string }[] = []
  if (profile.operatingArea) metaItems.push({ icon: 'map-pin', text: profile.operatingArea })
  if (profile.preferredRadiusKm != null) metaItems.push({ icon: 'crosshair', text: `Bán kính ưu tiên ${profile.preferredRadiusKm} km` })
  if (performance) metaItems.push({ icon: 'briefcase', text: `${performance.completedCount} việc đã hoàn tất` })

  return (
    <View style={styles.previewCard}>
      <View style={styles.hero}>
        <Avatar name={name} src={profile.avatarUrl} size={72} />
        <View style={styles.heroText}>
          <Text style={styles.cardTitle}>{name}</Text>
          {hasRating
            ? (
                <Text style={styles.muted}>
                  <Feather name="star" size={13} color={colors.brandStrong} /> <Text style={styles.dataValue}>{(Math.round(reputation.averageScore! * 10) / 10).toFixed(1)}</Text> ({reputation.reviewCount})
                </Text>
              )
            : <Text style={styles.muted}>Chưa có đánh giá</Text>}
        </View>
      </View>
      {/* Chip dat duoi hang avatar (khong nhet canh avatar) de khoi bi xuong dong lon xon tren man hep. */}
      <TaskerStatBadges identityVerified={profile.identityVerified === true} performance={performance} style={styles.noTopMargin} />
      <MetaList items={metaItems} />
      <Text style={styles.sectionLabel}>GIỚI THIỆU</Text>
      <Text style={profile.bio ? styles.bioText : styles.hint}>{profile.bio || 'Chưa có giới thiệu bản thân'}</Text>
      {skills.length > 0 ? (
        <>
          <Text style={styles.sectionLabel}>KỸ NĂNG ĐÃ XÁC MINH</Text>
          {skills.map((s) => {
            const price = priceRangeLabel(s.priceMin, s.priceMax)
            return (
              <View key={s.categoryId} style={styles.skillCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.dataValue}>{s.categoryName}</Text>
                  <Feather name="check-circle" size={16} color={colors.success} />
                </View>
                {s.yearsExperience != null ? <Text style={styles.hint}>{`${s.yearsExperience} năm kinh nghiệm`}</Text> : null}
                {price ? <Text style={styles.dataValue}>{price}</Text> : null}
              </View>
            )
          })}
        </>
      ) : null}
      {isFlexible || availabilityLines.length > 0 ? (
        <>
          <Text style={styles.sectionLabel}>LỊCH LÀM VIỆC</Text>
          {isFlexible
            ? <Text style={styles.muted}><Feather name="clock" size={13} /> Giờ linh hoạt — nhận việc bất cứ lúc nào</Text>
            : availabilityLines.map((line) => <Text key={line} style={styles.muted}><Feather name="clock" size={13} /> {line}</Text>)}
        </>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  previewCard: { gap: spacing.sp3, padding: spacing.sp4, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.brand, backgroundColor: colors.surfaceCard, alignItems: 'stretch' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp4 },
  heroText: { flex: 1, gap: spacing.sp1 },
  cardTitle: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  muted: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  dataValue: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody, flexShrink: 1, textAlign: 'right' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp2, marginTop: spacing.sp3 },
  badgesCenter: { justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.sp3, paddingVertical: 5, borderRadius: radius.pill },
  pillText: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight },
  sectionLabel: { fontFamily: typography.fontMedium, fontSize: typography.label.fontSize, color: colors.textMuted },
  bioText: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  hint: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textFaint },
  skillCard: { gap: spacing.sp1, padding: spacing.sp3, borderRadius: radius.md, backgroundColor: colors.bgSunken },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sp3 },
  noTopMargin: { marginTop: 0 },
  metaWrap: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sp4, rowGap: spacing.sp2 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp1, maxWidth: '100%' },
  metaText: { flexShrink: 1, fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
})
