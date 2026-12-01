import { Image, Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from './Pressable'
import { Feather } from '@expo/vector-icons'
import { colors, radius, spacing, typography } from '../theme/tokens'

export interface TaskInfoRow {
  label: string
  value: string
}

interface Props {
  visible: boolean
  onClose: () => void
  title: string
  subtitle?: string
  description: string
  imageUrls: string[]
  rows: TaskInfoRow[]
}

/** Tuong duong dialog "Xem chi tiet" (TaskDetailDialog) cua web - dung chung cho Poster va Tasker. */
export function TaskInfoModal({ visible, onClose, title, subtitle, description, imageUrls, rows }: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{title}</Text>
              {subtitle ? <Text style={styles.sub}>{subtitle}</Text> : null}
            </View>
            <Pressable onPress={onClose} hitSlop={12}><Feather name="x" size={22} color={colors.textMuted} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body}>
            {imageUrls.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sp2 }}>
                {imageUrls.map((u) => <Image key={u} source={{ uri: u }} style={styles.image} resizeMode="cover" />)}
              </ScrollView>
            ) : null}
            <Text style={styles.description}>{description}</Text>
            {rows.map((r) => (
              <View key={r.label} style={styles.row}>
                <Text style={styles.rowLabel}>{r.label}</Text>
                <Text style={styles.rowValue}>{r.value}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '88%', backgroundColor: colors.surfaceCard, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, padding: spacing.sp4, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  title: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  sub: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  body: { padding: spacing.sp4, gap: spacing.sp3 },
  image: { width: 220, height: 160, borderRadius: radius.md },
  description: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, color: colors.textBody, lineHeight: typography.body.lineHeight },
  row: { gap: 2, paddingTop: spacing.sp3, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  rowLabel: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  rowValue: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
})
