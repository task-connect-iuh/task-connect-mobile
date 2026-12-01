import { useState } from 'react'
import { StyleSheet, Text, TextInput, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Avatar } from '../../../components/Avatar'
import { HeaderBell } from '../../../components/HeaderBell'
import { AccountMenuSheet } from './AccountMenuSheet'
import { colors, radius, spacing, typography } from '../../../theme/tokens'

export interface HeroStat {
  label: string
  value: number
  /** Danh dau so can chu y (can xu ly) - to mau danger khi > 0. */
  alert?: boolean
  onPress?: () => void
}

interface HomeHeroProps {
  greeting: string
  name: string
  avatarUrl?: string | null
  /** Ten che do dang hoat dong ("Đăng việc" / "Nhận việc"). Co onRolePress = chip bam duoc de doi sang vai tro con lai; khong co = chi hien nhan (tai khoan 1 vai tro). */
  roleLabel: string
  onRolePress?: () => void
  /** O nhap THAT kieu thanh tim kiem Grab: go noi dung roi bam mui ten/Enter -> onSubmit(noi dung da trim, co the rong) mo man hanh dong chinh kem noi dung do (Poster: Dang viec voi tieu de dien san, Tasker: Tim viec voi tu khoa). */
  entry: { placeholder: string, icon: keyof typeof Feather.glyphMap, onSubmit: (text: string) => void }
  /** Hien dau tich "da xac minh" canh ten (Tasker da KYC VERIFIED). */
  verified?: boolean
  stats: HeroStat[]
}

/** Dau trang Tong quan kieu Grab: nen teal dam bo tron day; hang 1 avatar (bam mo menu tai khoan) + loi chao/ten/chip che do + chuong, hang 2 o loi vao dang thanh tim kiem, ba o so lieu noi de len mep duoi. */
export function HomeHero({ greeting, name, avatarUrl, roleLabel, onRolePress, entry, verified, stats }: HomeHeroProps) {
  const insets = useSafeAreaInsets()
  const [entryText, setEntryText] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)

  /** Gui noi dung o nhap sang man dich roi xoa o (quay lai Tong quan thay o trong). */
  const submitEntry = () => {
    entry.onSubmit(entryText.trim())
    setEntryText('')
  }

  return (
    <View>
      <View style={[styles.hero, { paddingTop: insets.top + spacing.sp4 }]}>
        <View style={styles.topRow}>
          <Pressable onPress={() => setMenuOpen(true)} hitSlop={6} accessibilityRole="button" accessibilityLabel="Mở menu tài khoản">
            <Avatar name={name} src={avatarUrl} size={52} />
          </Pressable>
          <View style={styles.greetWrap}>
            <Text style={styles.greeting} numberOfLines={1}>{greeting}</Text>
            <View style={styles.nameRow}>
              <Text style={styles.name} numberOfLines={1}>{name}</Text>
              {verified ? <Feather name="check-circle" size={18} color={colors.teal300} accessibilityLabel="Đã xác minh danh tính" /> : null}
            </View>
            <Pressable
              onPress={onRolePress}
              disabled={!onRolePress}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={onRolePress ? `Đang ở chế độ ${roleLabel}, bấm để đổi vai trò` : `Chế độ ${roleLabel}`}
              style={({ pressed }) => [styles.roleChip, pressed && onRolePress && styles.roleChipPressed]}
            >
              <Text style={styles.roleChipText}>{`Chế độ ${roleLabel}`}</Text>
              {onRolePress ? <Feather name="repeat" size={13} color={colors.onDeep} /> : null}
            </Pressable>
          </View>
          <HeaderBell onDeep />
        </View>

        <View style={styles.entry}>
          <Feather name={entry.icon} size={20} color={colors.brand} />
          <TextInput
            style={styles.entryInput}
            value={entryText}
            onChangeText={setEntryText}
            placeholder={entry.placeholder}
            placeholderTextColor={colors.textMuted}
            returnKeyType="go"
            onSubmitEditing={submitEntry}
          />
          <Pressable onPress={submitEntry} hitSlop={6} accessibilityRole="button" accessibilityLabel="Tiếp tục" style={({ pressed }) => [styles.entryGo, pressed && styles.entryGoPressed]}>
            <Feather name="arrow-right" size={18} color={colors.textOnBrand} />
          </Pressable>
        </View>
      </View>
      <View style={styles.statRow}>
        {stats.map((s) => (
          <Pressable key={s.label} onPress={s.onPress} disabled={!s.onPress} style={({ pressed }) => [styles.stat, pressed && styles.statPressed]}>
            <Text style={[styles.statValue, s.alert && s.value > 0 && styles.statValueAlert]}>{s.value}</Text>
            <Text style={styles.statLabel} numberOfLines={2} allowFontScaling={false}>{s.label}</Text>
          </Pressable>
        ))}
      </View>
      <AccountMenuSheet visible={menuOpen} name={name} onClose={() => setMenuOpen(false)} />
    </View>
  )
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.brandDeep, borderBottomLeftRadius: radius.xl + spacing.sp4, borderBottomRightRadius: radius.xl + spacing.sp4, paddingHorizontal: spacing.gutterMobile, paddingBottom: spacing.sp12 + spacing.sp4 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  greetWrap: { flex: 1, alignItems: 'flex-start' },
  greeting: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.onDeepMuted },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2, maxWidth: '100%' },
  name: { flexShrink: 1, fontFamily: typography.fontBlack, fontSize: typography.h3.fontSize, letterSpacing: typography.h3.letterSpacing, lineHeight: typography.h3.lineHeight, color: colors.onDeep },
  roleChip: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp1, marginTop: spacing.sp1, paddingHorizontal: spacing.sp3, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.brandStrong },
  roleChipPressed: { backgroundColor: colors.brand },
  roleChipText: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.onDeep },
  entry: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, marginTop: spacing.sp5, minHeight: spacing.controlHLg, paddingLeft: spacing.sp4, paddingRight: spacing.sp2, borderRadius: radius.pill, backgroundColor: colors.surfaceCard },
  entryInput: { flex: 1, paddingVertical: spacing.sp3, fontFamily: typography.fontMedium, fontSize: typography.body.fontSize, color: colors.textTitle },
  entryGo: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  entryGoPressed: { backgroundColor: colors.brandStrong },
  statRow: { flexDirection: 'row', gap: spacing.sp3, marginTop: -(spacing.sp12), paddingHorizontal: spacing.gutterMobile },
  stat: { flex: 1, minHeight: 84, justifyContent: 'flex-start', gap: 2, paddingHorizontal: spacing.sp3, paddingVertical: spacing.sp3, borderRadius: radius.xl, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle },
  statPressed: { backgroundColor: colors.bgSunken },
  statValue: { fontFamily: typography.fontBlack, fontSize: typography.h2.fontSize, letterSpacing: typography.h2.letterSpacing, lineHeight: typography.h2.lineHeight, color: colors.brandStrong, fontVariant: ['tabular-nums'] },
  statValueAlert: { color: colors.danger },
  statLabel: { fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
})
