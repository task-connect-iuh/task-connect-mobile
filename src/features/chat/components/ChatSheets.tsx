import { useEffect, useState } from 'react'
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import * as ImagePicker from 'expo-image-picker'
import { Alert } from '../../../components/Alert'
import { toast } from '../../../stores/toastStore'
import { BottomSheet, SheetAction } from '../../../components/BottomSheet'
import { Button } from '../../../components/Button'
import { DateField } from '../../../components/DateField'
import { TextField } from '../../../components/TextField'
import { QuickAmountChips } from '../../../components/QuickAmountChips'
import { TimeSelect } from '../../../components/TimeSelect'
import { getTaskEditOfMessage, type ChatMessageResponse, type TaskEditDiffResponse, type TaskEditField } from '../../../api/chat'
import {
  createExtraCostImageUploadUrl, EXTRA_COST_WITHDRAW_REASON_LABEL, type ConfirmExtraCostItemPrice, type ExtraCostBatch,
  type ExtraCostItemInput, type ExtraCostWithdrawReason, type PaymentMethod,
} from '../../../api/poster'
import { SelectField } from '../../../components/SelectField'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { COMMON_EMOJIS, QUICK_REACTIONS, formatVnd } from '../../../utils/chatFormat'
import { uploadFileToPresignedUrl } from '../../../utils/s3Upload'
import {
  BUDGET_MAX_THOUSAND, BUDGET_MIN_THOUSAND, buildScheduledAtIso, defaultRescheduleSchedule, formatThousandVnd, isSameMinute, todayDateString,
} from '../../../utils/taskForm'
import { LOCATION_TYPE_LABELS } from '../../../utils/locationType'

// Nguong moi khoan chi phi phat sinh - khop @Min/@Max cua ExtraCostItemInput.java (BE).
const EXTRA_MIN_THOUSAND = 10
const EXTRA_MAX_THOUSAND = 10_000
const EXTRA_RANGE_MSG = `Số tiền mỗi khoản phải từ ${formatVnd(EXTRA_MIN_THOUSAND * 1000)} đến ${formatVnd(EXTRA_MAX_THOUSAND * 1000)}.`
const extraCostOutOfRange = (a: string) => !!a && (Number(a) < EXTRA_MIN_THOUSAND || Number(a) > EXTRA_MAX_THOUSAND)
const digits = (s: string) => s.replace(/\D/g, '')

// ---------- Hanh dong tren 1 tin nhan (nhan giu lau) ----------

export function MessageActionsSheet({
  message, viewerAccountId, canInteract, onClose, onReact, onReply, onTogglePin, onRecall,
}: {
  message: ChatMessageResponse | null
  viewerAccountId: string
  canInteract: boolean
  onClose: () => void
  onReact: (emoji: string) => void
  onReply: () => void
  onTogglePin: () => void
  onRecall: () => void
}) {
  const [moreEmoji, setMoreEmoji] = useState(false)
  useEffect(() => { if (!message) setMoreEmoji(false) }, [message])
  if (!message) return <BottomSheet visible={false} onClose={onClose}>{null}</BottomSheet>
  const mine = message.senderAccountId === viewerAccountId
  const recallable = canInteract && mine && !message.recalledAt && !!message.recallableUntil
    && new Date(message.recallableUntil).getTime() > Date.now()
  const emojis = moreEmoji ? COMMON_EMOJIS : QUICK_REACTIONS
  return (
    <BottomSheet visible title="Tin nhắn" onClose={onClose}>
      {canInteract && !message.recalledAt && (
        <View style={styles.emojiRow}>
          {emojis.map((e) => (
            <Pressable key={e} onPress={() => { onReact(e); onClose() }} style={styles.emojiBtn}>
              <Text style={styles.emoji}>{e}</Text>
            </Pressable>
          ))}
          {!moreEmoji && (
            <Pressable onPress={() => setMoreEmoji(true)} style={styles.emojiBtn} accessibilityLabel="Thêm biểu tượng">
              <Feather name="plus" size={20} color={colors.textMuted} />
            </Pressable>
          )}
        </View>
      )}
      {canInteract && !message.recalledAt && (
        <SheetAction icon="corner-up-left" label="Trả lời" onPress={() => { onReply(); onClose() }} />
      )}
      {canInteract && !message.recalledAt && (
        <SheetAction
          icon="bookmark"
          label={message.pinnedAt ? 'Bỏ ghim' : 'Ghim tin nhắn'}
          onPress={() => { onTogglePin(); onClose() }}
        />
      )}
      {recallable && (
        <SheetAction icon="rotate-ccw" label="Thu hồi tin nhắn" tone="danger" onPress={() => { onRecall(); onClose() }} />
      )}
    </BottomSheet>
  )
}

