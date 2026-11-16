import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native'
import { Feather } from '@expo/vector-icons'
import { ApiError } from '../../../api/client'
import { getPrivateNote, savePrivateNote } from '../../../api/chat'
import { BottomSheet } from '../../../components/BottomSheet'
import { Button } from '../../../components/Button'
import { toast } from '../../../stores/toastStore'
import { borderWidth, colors, radius, spacing, typography } from '../../../theme/tokens'

// Khop @Size(max = 2000) cua SavePrivateNoteRequest.java (BE).
const NOTE_MAX_LENGTH = 2000

interface PrivateNoteSheetProps {
  visible: boolean
  applicationId: string
  onClose: () => void
  /** Bao lai man chat co ghi chu hay khong (cham tren nut "Ghi chú của bạn") sau moi lan tai/luu. */
  onHasNoteChange: (hasNote: boolean) => void
}

/**
 * Tam "Ghi chu cua ban" (2026-11-09, dong bo the PrivateNoteCard.tsx ben web): moi ben tu ghi chu cho
 * chinh minh, doi phuong khong thay, khong phai can cu khieu nai. Mobile luu bang nut "Lưu ghi chú";
 * dong tam khi con thay doi chua luu thi tu luu luon de khong mat chu.
 */
export function PrivateNoteSheet({ visible, applicationId, onClose, onHasNoteChange }: PrivateNoteSheetProps) {
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState('')
  // Noi dung da luu tren server - so sanh de biet con thay doi chua luu hay khong.
  const savedRef = useRef('')

  // Tai lai moi lan mo tam (co the vua sua tren web).
  useEffect(() => {
    if (!visible) return
    let live = true
    setLoading(true)
    setLoadError('')
    getPrivateNote(applicationId)
      .then((note) => {
        if (!live) return
        savedRef.current = note.content
        setContent(note.content)
        onHasNoteChange(note.content.length > 0)
      })
      .catch((error) => { if (live) setLoadError(error instanceof ApiError ? error.message : 'Không tải được ghi chú.') })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, applicationId])

  const dirty = content.trim() !== savedRef.current

  /** Gui noi dung len server; closeAfter=true thi dong tam khi luu xong. */
  const save = (closeAfter: boolean) => {
    if (!dirty) {
      if (closeAfter) onClose()
      return
    }
    setSaving(true)
    savePrivateNote(applicationId, content)
      .then((response) => {
        savedRef.current = response.content
        setContent(response.content)
        onHasNoteChange(response.content.length > 0)
        toast.success(response.content ? 'Đã lưu ghi chú.' : 'Đã xoá ghi chú.')
        if (closeAfter) onClose()
      })
      .catch((error) => toast.danger(error instanceof ApiError ? error.message : 'Không lưu được ghi chú.'))
      .finally(() => setSaving(false))
  }

  /** Dong tam: con thay doi chua luu (va da tai xong) thi luu truoc roi moi dong. */
  const handleClose = () => {
    if (saving) return
    if (!loading && !loadError && dirty) {
      save(true)
      return
    }
    onClose()
  }

  return (
    <BottomSheet visible={visible} title="Ghi chú của bạn" onClose={handleClose}>
      <View style={styles.hint}>
        <Feather name="lock" size={13} color={colors.textMuted} />
        <Text style={styles.hintText}>Chỉ mình bạn thấy, không dùng làm căn cứ khiếu nại.</Text>
      </View>
      {loading ? (
        <ActivityIndicator color={colors.brand} />
      ) : loadError ? (
        <Text style={styles.error}>{loadError}</Text>
      ) : (
        <>
          <TextInput
            value={content}
            onChangeText={setContent}
            multiline
            maxLength={NOTE_MAX_LENGTH}
            placeholder="Ví dụ: mã cổng, chỗ đậu xe, dụng cụ cần mang…"
            placeholderTextColor={colors.textMuted}
            textAlignVertical="top"
            editable={!saving}
            accessibilityLabel="Ghi chú riêng cho hội thoại này"
            style={styles.input}
          />
          <Text style={styles.counter}>{content.length}/{NOTE_MAX_LENGTH}</Text>
          <Button onPress={() => save(true)} loading={saving} disabled={saving || !dirty}>Lưu ghi chú</Button>
        </>
      )}
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  hint: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp1 },
  hintText: { flexShrink: 1, fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  input: {
    minHeight: 140, maxHeight: 260, padding: spacing.sp3,
    borderWidth: borderWidth.base, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.bgApp,
    fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody,
  },
  counter: { alignSelf: 'flex-end', fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  error: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.danger },
})
