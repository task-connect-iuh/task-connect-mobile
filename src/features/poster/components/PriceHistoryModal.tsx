import { useEffect, useState } from 'react'
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import { getPriceHistory } from '../../../api/negotiation'
import type { PriceHistoryEntry } from '../../../api/negotiation'
import { ApiError } from '../../../api/client'
import { Alert } from '../../../components/Alert'
import { Badge } from '../../../components/Badge'
import { useAuthStore } from '../../../stores/authStore'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { formatShortDateTime } from '../../../utils/taskForm'
import { formatVnd } from '../taskStatus'

interface Props {
  visible: boolean
  applicationId: string
  taskerName: string
  onClose: () => void
}

/** "Lich su gia" cua 1 ung vien (nut tren the ung vien, nhu web) - goc nhin Poster. */
export function PriceHistoryModal({ visible, applicationId, taskerName, onClose }: Props) {
  const viewerId = useAuthStore((s) => s.session?.account.id) ?? ''
  const [entries, setEntries] = useState<PriceHistoryEntry[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!visible) return
    setEntries(null)
    setError('')
    getPriceHistory(applicationId)
      .then((h) => setEntries([...h].sort((a, b) => a.createdAt.localeCompare(b.createdAt))))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Không tải được lịch sử giá.'))
  }, [visible, applicationId])

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Lịch sử giá</Text>
              <Text style={styles.sub}>Với {taskerName}</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={12}><Feather name="x" size={22} color={colors.textMuted} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body}>
            {error ? <Alert tone="danger" title="Không tải được dữ liệu">{error}</Alert> : null}
            {!error && entries == null ? <ActivityIndicator color={colors.brand} /> : null}
            {entries?.length === 0 ? <Text style={styles.sub}>Chưa có đề xuất giá nào. Giá hiện tại là giá ứng tuyển ban đầu.</Text> : null}
            {entries?.map((e) => {
              const mine = e.createdByAccountId === viewerId
              return (
                <View key={e.id} style={styles.row}>
                  <View style={styles.rowTop}>
                    <Text style={styles.who}>{mine ? 'Bạn đề xuất' : `${taskerName} đề xuất`}</Text>
                    <Text style={styles.amount}>{formatVnd(e.amount)}</Text>
                  </View>
                  <View style={styles.rowTop}>
                    <Badge tone={e.status === 'ACCEPTED' ? 'success' : e.status === 'REJECTED' ? 'danger' : e.status === 'WITHDRAWN' ? 'neutral' : 'warning'}>
                      {e.status === 'ACCEPTED' ? 'Đã đồng ý' : e.status === 'REJECTED' ? 'Đã từ chối' : e.status === 'WITHDRAWN' ? 'Đã thu hồi' : mine ? 'Chờ Tasker' : 'Chờ bạn trả lời'}
                    </Badge>
                    <Text style={styles.sub}>{formatShortDateTime(e.createdAt)}</Text>
                  </View>
                  {e.note ? <Text style={styles.note}>{`“${e.note}”`}</Text> : null}
                </View>
              )
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '80%', backgroundColor: colors.surfaceCard, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, padding: spacing.sp4, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  title: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  sub: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  body: { padding: spacing.sp4, gap: spacing.sp3 },
  row: { gap: spacing.sp2, padding: spacing.sp3, borderRadius: radius.md, backgroundColor: colors.bgSunken },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sp2 },
  who: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  amount: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  note: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, fontStyle: 'italic' },
})
