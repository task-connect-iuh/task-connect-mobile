import { useState } from 'react'
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import { FIELD_LOCKED_ERROR_CODE, getPosterTask, updateTask } from '../../../api/poster'
import type { PosterTaskResponse, TaskEditableField, UpdateTaskPayload } from '../../../api/poster'
import type { SuppliesStatus } from '../../../api/tasks'
import { ApiError } from '../../../api/client'
import { toast } from '../../../stores/toastStore'
import { ToastHost } from '../../../components/ToastHost'
import { Alert } from '../../../components/Alert'
import { Button } from '../../../components/Button'
import { DateField } from '../../../components/DateField'
import { SelectField } from '../../../components/SelectField'
import { TextField } from '../../../components/TextField'
import { QuickAmountChips } from '../../../components/QuickAmountChips'
import { TimeSelect } from '../../../components/TimeSelect'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { LOCATION_TYPE_OPTIONS } from '../../../utils/locationType'
import {
  BUDGET_MAX_THOUSAND, BUDGET_MIN_THOUSAND, BUDGET_RANGE_MESSAGE, buildScheduledAtIso, formatThousandVnd,
  splitScheduledAt, todayDateString,
} from '../../../utils/taskForm'
import { formatLead, isUrgentSchedule, scheduleLeadError, URGENT_SCHEDULE_NOTE, useTaskTimingParams } from '../../../utils/taskTiming'

const SUPPLIES_OPTIONS = [
  { value: 'FULL', label: 'Tôi đã có sẵn vật tư' },
  { value: 'PARTIAL', label: 'Có một phần, cần mang thêm' },
  { value: 'UNKNOWN', label: 'Chưa rõ, cần Tasker tư vấn' },
]

interface Props {
  task: PosterTaskResponse
  visible: boolean
  onClose: () => void
  onSaved: () => void
}

/**
 * Port EditTaskDialog.tsx (web): tieu de/dia chi chi doc; loai dia diem, luu y, thoi gian luon
 * sua duoc; ngan sach / vat tu bi disable khi budgetLocked / suppliesLocked. "Ngay" chon tren lich
 * (DateField) tu ngay mai tro di, ngay cu da qua van hien trong o cho toi khi Poster doi.
 */
