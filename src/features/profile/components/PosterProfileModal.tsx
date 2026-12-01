import { useEffect, useState } from 'react'
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import { getPosterPerformanceOf, getReputationOf } from '../../../api/reviews'
import type { MyReputationResponse, PosterPerformance } from '../../../api/reviews'
import { getPublicProfile } from '../../../api/users'
import type { PublicProfileResponse } from '../../../api/users'
import { ApiError } from '../../../api/client'
import { Avatar } from '../../../components/Avatar'
import { Button } from '../../../components/Button'
import { colors, spacing, typography } from '../../../theme/tokens'
import { PosterPublicCard } from './PublicProfileCards'

interface PosterProfileModalProps {
  posterId: string
  onClose: () => void
}

/**
 * Hop thoai ho so cong khai cua Poster khi Tasker bam avatar Poster (2026-11-11, khop web PosterProfileDialog.tsx): tai ho so
 * cong khai + diem uy tin + so viec hoan tat roi hien PosterPublicCard. Mo hop thoai la 1 luot xem ho so (backend dem khi goi
 * GET /users/{id}). Diem/so viec tai that bai thi chi bo phan do.
 */
export function PosterProfileModal({ posterId, onClose }: PosterProfileModalProps) {
  const [profile, setProfile] = useState<PublicProfileResponse | null>(null)
  const [reputation, setReputation] = useState<MyReputationResponse | null>(null)
  const [performance, setPerformance] = useState<PosterPerformance | undefined>(undefined)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getPublicProfile(posterId)
      .then((p) => { if (!cancelled) setProfile(p) })
      .catch((err) => {
        if (cancelled) return
        setError(err instanceof ApiError && err.code === 'USR-404-PROFILE_NOT_FOUND'
          ? 'Người đăng việc này chưa tạo hồ sơ.'
          : err instanceof ApiError ? err.message : 'Không tải được hồ sơ. Kiểm tra mạng rồi thử lại.')
      })
    getReputationOf(posterId).then((r) => { if (!cancelled) setReputation(r) }).catch(() => {})
    getPosterPerformanceOf(posterId).then((p) => { if (!cancelled) setPerformance(p) }).catch(() => {})
    return () => { cancelled = true }
  }, [posterId])

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <Text style={styles.title}>Hồ sơ người đăng việc</Text>
        </View>
        <ScrollView contentContainerStyle={styles.body}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {!error && !profile ? <ActivityIndicator color={colors.brand} /> : null}
          {profile ? <PosterPublicCard profile={profile} reputation={reputation?.asPoster} performance={performance} /> : null}
        </ScrollView>
        <View style={styles.footer}>
          <Button variant="secondary" onPress={onClose}>Đóng</Button>
        </View>
      </SafeAreaView>
    </Modal>
  )
}

interface PosterAvatarButtonProps {
  /** Ma tai khoan Poster; null/undefined = chua biet, avatar hien binh thuong va khong bam duoc. */
  accountId: string | null | undefined
  name: string
  src?: string | null
  size: number
}

/** Avatar Poster bam duoc (2026-11-11): bam vao mo PosterProfileModal. Khong co accountId thi chi la Avatar tinh. */
export function PosterAvatarButton({ accountId, name, src, size }: PosterAvatarButtonProps) {
  const [open, setOpen] = useState(false)
  if (!accountId) return <Avatar name={name} src={src ?? null} size={size} />
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Xem hồ sơ của ${name}`}>
        <Avatar name={name} src={src ?? null} size={size} />
      </Pressable>
      {open ? <PosterProfileModal posterId={accountId} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgApp },
  header: { paddingHorizontal: spacing.gutterMobile, paddingVertical: spacing.sp3 },
  title: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, color: colors.textTitle },
  body: { paddingHorizontal: spacing.gutterMobile, paddingBottom: spacing.sp4, gap: spacing.sp3 },
  error: { fontFamily: typography.fontMedium, color: colors.danger, fontSize: typography.sm.fontSize },
  footer: { paddingHorizontal: spacing.gutterMobile, paddingVertical: spacing.sp3 },
})
