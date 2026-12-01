import { useEffect, useState } from 'react'
import { Linking, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import { getPublicProfile, type PublicProfileResponse } from '../../api/users'
import { getApplicationChatStatus } from '../../api/chat'
import { Avatar } from '../../components/Avatar'
import { CounterpartAvatarButton } from '../profile/components/CounterpartProfileModal'
import { Card } from '../../components/Card'
import { borderWidth, colors, radius, spacing, typography } from '../../theme/tokens'

interface AssignedPartyCardProps {
  /** "Tasker nhận việc" (Poster xem) hoac "Người đăng việc" (Tasker xem). */
  title: string
  name: string
  avatarUrl?: string | null
  /** Tai khoan ben kia neu da biet san (Poster: taskerId cua don thang). */
  accountId?: string | null
  /** Khong co accountId (Tasker: MyApplicationResponse khong kem id nguoi dang) - tra qua kenh chat cua don nay. */
  applicationId?: string | null
  /** Vai cua NGUOI DANG XEM the nay: co thi bam avatar mo ho so cong khai cua ben kia (TASKER -> Poster, POSTER -> Tasker). */
  viewerRole?: 'TASKER' | 'POSTER'
}

/**
 * The ben kia sau khi da giao viec: avatar, ten, so dien thoai (bam de goi) va loi nhac trao doi qua tin nhan.
 * Port the "Tasker nhan viec" cua TaskDetailPage.tsx (web), dung chung cho ca Poster va Tasker. So dien thoai doc
 * tu ho so cong khai (GET /users/{accountId}); Tasker khong co san id nguoi dang nen lay counterpartAccountId tu
 * GET trang thai chat cua don. Khong tai duoc thi an dong so dien thoai, the van hien.
 */
export function AssignedPartyCard({ title, name, avatarUrl, accountId, applicationId, viewerRole }: AssignedPartyCardProps) {
  const [profile, setProfile] = useState<PublicProfileResponse | null>(null)

  useEffect(() => {
    let cancelled = false
    const resolveId = accountId
      ? Promise.resolve(accountId)
      : applicationId ? getApplicationChatStatus(applicationId).then((s) => s.counterpartAccountId) : Promise.resolve(null)
    resolveId
      .then((id) => (id ? getPublicProfile(id) : null))
      .then((p) => { if (!cancelled) setProfile(p) })
      .catch(() => { if (!cancelled) setProfile(null) })
    return () => { cancelled = true }
  }, [accountId, applicationId])

  const phone = profile?.phone ?? null

  return (
    <Card>
      <View style={styles.gap}>
        <Text style={styles.heading}>{title}</Text>
        <View style={styles.personRow}>
          {viewerRole
            ? <CounterpartAvatarButton accountId={profile?.accountId ?? accountId} viewerRole={viewerRole} name={name} src={profile?.avatarUrl ?? avatarUrl ?? null} size={52} />
            : <Avatar name={name} src={profile?.avatarUrl ?? avatarUrl ?? null} size={52} />}
          <Text style={[styles.name, styles.flex1]} numberOfLines={2}>{name}</Text>
        </View>

        {phone ? (
          <Pressable
            onPress={() => { void Linking.openURL(`tel:${phone.replace(/\s+/g, '')}`) }}
            style={({ pressed }) => [styles.phoneRow, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Gọi ${name}`}
          >
            <View style={styles.phoneIcon}>
              <Feather name="phone" size={18} color={colors.brand} />
            </View>
            <View style={styles.flex1}>
              <Text style={styles.label}>Số điện thoại</Text>
              <Text style={styles.phone}>{phone}</Text>
            </View>
            <Text style={styles.callText}>Gọi</Text>
          </Pressable>
        ) : null}

        <Text style={styles.muted}>
          Hãy trao đổi qua tin nhắn trong TaskConnect để mọi thoả thuận về giá được lưu lại làm bằng chứng khi có tranh chấp.
        </Text>
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  gap: { gap: spacing.sp3 },
  flex1: { flex: 1 },
  heading: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  name: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  muted: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  phoneRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, minHeight: spacing.tapMin, padding: spacing.sp3,
    borderRadius: radius.lg, backgroundColor: colors.brandTint, borderWidth: borderWidth.hair, borderColor: colors.brandTintStrong,
  },
  phoneIcon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceCard },
  label: { fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  phone: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle, fontVariant: ['tabular-nums'] },
  callText: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.brand },
  pressed: { transform: [{ translateY: 1 }] },
})