export function EditTaskModal({ task, visible, onClose, onSaved }: Props) {
  const { minLeadMinutes, urgentWindowHours } = useTaskTimingParams()
  const [budgetLocked, setBudgetLocked] = useState(task.budgetLocked)
  const [suppliesLocked, setSuppliesLocked] = useState(task.suppliesLocked)
  const [pendingCount, setPendingCount] = useState(task.pendingApplicantCount)
  const [locationType, setLocationType] = useState(task.locationType ?? '')
  const [arrivalNotes, setArrivalNotes] = useState(task.arrivalNotes ?? '')
  const [suppliesStatus, setSuppliesStatus] = useState<string>(task.suppliesStatus)
  const [suppliesNote, setSuppliesNote] = useState(task.suppliesNote ?? '')
  const [budget, setBudget] = useState(task.budgetAmount != null ? String(task.budgetAmount / 1000) : '')
  const initial = splitScheduledAt(task.scheduledAt)
  const [date, setDate] = useState(initial.date)
  const [time, setTime] = useState(initial.time)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [raceLocked, setRaceLocked] = useState<TaskEditableField[] | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    const next: Record<string, string> = {}
    if (!suppliesStatus) next.suppliesStatus = 'Chọn tình trạng vật tư.'
    // Gio moi phai cach hien tai it nhat minLeadMinutes (2026-11-13, khop BE) - chi kiem tra khi gio THAT SU doi.
    const leadError = scheduleLeadError(date, time, minLeadMinutes, task.scheduledAt)
    if (leadError) next.scheduledAt = leadError
    if (budget.trim()) {
      const n = Number(budget)
      if (Number.isNaN(n) || n < BUDGET_MIN_THOUSAND || n > BUDGET_MAX_THOUSAND) next.budgetAmount = BUDGET_RANGE_MESSAGE
    }
    setErrors(next)
    if (Object.keys(next).length > 0) return

    const payload: UpdateTaskPayload = {
      locationType: locationType || null,
      arrivalNotes: arrivalNotes.trim() || null,
      suppliesStatus: suppliesStatus as SuppliesStatus,
      suppliesNote: suppliesStatus !== 'UNKNOWN' ? (suppliesNote.trim() || null) : null,
      budgetAmount: budget.trim() ? Number(budget) * 1000 : null,
      scheduledAt: buildScheduledAtIso(date, time) ?? null,
    }
    setBusy(true)
    try {
      await updateTask(task.id, payload)
      toast.success('Đã cập nhật công việc.')
      onSaved()
      onClose()
    } catch (err) {
      if (err instanceof ApiError && err.code === FIELD_LOCKED_ERROR_CODE) {
        setRaceLocked((err.details as { lockedFields?: TaskEditableField[] } | undefined)?.lockedFields ?? [])
        try {
          const fresh = await getPosterTask(task.id)
          setBudgetLocked(fresh.budgetLocked)
          setSuppliesLocked(fresh.suppliesLocked)
          setPendingCount(fresh.pendingApplicantCount)
          setSuppliesStatus(fresh.suppliesStatus)
          setSuppliesNote(fresh.suppliesNote ?? '')
          setBudget(fresh.budgetAmount != null ? String(fresh.budgetAmount / 1000) : '')
        } catch { /* giu banner, Poster tu luu lai */ }
        return
      }
      const fieldErrors = err instanceof ApiError && err.details && typeof err.details === 'object'
        ? err.details as Record<string, string> : null
      if (fieldErrors && Object.keys(fieldErrors).length > 0) setErrors((p) => ({ ...p, ...fieldErrors }))
      else toast.danger(err instanceof ApiError ? err.message : 'Không sửa được công việc. Kiểm tra mạng rồi thử lại.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.sheet}>
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Sửa công việc</Text>
              <Text style={styles.sub} numberOfLines={1}>{task.title}</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={12}><Feather name="x" size={22} color={colors.textMuted} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {raceLocked && raceLocked.length > 0 ? (
              <Alert tone="warning" title="Vừa có người ứng tuyển">
                Có người ứng tuyển ngay khi bạn đang sửa, nên ngân sách/tình trạng vật tư đã khoá lại và được đặt về giá trị hiện tại. Các thay đổi khác vẫn được giữ nguyên.
              </Alert>
            ) : null}
            {budgetLocked || suppliesLocked ? (
              <Alert tone="info" title="Một số mục đang bị khoá">
                {[budgetLocked ? 'Ngân sách' : null, suppliesLocked ? 'Tình trạng vật tư' : null].filter(Boolean).join(' và ')} không đổi được khi đã có người ứng tuyển.
              </Alert>
            ) : null}

            <ReadOnly label="Tiêu đề" value={task.title} />
            <ReadOnly label="Địa chỉ" value={task.addressText} />

            <View style={styles.field}>
              <Text style={styles.label}>Loại địa điểm</Text>
              <SelectField value={locationType} onChange={setLocationType} disabled={busy}
                options={[{ value: '', label: 'Chưa chọn' }, ...LOCATION_TYPE_OPTIONS]} />
            </View>

            <TextField label="Lưu ý khi tới nơi" value={arrivalNotes} onChangeText={setArrivalNotes} maxLength={500} editable={!busy} />

            <View style={styles.field}>
              <Text style={styles.label}>Tình trạng vật tư *</Text>
              <SelectField value={suppliesStatus} onChange={setSuppliesStatus} disabled={busy || suppliesLocked}
                options={SUPPLIES_OPTIONS} placeholder="Chọn tình trạng vật tư" />
              {errors.suppliesStatus ? <Text style={styles.error}>{errors.suppliesStatus}</Text> : null}
            </View>

            {suppliesStatus === 'FULL' || suppliesStatus === 'PARTIAL' ? (
              <TextField label="Mô tả thêm (không bắt buộc)" value={suppliesNote} onChangeText={setSuppliesNote}
                multiline editable={!busy && !suppliesLocked} style={{ minHeight: 70, textAlignVertical: 'top' }} />
            ) : null}

            <TextField
              label={`Ngân sách (nghìn đồng)${budget ? ` = ${formatThousandVnd(budget)}` : ''}`}
              value={budget}
              onChangeText={(v) => { setBudget(v.replace(/\D/g, '')); setErrors((p) => ({ ...p, budgetAmount: '' })) }}
              keyboardType="number-pad"
              editable={!busy && !budgetLocked}
              error={errors.budgetAmount}
              placeholder="Để trống = thoả thuận"
            />

            <QuickAmountChips value={budget} onChange={setBudget} disabled={busy || budgetLocked} />

            <View style={styles.field}>
              <DateField
                label="Thời gian mong muốn"
                // Gio hen = gio Tasker CO MAT (quyet dinh nguoi dung 2026-11-04), dong bo voi EditTaskDialog.tsx (web).
                hint={`Giờ Tasker có mặt tại nơi làm việc. Giờ mới phải cách hiện tại ít nhất ${formatLead(minLeadMinutes)}.`}
                placeholder="Chưa xác định"
                value={date}
                onChange={(v) => { setDate(v); setErrors((p) => ({ ...p, scheduledAt: '' })) }}
                min={todayDateString()}
                clearable
                editable={!busy}
                error={errors.scheduledAt}
              />
              <TimeSelect value={time} onChange={setTime} disabled={busy || !date} />
              {pendingCount > 0 ? <Text style={styles.hint}>Đổi thời gian sẽ yêu cầu những người đang ứng tuyển xác nhận lại.</Text> : null}
              {/* Bao truoc viec gap (2026-11-15): gio hen moi thuoc khoang gap thi viec se duoc gan nhan + bao Tasker. */}
              {isUrgentSchedule(buildScheduledAtIso(date, time), urgentWindowHours) ? (
                <Alert tone="info" title="Việc cần làm gấp">{URGENT_SCHEDULE_NOTE}</Alert>
              ) : null}
            </View>

            <Button onPress={() => void submit()} loading={busy} disabled={busy}>Lưu thay đổi</Button>
          </ScrollView>
        </View>
        <ToastHost embedded />
      </KeyboardAvoidingView>
    </Modal>
  )
}

function ReadOnly({ label, value }: { label: string, value: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.readonly}>{value}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '90%', backgroundColor: colors.surfaceCard, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, padding: spacing.sp4, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  title: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  sub: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  body: { padding: spacing.sp4, gap: spacing.sp4 },
  field: { gap: spacing.sp1 },
  label: { fontFamily: typography.fontMedium, fontSize: typography.label.fontSize, color: colors.textMuted },
  readonly: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  hint: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  error: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.danger },
})
