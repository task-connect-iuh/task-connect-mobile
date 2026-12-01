import { Image, Modal, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Avatar } from '../../../components/Avatar'
import { BottomSheet, SheetAction } from '../../../components/BottomSheet'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import type { AvatarSource } from '../useAvatarUpload'

interface ProfileAvatarSheetProps {
  visible: boolean
  name: string
  avatarUrl: string | null
  /** Ho so da ton tai thi moi doi anh duoc (anh luu thang vao ho so). */
  canChangePhoto: boolean
  /** Dong 1 cau duoi ten, theo vai dang dung. */
  caption: string
  onClose: () => void
  onViewPhoto: () => void
  onPick: (source: AvatarSource) => void
  onPreviewPublic: () => void
  onEditInfo: () => void
}

/**
 * Menu mo khi bam avatar o man Ho so (2026-11-15): anh lon + ten o dau, roi cac thao tac nhanh - xem anh to, chup anh moi,
 * chon tu thu vien, xem ho so nhu nguoi khac thay, sua thong tin ca nhan.
 */
export function ProfileAvatarSheet({ visible, name, avatarUrl, canChangePhoto, caption, onClose, onViewPhoto, onPick, onPreviewPublic, onEditInfo }: ProfileAvatarSheetProps) {
  return (
    <BottomSheet visible={visible} title="Ảnh đại diện" onClose={onClose}>
      <View style={styles.preview}>
        <Avatar name={name} src={avatarUrl} size={96} />
        <Text style={styles.name} numberOfLines={1}>{name}</Text>
        <Text style={styles.caption}>{caption}</Text>
      </View>
      {avatarUrl ? <SheetAction icon="maximize-2" label="Xem ảnh đại diện" onPress={onViewPhoto} /> : null}
      <SheetAction icon="camera" label="Chụp ảnh mới" disabled={!canChangePhoto} onPress={() => onPick('camera')} />
      <SheetAction icon="image" label="Chọn từ thư viện" disabled={!canChangePhoto} onPress={() => onPick('library')} />
      {!canChangePhoto ? <Text style={styles.hint}>Tạo hồ sơ ở Cài đặt trước khi đổi ảnh.</Text> : null}
      <View style={styles.divider} />
      <SheetAction icon="eye" label="Xem hồ sơ như người khác thấy" onPress={onPreviewPublic} />
      <SheetAction icon="edit-2" label="Sửa thông tin cá nhân" onPress={onEditInfo} />
    </BottomSheet>
  )
}

/** Xem anh dai dien toan man hinh tren nen toi - cham bat ky dau hoac nut X de dong. */
export function AvatarViewer({ visible, uri, name, onClose }: { visible: boolean, uri: string | null, name: string, onClose: () => void }) {
  const insets = useSafeAreaInsets()
  return (
    <Modal visible={visible && !!uri} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable noFeedback style={styles.viewerRoot} onPress={onClose} accessibilityLabel="Đóng ảnh">
        <View style={[styles.viewerTop, { paddingTop: insets.top + spacing.sp3 }]}>
          <Text style={styles.viewerName} numberOfLines={1}>{name}</Text>
          <Pressable onPress={onClose} hitSlop={12} style={styles.viewerClose} accessibilityLabel="Đóng">
            <Feather name="x" size={22} color={colors.white} />
          </Pressable>
        </View>
        {uri ? <Image source={{ uri }} style={styles.viewerImage} resizeMode="contain" /> : null}
      </Pressable>
    </Modal>
  )
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center', gap: spacing.sp1, paddingBottom: spacing.sp2 },
  name: { marginTop: spacing.sp2, fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  caption: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, textAlign: 'center' },
  hint: { paddingHorizontal: spacing.sp3, fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textFaint },
  divider: { height: 1, backgroundColor: colors.borderSubtle },

  viewerRoot: { flex: 1, backgroundColor: 'rgba(4,10,8,0.94)', justifyContent: 'center' },
  viewerTop: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, paddingHorizontal: spacing.sp4 },
  viewerName: { flex: 1, fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.white },
  viewerClose: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  viewerImage: { width: '100%', aspectRatio: 1 },
})