// ---------- De xuat gia ----------

export function PriceProposalSheet({ visible, onClose, onSubmit }: {
  visible: boolean
  onClose: () => void
  onSubmit: (amountVnd: number, note: string) => Promise<void>
}) {
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (visible) { setAmount(''); setNote(''); setError('') } }, [visible])

  const n = Number(amount)
  const outOfRange = !!amount && (n < BUDGET_MIN_THOUSAND || n > BUDGET_MAX_THOUSAND)
  const rangeMsg = `Mức giá phải từ ${formatVnd(BUDGET_MIN_THOUSAND * 1000)} đến ${formatVnd(BUDGET_MAX_THOUSAND * 1000)}.`

  const submit = async () => {
    if (!amount || outOfRange) { setError(rangeMsg); return }
    setBusy(true)
    setError('')
    try {
      await onSubmit(n * 1000, note.trim())
      onClose()
    } catch (e) {
      toast.danger(e instanceof Error ? e.message : 'Không gửi được đề xuất giá.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <BottomSheet visible={visible} title="Đề xuất giá" onClose={onClose}>
      <TextField
        label="Mức giá (nghìn đồng)"
        keyboardType="number-pad"
        value={amount}
        onChangeText={(v) => setAmount(digits(v))}
        placeholder="VD: 500"
        error={outOfRange ? rangeMsg : undefined}
      />
      <QuickAmountChips value={amount} onChange={setAmount} />
      {!!amount && !outOfRange && <Text style={styles.hint}>{formatThousandVnd(amount)}</Text>}
      <TextField label="Lời nhắn (không bắt buộc)" value={note} onChangeText={setNote} maxLength={500} multiline />
      {!!error && <Alert tone="danger" title="Chưa gửi được">{error}</Alert>}
      <Button loading={busy} disabled={busy || outOfRange || !amount} onPress={submit}>Gửi đề xuất</Button>
    </BottomSheet>
  )
}

// ---------- De xuat doi lich ----------

export function RescheduleSheet({ visible, currentScheduledAt, onClose, onSubmit }: {
  visible: boolean
  /** Lich hen hien tai cua viec (ISO) - dien san ngay/gio va chan gui khi giu nguyen. */
  currentScheduledAt?: string | null
  onClose: () => void
  onSubmit: (isoTime: string, note: string) => Promise<void>
}) {
  const [date, setDate] = useState('')
  const [time, setTime] = useState('09:00')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!visible) return
    const initial = defaultRescheduleSchedule(currentScheduledAt)
    setDate(initial.date); setTime(initial.time); setNote(''); setError('')
    // Chi dat lai khi sheet vua mo - doi currentScheduledAt giua chung (socket cap nhat) khong duoc xoa nhung gi nguoi dung dang nhap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible])

  const submit = async () => {
    if (!date) { setError('Chọn ngày muốn đổi sang.'); return }
    const iso = buildScheduledAtIso(date, time)
    if (!iso) return
    if (currentScheduledAt && isSameMinute(iso, currentScheduledAt)) { setError('Bạn đang giữ nguyên giờ hiện tại. Hãy chọn ngày hoặc giờ khác để đề xuất.'); return }
    if (new Date(iso).getTime() <= Date.now()) { setError('Thời gian mới phải ở tương lai.'); return }
    setBusy(true)
    setError('')
    try {
      await onSubmit(iso, note.trim())
      onClose()
    } catch (e) {
      toast.danger(e instanceof Error ? e.message : 'Không gửi được đề xuất đổi lịch.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <BottomSheet visible={visible} title="Đề xuất đổi lịch" onClose={onClose}>
      <DateField label="Ngày" value={date} onChange={(v) => { setDate(v); setError('') }} min={todayDateString()} />
      <Text style={styles.label}>Giờ</Text>
      <TimeSelect value={time} onChange={(v) => { setTime(v); setError('') }} />
      <TextField label="Lý do / lời nhắn (không bắt buộc)" value={note} onChangeText={setNote} maxLength={500} multiline />
      {!!error && <Alert tone="danger" title="Chưa gửi được">{error}</Alert>}
      <Button loading={busy} disabled={busy} onPress={submit}>Gửi đề xuất</Button>
    </BottomSheet>
  )
}

// ---------- Chi phi phat sinh ----------

interface ExtraRow { name: string, min: string, max: string, photoUrl?: string, uploading: boolean }
const emptyRow = (): ExtraRow => ({ name: '', min: '', max: '', photoUrl: undefined, uploading: false })

/**
 * Sheet "Chi phí phát sinh" - port tu task-connect-fe/src/features/tasks/components/ExtraCostDialog.tsx.
 * Tasker de xuat KHOANG gia min/max cho tung khoan (quyet dinh nguoi dung 2026-10-29); Poster duyet
 * khoang nay truoc, Tasker di mua roi xac nhan gia thuc te sau (xem ConfirmExtraCostPriceSheet).
 */
export function ExtraCostSheet({ visible, applicationId, onClose, onSubmit }: {
  visible: boolean
  applicationId: string
  onClose: () => void
  onSubmit: (note: string, items: ExtraCostItemInput[]) => Promise<void>
}) {
  const [rows, setRows] = useState<ExtraRow[]>([emptyRow()])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (visible) { setRows([emptyRow()]); setNote(''); setError('') } }, [visible])

  const update = (i: number, patch: Partial<ExtraRow>) =>
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)))
  const outOfRange = extraCostOutOfRange
  const rangeMsg = EXTRA_RANGE_MSG
  const maxBelowMin = (r: ExtraRow) => !!r.min && !!r.max && Number(r.max) < Number(r.min)

  const pickPhoto = async (i: number) => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 })
    if (res.canceled || !res.assets[0]) return
    const asset = res.assets[0]
    const mime = asset.mimeType ?? 'image/jpeg'
    update(i, { uploading: true })
    try {
      const { uploadUrl, publicUrl } = await createExtraCostImageUploadUrl(applicationId, mime)
      await uploadFileToPresignedUrl(uploadUrl, asset.uri, mime)
      update(i, { photoUrl: publicUrl, uploading: false })
    } catch (e) {
      update(i, { uploading: false })
      toast.danger(e instanceof Error ? e.message : 'Không tải được ảnh.')
    }
  }

  const submit = async () => {
    const items: ExtraCostItemInput[] = []
    for (const r of rows) {
      if (!r.name.trim()) { setError('Mỗi khoản cần có tên.'); return }
      if (!r.min || !r.max || outOfRange(r.min) || outOfRange(r.max)) { setError(rangeMsg); return }
      if (Number(r.max) < Number(r.min)) { setError('Giá cao nhất phải lớn hơn hoặc bằng giá thấp nhất.'); return }
      items.push({
        name: r.name.trim(), minAmount: Number(r.min) * 1000, maxAmount: Number(r.max) * 1000, photoUrl: r.photoUrl,
      })
    }
    setBusy(true)
    setError('')
    try {
      await onSubmit(note.trim(), items)
      onClose()
    } catch (e) {
      toast.danger(e instanceof Error ? e.message : 'Không đăng được chi phí phát sinh.')
    } finally {
      setBusy(false)
    }
  }

  const anyUploading = rows.some((r) => r.uploading)
  return (
    <BottomSheet visible={visible} title="Chi phí phát sinh" onClose={onClose}>
      {rows.map((r, i) => (
        <View key={i} style={styles.rowCard}>
          <TextField label={`Khoản ${i + 1}`} value={r.name} onChangeText={(v) => update(i, { name: v })} maxLength={120} />
          <TextField
            label="Giá thấp nhất (nghìn đồng)"
            keyboardType="number-pad"
            value={r.min}
            onChangeText={(v) => update(i, { min: digits(v) })}
            error={outOfRange(r.min) ? rangeMsg : undefined}
          />
          <QuickAmountChips value={r.min} onChange={(v) => update(i, { min: v })} />
          <TextField
            label="Giá cao nhất (nghìn đồng)"
            keyboardType="number-pad"
            value={r.max}
            onChangeText={(v) => update(i, { max: digits(v) })}
            error={outOfRange(r.max) ? rangeMsg : maxBelowMin(r) ? 'Giá cao nhất phải lớn hơn hoặc bằng giá thấp nhất.' : undefined}
          />
          <QuickAmountChips value={r.max} onChange={(v) => update(i, { max: v })} />
          {!!r.min && !!r.max && !outOfRange(r.min) && !outOfRange(r.max) && !maxBelowMin(r) && (
            <Text style={styles.hint}>{`${formatThousandVnd(r.min)} – ${formatThousandVnd(r.max)}`}</Text>
          )}
          <View style={styles.photoRow}>
            {r.uploading ? <ActivityIndicator color={colors.brand} /> : r.photoUrl ? (
              <Image source={{ uri: r.photoUrl }} style={styles.photo} />
            ) : null}
            <Pressable onPress={() => pickPhoto(i)} disabled={r.uploading} style={styles.linkBtn}>
              <Feather name="image" size={16} color={colors.textLink} />
              <Text style={styles.link}>{r.photoUrl ? 'Đổi ảnh' : 'Đính kèm ảnh (không bắt buộc)'}</Text>
            </Pressable>
            {rows.length > 1 && (
              <Pressable onPress={() => setRows((p) => p.filter((_, idx) => idx !== i))} style={styles.linkBtn}>
                <Feather name="trash-2" size={16} color={colors.danger} />
                <Text style={[styles.link, { color: colors.danger }]}>Xoá</Text>
              </Pressable>
            )}
          </View>
        </View>
      ))}
      <Button variant="secondary" icon={<Feather name="plus" size={16} color={colors.brand} />} onPress={() => setRows((p) => [...p, emptyRow()])}>Thêm khoản</Button>
      <TextField label="Ghi chú (không bắt buộc)" value={note} onChangeText={setNote} maxLength={500} multiline />
      {!!error && <Alert tone="danger" title="Chưa gửi được">{error}</Alert>}
      <Button loading={busy} disabled={busy || anyUploading} onPress={submit}>Đăng chi phí</Button>
    </BottomSheet>
  )
}

