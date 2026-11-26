import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Feather } from '@expo/vector-icons'
import { refineClarifyingAnswers } from '../../../api/tasks'
import type { ClarifyingQuestionResponse } from '../../../api/tasks'
import { BottomSheet } from '../../../components/BottomSheet'
import { Button } from '../../../components/Button'
import { TextField } from '../../../components/TextField'
import { borderWidth, colors, radius, spacing, typography } from '../../../theme/tokens'

interface ClarifyAssistantSheetProps {
  // null = sheet dang dong.
  questions: ClarifyingQuestionResponse[] | null
  originalDescription: string
  // Goi voi mo ta HOAN CHINH (da thay the, khong phai doan can noi them) - noi goi chi viec setDescription.
  onApply: (fullDescription: string) => void
  onClose: () => void
}

/**
 * Port cua ClarifyAssistantDialog.tsx (task-connect-fe) - sheet "Hoi them" bu dap phan anh KHONG
 * chup duoc (nguyen nhan an sau trieu chung be mat, vd ong nuoc ngam vo chi thay duoc vet uot tren
 * san) bang cau hoi chi nguoi tai hien truong moi tra loi duoc (xem .claude/rules/15-ai-module.md
 * "chuc nang 4"). Khong bat buoc tra loi het - cau nao de trong bi bo qua luc ghep vao mo ta.
 */
export function ClarifyAssistantSheet({ questions, originalDescription, onApply, onClose }: ClarifyAssistantSheetProps) {
  const [answers, setAnswers] = useState<Record<number, string>>({})
  const [applying, setApplying] = useState(false)

  const list = questions ?? []
  const answeredCount = Object.values(answers).filter((a) => a.trim()).length

  // Cach ghep tho du phong khi AI khong viet lai duoc (het quota/loi mang) - van dung duoc du khong tu nhien bang.
  const fallbackMerge = (answered: { questionText: string, answer: string }[]) => {
    const appended = answered.map((a) => `${a.questionText} ${a.answer}.`).join(' ')
    return originalDescription.trim() ? `${originalDescription.trim()} ${appended}` : appended
  }

  const handleApply = async () => {
    const answered = list
      .map((q, i) => ({ questionText: q.text, answer: answers[i]?.trim() ?? '' }))
      .filter((a) => a.answer)
    setApplying(true)
    try {
      const result = await refineClarifyingAnswers(originalDescription, answered)
      onApply(result.available && result.refinedDescription ? result.refinedDescription : fallbackMerge(answered))
    } catch {
      onApply(fallbackMerge(answered))
    } finally {
      setApplying(false)
      setAnswers({})
    }
  }

  const handleClose = () => {
    setAnswers({})
    onClose()
  }

  return (
    <BottomSheet visible={!!questions} title="Trợ lý TaskConnect" onClose={handleClose}>
      <View style={styles.introRow}>
        <View style={styles.avatar}>
          <Feather name="zap" size={20} color={colors.onDeep} />
        </View>
        <Text style={styles.introText}>
          Mình đã xem ảnh nhưng mô tả có thể chưa đủ chi tiết để Tasker báo giá đúng. Bạn đang ở đó, chắc chắn biết rõ hơn mình — câu nào chưa chắc thì cứ để trống.
        </Text>
      </View>

      {list.map((q, i) => (
        <View key={q.key} style={styles.qBlock}>
          <View style={styles.qBubble}>
            <Text style={styles.qText}>{q.text}</Text>
          </View>
          <TextField
            label="Bạn trả lời"
            placeholder={q.placeholder}
            value={answers[i] ?? ''}
            onChangeText={(v) => setAnswers((prev) => ({ ...prev, [i]: v }))}
            maxLength={200}
            editable={!applying}
          />
        </View>
      ))}

      <Text style={styles.countText}>{`${answeredCount}/${list.length} câu đã trả lời`}</Text>
      <View style={styles.rowButtons}>
        <View style={styles.flex1}><Button variant="ghost" onPress={handleClose} disabled={applying}>Để sau</Button></View>
        <View style={styles.flex1}><Button onPress={() => void handleApply()} loading={applying} disabled={answeredCount === 0}>Gửi</Button></View>
      </View>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  introRow: { flexDirection: 'row', gap: spacing.sp3, alignItems: 'flex-start' },
  avatar: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  introText: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  qBlock: { gap: spacing.sp2 },
  qBubble: { alignSelf: 'flex-start', maxWidth: '90%', backgroundColor: colors.bgSection, borderWidth: borderWidth.hair, borderColor: colors.borderSubtle, borderRadius: radius.lg, paddingHorizontal: spacing.sp4, paddingVertical: spacing.sp3 },
  qText: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  countText: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  rowButtons: { flexDirection: 'row', gap: spacing.sp2 },
})
