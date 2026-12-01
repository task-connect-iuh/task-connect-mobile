import { useEffect, useState } from 'react'
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import { getReputationOf, getTaskerPerformanceOf } from '../../../api/reviews'
import type { MyReputationResponse, TaskerPerformance } from '../../../api/reviews'
import { getPublicProfile } from '../../../api/users'
import type { PublicProfileResponse } from '../../../api/users'
import { ApiError } from '../../../api/client'
import { Avatar } from '../../../components/Avatar'
import { Button } from '../../../components/Button'
import { colors, spacing, typography } from '../../../theme/tokens'
import { PosterProfileModal } from './PosterProfileModal'
import { TaskerPublicCard } from './PublicProfileCards'

/**
 * Hop thoai ho so cong khai cua Tasker khi Poster bam avatar Tasker o khung chat (2026-11-11, khop web
 * CounterpartProfileDialog.tsx): tai ho so + diem uy tin + chi so hieu suat roi hien TaskerPublicCard. Mo hop thoai la 1 luot
 * xem ho so (backend dem khi goi GET /users/{id}). Chi hien ho so cong khai - do khop voi cong viec nam o thanh "N% khop ky
 * nang" tren the ung vien (TaskerFitBar), khong nam o day.
 */
function TaskerProfileModal({ taskerId, onClose }: { taskerId: string, onClose: () => void }) {
  const [profile, setProfile] = useState<PublicProfileResponse | null>(null)
  const [reputation, setReputation] = useState<MyReputationResponse | null>(null)
  const [performance, setPerformance] = useState<TaskerPerformance | undefined>(undefined)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getPublicProfile(taskerId)
      .then((p) => { if (!cancelled) setProfile(p) })
      .catch((err) => {
        if (cancelled) return
        setError(err instanceof ApiError && err.code === 'USR-404-PROFILE_NOT_FOUND'
          ? 'Người nhận việc này chưa tạo hồ sơ.'
          : err instanceof ApiError ? err.message : 'Không tải được hồ sơ. Kiểm tra mạng rồi thử lại.')
      })
    getReputationOf(taskerId).then((r) => { if (!cancelled) setReputation(r) }).catch(() => {})
    getTaskerPerformanceOf(taskerId).then((p) => { if (!cancelled) setPerformance(p) }).catch(() => {})
    return () => { cancelled = true }
  }, [taskerId])

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <Text style={styles.title}>Hồ sơ người nhận việc</Text>
        </View>
        <ScrollView contentContainerStyle={styles.body}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {!error && !profile ? <ActivityIndicator color={colors.brand} /> : null}
          {profile ? <TaskerPublicCard profile={profile} reputation={reputation?.asTasker} performance={performance} /> : null}
        </ScrollView>
        <View style={styles.footer}>
          <Button variant="secondary" onPress={onClose}>Đóng</Button>
        </View>
      </SafeAreaView>
    </Modal>
  )
}

interface CounterpartAvatarButtonProps {
  /** Ma tai khoan doi phuong; null/undefined = chua biet, avatar hien binh thuong va khong bam duoc. */
  accountId: string | null | undefined
  /** Vai cua NGUOI DANG XEM trong cuoc tro chuyen: TASKER thi doi phuong la Poster va nguoc lai. */
  viewerRole: string | null | undefined
  name: string
  src?: string | null
  size: number
}

/**
 * Avatar doi phuong bam duoc o khung chat (2026-11-11): Tasker bam -> ho so cong khai cua Poster, Poster bam -> ho so cong
 * khai cua Tasker. Chua biet accountId hoac vai thi chi la Avatar tinh.
 */
export function CounterpartAvatarButton({ accountId, viewerRole, name, src, size }: CounterpartAvatarButtonProps) {
  const [open, setOpen] = useState(false)
  if (!accountId || (viewerRole !== 'TASKER' && viewerRole !== 'POSTER')) return <Avatar name={name} src={src ?? null} size={size} />
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Xem hồ sơ của ${name}`}>
        <Avatar name={name} src={src ?? null} size={size} />
      </Pressable>
      {open
        ? (viewerRole === 'TASKER'
            ? <PosterProfileModal posterId={accountId} onClose={() => setOpen(false)} />
            : <TaskerProfileModal taskerId={accountId} onClose={() => setOpen(false)} />)
        : null}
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