// ---------- Xac nhan gia thuc te (batch da duoc duyet khoang gia) ----------

interface ConfirmRow { actual: string, receiptPhotoUrl?: string, uploading: boolean }

/**
 * Sheet "Xác nhận giá thực tế" - port tu task-connect-fe/src/features/tasks/components/ConfirmExtraCostPriceDialog.tsx.
 * Tasker nhap gia THUC TE cho tung khoan cua batch APPROVED: bat buoc nam trong [minAmount, maxAmount]
 * cua dung khoan do va bat buoc anh hoa don (khac anh minh chung luc dang la tuy chon). Gui xong batch
 * chuyen CONFIRMED va luc nay tong tien thuc te moi cong vao "Tong Poster phai tra".
 */
export function ConfirmExtraCostPriceSheet({ visible, applicationId, batch, onClose, onSubmit }: {
  visible: boolean
  applicationId: string
  batch: ExtraCostBatch | null
  onClose: () => void
  onSubmit: (items: ConfirmExtraCostItemPrice[]) => Promise<void>
}) {
  const [rows, setRows] = useState<ConfirmRow[]>([])
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (visible && batch) setRows(batch.items.map(() => ({ actual: '', receiptPhotoUrl: undefined, uploading: false })))
  }, [visible, batch])

  const update = (i: number, patch: Partial<ConfirmRow>) =>
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)))

  const pickReceipt = async (i: number) => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 })
    if (res.canceled || !res.assets[0]) return
    const asset = res.assets[0]
    const mime = asset.mimeType ?? 'image/jpeg'
    update(i, { uploading: true })
    try {
      const { uploadUrl, publicUrl } = await createExtraCostImageUploadUrl(applicationId, mime)
      await uploadFileToPresignedUrl(uploadUrl, asset.uri, mime)
      update(i, { receiptPhotoUrl: publicUrl, uploading: false })
    } catch (e) {
      update(i, { uploading: false })
      toast.danger(e instanceof Error ? e.message : 'Không tải được ảnh hoá đơn.')
    }
  }

  if (!batch) return <BottomSheet visible={false} onClose={onClose}>{null}</BottomSheet>

  // Ngoai khoang [minAmount, maxAmount] cua dung khoan do - bao do ngay khi nhap, khop web.
  const badRow = (i: number) => {
    const raw = rows[i]?.actual ?? ''
    if (!raw.trim()) return false
    const n = Number(raw) * 1000
    const item = batch.items[i]
    return Number.isNaN(n) || n < item.minAmount || n > item.maxAmount
  }
  const canSubmit = rows.length === batch.items.length && batch.items.every((_, i) => {
    const r = rows[i]
    return !!r && r.actual.trim() !== '' && !badRow(i) && !!r.receiptPhotoUrl && !r.uploading
  })

  const submit = async () => {
    setBusy(true)
    try {
      await onSubmit(batch.items.map((item, i) => ({
        itemId: item.id, actualAmount: Number(rows[i].actual) * 1000, receiptPhotoUrl: rows[i].receiptPhotoUrl!,
      })))
      onClose()
    } catch (e) {
      toast.danger(e instanceof Error ? e.message : 'Không gửi được xác nhận giá.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <BottomSheet visible={visible} title="Xác nhận giá thực tế" onClose={onClose}>
      <Text style={styles.hint}>Nhập đúng giá trên hoá đơn cho từng khoản — phải nằm trong khoảng Poster đã duyệt.</Text>
      {batch.items.map((item, i) => {
        const r = rows[i]
        const rangeText = `${formatVnd(item.minAmount)} – ${formatVnd(item.maxAmount)}`
        return (
          <View key={item.id} style={styles.rowCard}>
            <Text style={styles.label}>{item.name}</Text>
            <Text style={styles.hint}>{`Khoảng đã duyệt ${rangeText}`}</Text>
            <TextField
              label="Giá thực tế (nghìn đồng)"
              keyboardType="number-pad"
              value={r?.actual ?? ''}
              onChangeText={(v) => update(i, { actual: digits(v) })}
              error={badRow(i) ? `Giá phải trong khoảng ${rangeText}.` : undefined}
            />
            <View style={styles.photoRow}>
              {r?.uploading ? <ActivityIndicator color={colors.brand} /> : r?.receiptPhotoUrl ? (
                <Image source={{ uri: r.receiptPhotoUrl }} style={styles.photo} />
              ) : null}
              <Pressable onPress={() => pickReceipt(i)} disabled={r?.uploading} style={styles.linkBtn}>
                <Feather name="file-text" size={16} color={colors.textLink} />
                <Text style={styles.link}>{r?.receiptPhotoUrl ? 'Đổi ảnh hoá đơn' : 'Tải ảnh hoá đơn (bắt buộc)'}</Text>
              </Pressable>
            </View>
          </View>
        )
      })}
      <Alert tone="info" title="Sau khi xác nhận">
        Khoản này sẽ cộng đúng giá thật vào tổng Poster phải trả — không còn ở dạng khoảng giá.
      </Alert>
      <Button loading={busy} disabled={busy || !canSubmit} onPress={submit}>Gửi xác nhận giá</Button>
    </BottomSheet>
  )
}

// ---------- Huy khoan phat sinh da duoc duyet khoang gia (bat buoc ly do) ----------

const REASON_OPTIONS = Object.entries(EXTRA_COST_WITHDRAW_REASON_LABEL).map(([value, label]) => ({ value, label }))

/**
 * Sheet "Huỷ khoản phát sinh" - port tu task-connect-fe/.../WithdrawExtraCostReasonDialog.tsx. Batch da
 * APPROVED thi BAT BUOC chon ly do (khac batch PENDING - thu hoi nhanh, ly do tuy chon); ly do "Khác"
 * bat buoc nhap ghi chu. Huy xong Tasker dang lai duoc batch moi voi khoang gia khac.
 */
export function WithdrawExtraCostReasonSheet({ visible, batch, onClose, onSubmit }: {
  visible: boolean
  batch: ExtraCostBatch | null
  onClose: () => void
  onSubmit: (reason: { reasonCode: ExtraCostWithdrawReason, reasonNote?: string }) => Promise<void>
}) {
  const [reasonCode, setReasonCode] = useState<ExtraCostWithdrawReason>('OUT_OF_STOCK')
  const [reasonNote, setReasonNote] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (visible) { setReasonCode('OUT_OF_STOCK'); setReasonNote('') } }, [visible])

  const needsNote = reasonCode === 'OTHER'
  const canSubmit = !needsNote || reasonNote.trim().length > 0

  const submit = async () => {
    setBusy(true)
    try {
      await onSubmit({ reasonCode, reasonNote: reasonNote.trim() || undefined })
      onClose()
    } catch (e) {
      toast.danger(e instanceof Error ? e.message : 'Không huỷ được khoản này.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <BottomSheet visible={visible} title="Huỷ khoản phát sinh" onClose={onClose}>
      <Text style={styles.hint}>
        {`"${batch?.items[0]?.name ?? ''}" đã được duyệt khoảng giá — chọn lý do huỷ, bạn có thể đăng lại khoản mới với khoảng giá khác.`}
      </Text>
      <Text style={styles.label}>Lý do huỷ</Text>
      <SelectField
        value={reasonCode}
        options={REASON_OPTIONS}
        onChange={(v) => setReasonCode(v as ExtraCostWithdrawReason)}
        disabled={busy}
      />
      {needsNote && (
        <TextField
          label="Ghi chú (bắt buộc khi chọn “Khác”)"
          value={reasonNote}
          onChangeText={setReasonNote}
          maxLength={500}
          multiline
          placeholder="Vd: cửa hàng đổi mẫu khác không đúng thoả thuận"
        />
      )}
      <Button variant="danger" loading={busy} disabled={busy || !canSubmit} onPress={submit}>Xác nhận huỷ</Button>
    </BottomSheet>
  )
}

// ---------- Chon Tasker: cach giu tien ----------

export function PaymentMethodSheet({ visible, feeBase, platformFeeRate, busy, onClose, onChoose }: {
  visible: boolean
  feeBase: number | null
  platformFeeRate: number | null
  busy: boolean
  onClose: () => void
  onChoose: (method: PaymentMethod) => void
}) {
  const fee = feeBase != null && platformFeeRate != null ? Math.round(feeBase * platformFeeRate) : null
  return (
    <BottomSheet visible={visible} title="Chọn Tasker này" onClose={onClose}>
      {feeBase != null && (
        <Text style={styles.hint}>
          Giá chốt {formatVnd(feeBase)}{fee != null ? ` · phí nền tảng ${formatVnd(fee)}` : ''}
        </Text>
      )}
      <Button disabled={busy} loading={busy} variant="secondary" onPress={() => onChoose('FEE_ONLY_ESCROW')}>
        Chỉ giữ phí nền tảng
      </Button>
      <Text style={styles.hint}>Phần còn lại bạn trả trực tiếp cho Tasker ngoài hệ thống.</Text>
      <Button disabled={busy} loading={busy} onPress={() => onChoose('FULL_ESCROW')}>Giữ 100% qua hệ thống</Button>
      <Text style={styles.hint}>Toàn bộ chi phí được lưu trên hệ thống, chỉ trả cho Tasker khi hoàn thành.</Text>
    </BottomSheet>
  )
}

// ---------- Xac nhan chung (rut ung tuyen, ...) ----------

export function ConfirmSheet({ visible, title, message, confirmLabel, busy, danger, onClose, onConfirm }: {
  visible: boolean
  title: string
  message: string
  confirmLabel: string
  busy: boolean
  danger?: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <BottomSheet visible={visible} title={title} onClose={onClose}>
      <Text style={styles.body}>{message}</Text>
      <Button variant={danger ? 'danger' : 'primary'} loading={busy} disabled={busy} onPress={onConfirm}>{confirmLabel}</Button>
      <Button variant="ghost" disabled={busy} onPress={onClose}>Huỷ</Button>
    </BottomSheet>
  )
}

// ---------- Chi tiet thay doi cua Poster (task edit diff) ----------

const FIELD_LABEL: Record<TaskEditField, string> = {
  LOCATION_TYPE: 'Loại địa điểm',
  ARRIVAL_NOTES: 'Lưu ý khi tới nơi',
  BUDGET_AMOUNT: 'Ngân sách',
  SUPPLIES_STATUS: 'Tình trạng vật tư',
  SUPPLIES_NOTE: 'Mô tả thêm về vật tư',
  SCHEDULED_AT: 'Thời gian mong muốn',
}
const SUPPLIES_LABEL: Record<string, string> = {
  FULL: 'Tôi đã có sẵn vật tư', PARTIAL: 'Có một phần, cần mang thêm', UNKNOWN: 'Chưa rõ, cần Tasker tư vấn',
}

function formatDiffValue(field: TaskEditField, v: string | null): string {
  if (v == null || v === '') return 'Chưa có'
  if (field === 'BUDGET_AMOUNT') return formatVnd(Number(v))
  if (field === 'SUPPLIES_STATUS') return SUPPLIES_LABEL[v] ?? v
  if (field === 'LOCATION_TYPE') return (LOCATION_TYPE_LABELS as Record<string, string>)[v] ?? v
  if (field === 'SCHEDULED_AT') {
    const d = new Date(v)
    if (Number.isNaN(d.getTime())) return v
    const p = (n: number) => String(n).padStart(2, '0')
    return `${p(d.getHours())}:${p(d.getMinutes())} · ${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`
  }
  return v
}

export function TaskEditDiffSheet({ applicationId, messageId, onClose }: {
  applicationId: string
  messageId: string | null
  onClose: () => void
}) {
  const [data, setData] = useState<TaskEditDiffResponse | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    setData(null)
    setError('')
    if (!messageId) return
    let cancelled = false
    getTaskEditOfMessage(applicationId, messageId)
      .then((d) => { if (!cancelled) setData(d) })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Không tải được chi tiết thay đổi.') })
    return () => { cancelled = true }
  }, [applicationId, messageId])

  return (
    <BottomSheet visible={!!messageId} title="Chi tiết thay đổi" onClose={onClose}>
      <Text style={styles.hint}>Người đăng vừa cập nhật thông tin công việc</Text>
      {!data && !error && <ActivityIndicator color={colors.brand} />}
      {!!error && <Alert tone="danger" title="Lỗi">{error}</Alert>}
      {data?.changes.map((c) => (
        <View key={c.field} style={styles.rowCard}>
          <Text style={styles.label}>{FIELD_LABEL[c.field] ?? c.field}</Text>
          <Text style={styles.old}>{formatDiffValue(c.field, c.oldValue)}</Text>
          <Text style={styles.new}>→ {formatDiffValue(c.field, c.newValue)}</Text>
        </View>
      ))}
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  emojiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp2 },
  emojiBtn: {
    width: spacing.tapMin, height: spacing.tapMin, alignItems: 'center', justifyContent: 'center',
    borderRadius: radius.pill, backgroundColor: colors.bgSunken,
  },
  emoji: { fontSize: 22 },
  hint: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  body: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  label: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textTitle },
  rowCard: {
    gap: spacing.sp2, padding: spacing.sp3, borderRadius: radius.md, backgroundColor: colors.bgSunken,
  },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sp3 },
  photo: { width: 48, height: 48, borderRadius: radius.sm },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp1, minHeight: spacing.tapMin },
  link: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textLink },
  old: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, textDecorationLine: 'line-through' },
  new: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
})
