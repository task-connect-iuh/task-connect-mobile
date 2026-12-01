import { useCallback, useEffect, useState } from 'react'
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import {
  acceptPriceProposal, createPriceProposal, getNegotiationMessages, getPriceHistory, rejectPriceProposal,
  withdrawPriceProposal,
} from '../../../api/negotiation'
import type { NegotiationMessage, PriceHistoryEntry } from '../../../api/negotiation'
import { ApiError } from '../../../api/client'
import { toast } from '../../../stores/toastStore'
import { Alert } from '../../../components/Alert'
import { Badge } from '../../../components/Badge'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { TextField } from '../../../components/TextField'
import { QuickAmountChips } from '../../../components/QuickAmountChips'
import { useAuthStore } from '../../../stores/authStore'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { BUDGET_MAX_THOUSAND, BUDGET_MIN_THOUSAND, formatThousandVnd } from '../../../utils/taskForm'
import { formatShortDateTime } from '../../../utils/taskForm'
import { formatVnd } from '../applicationStatus'

interface Props {
  applicationId: string
  posterName: string | null
  taskBudgetAmount: number | null
  applicationCreatedAt: string
  /** Phi nen tang (0-1) tu system_parameters; null = chua tai xong -> an so "ban nhan". */
  feeRate: number | null
  onChanged: () => void
}

/**
 * Port PriceNegotiationPanel.tsx (web) cho Tasker: 3 o so lieu, de xuat dang mo (dong y/tu choi/
 * thu hoi), the ket qua gan nhat, lich su gia, dialog "De xuat gia". Bo cuc 1 cot cho mobile.
 */
export function PriceNegotiationPanel({ applicationId, posterName, taskBudgetAmount, applicationCreatedAt, feeRate, onChanged }: Props) {
  const viewerId = useAuthStore((s) => s.session?.account.id) ?? ''
  const [entries, setEntries] = useState<PriceHistoryEntry[] | null>(null)
  const [messages, setMessages] = useState<NegotiationMessage[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [proposeOpen, setProposeOpen] = useState(false)

  const load = useCallback(() => {
    Promise.all([getPriceHistory(applicationId), getNegotiationMessages(applicationId)])
      .then(([h, m]) => {
        setEntries([...h].sort((a, b) => a.createdAt.localeCompare(b.createdAt)))
        setMessages(m)
        setError('')
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Không tải được dữ liệu thương lượng giá.'))
  }, [applicationId])

  useEffect(() => { load() }, [load])

  if (error) return <Alert tone="danger" title="Không tải được dữ liệu">{error}</Alert>
  if (entries == null || messages == null) return <Text style={styles.muted}>Đang tải…</Text>

  const net = (amount: number) => (feeRate != null ? formatVnd(Math.round(amount * (1 - feeRate))) : null)
  const feePct = feeRate != null ? Math.round(feeRate * 100) : null
  const poster = posterName ?? 'Người đăng'

  // Dong dau tien do chinh Tasker gui trong ~5s sau luc ung tuyen = gia ung tuyen ban dau (khong phai 1 luot thuong luong).
  const initial = entries.length > 0
    && entries[0].createdByAccountId === viewerId
    && Math.abs(new Date(entries[0].createdAt).getTime() - new Date(applicationCreatedAt).getTime()) <= 5000
    ? entries[0] : null
  const negotiation = initial ? entries.slice(1) : entries
  const openEntry = entries.find((e) => e.status === 'PROPOSED') ?? null
  const agreed = [...entries].reverse().find((e) => e.status === 'ACCEPTED') ?? null
  const last = entries.length > 0 ? entries[entries.length - 1] : null
  const resolved = last && (last.status === 'REJECTED' || last.status === 'WITHDRAWN') ? last : null
  const resolvedMine = resolved ? resolved.createdByAccountId === viewerId : false
  const appliedAmount = initial ? initial.amount : taskBudgetAmount
  const appliedAt = initial ? initial.createdAt : applicationCreatedAt
  const applicable = agreed?.amount ?? appliedAmount
  const msgIdByHistory = new Map(
    messages.filter((m) => m.messageType === 'PRICE_PROPOSAL' && m.refPriceHistoryId).map((m) => [m.refPriceHistoryId as string, m.id]),
  )
  const openMsgId = openEntry ? msgIdByHistory.get(openEntry.id) : undefined
  const openMine = openEntry ? openEntry.createdByAccountId === viewerId : false

  const run = async (action: () => Promise<unknown>, successMsg: string) => {
    setBusy(true)
    try {
      await action()
      toast.success(successMsg)
      load()
      onChanged()
    } catch (e) {
      toast.danger(e instanceof ApiError ? e.message : 'Thao tác thất bại, thử lại sau.')
    } finally {
      setBusy(false)
    }
  }
  const runOpen = (fn: (id: string) => Promise<unknown>, successMsg: string) => {
    if (!openMsgId) {
      toast.danger('Không tìm được đề xuất này, tải lại trang và thử lại.')
      return
    }
    void run(() => fn(openMsgId), successMsg)
  }

  const badge = openEntry
    ? { tone: 'info' as const, label: 'Đang thương lượng' }
    : agreed && agreed.id === last?.id
      ? { tone: 'success' as const, label: 'Đã thống nhất giá' }
      : { tone: 'neutral' as const, label: negotiation.length > 0 ? 'Chưa có đề xuất nào đang mở' : 'Chưa có đề xuất giá' }

  const agreedNet = agreed ? net(agreed.amount) : null
  const applicableNet = applicable != null ? net(applicable) : null

  return (
    <Card>
      <View style={styles.gap}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Thương lượng giá</Text>
            <Text style={styles.heading}>Với {poster}</Text>
          </View>
          <Badge tone={badge.tone}>{badge.label}</Badge>
        </View>

        <Tile label="Giá ứng tuyển ban đầu" value={appliedAmount != null ? formatVnd(appliedAmount) : 'Thoả thuận'}
          hint={`Gửi lúc ${formatShortDateTime(appliedAt)} · không sửa được`} />
        <Tile label="Đề xuất đang mở" value={openEntry ? formatVnd(openEntry.amount) : 'Không có'} active={!!openEntry}
          hint={openEntry ? (openMine ? 'Của bạn · chờ người đăng' : 'Của người đăng · chờ bạn') : 'Không bên nào đang chờ trả lời'} />
        <Tile label="Giá đã thống nhất" value={agreed ? formatVnd(agreed.amount) : 'Chưa có'} active={!!agreed}
          hint={agreed
            ? (agreedNet ? `Bạn nhận ${agreedNet} sau phí ${feePct}%` : 'Hai bên đã thống nhất')
            : applicable != null
              ? `Nếu được chọn: chốt ${formatVnd(applicable)}${applicableNet ? `, bạn nhận ${applicableNet}` : ''}`
              : 'Giá sẽ chốt qua thương lượng trực tiếp'} />


        {openEntry && openMine ? (
          <View style={[styles.box, { backgroundColor: colors.bgSunken }]}>
            <Text style={styles.boxTitle}>Đề xuất {formatVnd(openEntry.amount)} của bạn đang chờ {poster}</Text>
            <Text style={styles.muted}>
              Đề xuất đã gửi không sửa được, bạn chỉ có thể thu hồi. Trong lúc chờ, người đăng vẫn có thể chọn bạn với giá ứng tuyển{appliedAmount != null ? ` ${formatVnd(appliedAmount)}` : ' hiện tại'}.
            </Text>
            <Button variant="secondary" disabled={busy} onPress={() => runOpen((id) => withdrawPriceProposal(applicationId, id), 'Đã thu hồi đề xuất.')}>Thu hồi đề xuất</Button>
          </View>
        ) : null}

        {openEntry && !openMine ? (
          <View style={[styles.box, { backgroundColor: colors.moneyTint }]}>
            <Text style={styles.boxTitle}>{poster} đề xuất {formatVnd(openEntry.amount)} cho bạn</Text>
            {openEntry.note ? <Text style={[styles.muted, { fontStyle: 'italic' }]}>{`${poster} nhắn: “${openEntry.note}”`}</Text> : null}
            <Text style={styles.muted}>
              {net(openEntry.amount) ? `Nếu đồng ý, bạn nhận ${net(openEntry.amount)} sau phí ${feePct}% khi được chọn.` : 'Nếu đồng ý, đây sẽ là giá chốt khi được chọn.'}
              {applicable != null ? ` Nếu từ chối, giá ${formatVnd(applicable)} giữ nguyên.` : ''}
            </Text>
            <Button disabled={busy} onPress={() => runOpen((id) => acceptPriceProposal(applicationId, id), `Đã đồng ý ${formatVnd(openEntry.amount)}.`)}>Đồng ý {formatVnd(openEntry.amount)}</Button>
            <Button variant="secondary" disabled={busy} onPress={() => runOpen((id) => rejectPriceProposal(applicationId, id), 'Đã từ chối đề xuất.')}>Từ chối</Button>
          </View>
        ) : null}

        {!openEntry && agreed && agreed.id === last?.id ? (
          <View style={[styles.box, { backgroundColor: colors.brandTint }]}>
            <Text style={styles.boxTitle}>
              {agreed.acceptedByAccountId === viewerId ? 'Bạn' : agreed.acceptedByName ?? poster} đồng ý {formatVnd(agreed.amount)}
            </Text>
            <Text style={styles.muted}>
              Hai bên đã thống nhất {formatVnd(agreed.amount)}. Đây là giá chốt nếu người đăng chọn bạn{agreedNet ? `: bạn nhận ${agreedNet} sau phí ${feePct}%` : ''}. Nếu gửi đề xuất mới, giá này vẫn giữ nguyên cho đến khi có đề xuất mới được đồng ý.
            </Text>
            <Button variant="secondary" disabled={busy} onPress={() => setProposeOpen(true)}>Đề xuất giá</Button>
          </View>
        ) : null}

        {!openEntry && resolved ? (
          <View style={[styles.box, { backgroundColor: colors.bgSunken }]}>
            <Text style={styles.boxTitle}>
              {resolved.status === 'WITHDRAWN'
                ? `${resolvedMine ? 'Bạn' : poster} đã thu hồi đề xuất ${formatVnd(resolved.amount)}`
                : `${resolvedMine ? poster : 'Bạn'} từ chối ${formatVnd(resolved.amount)}`}
            </Text>
            <Text style={styles.muted}>
              Giá {applicable != null ? formatVnd(applicable) : 'hiện tại'} vẫn giữ nguyên{resolved.status === 'REJECTED' && resolvedMine ? ' và bạn vẫn là ứng viên' : ''}. Hiện không có đề xuất nào đang mở, nên bạn hoặc {poster} có thể gửi đề xuất mới.
            </Text>
            <Button variant="secondary" disabled={busy} onPress={() => setProposeOpen(true)}>Đề xuất giá</Button>
          </View>
        ) : null}

        {!openEntry && !last ? (
          <View style={[styles.box, { backgroundColor: colors.bgSunken }]}>
            <Text style={styles.boxTitle}>Chưa có đề xuất giá nào</Text>
            <Text style={styles.muted}>
              {poster} có thể chọn bạn với giá ứng tuyển{appliedAmount != null ? ` ${formatVnd(appliedAmount)}` : ' hiện tại'}, hoặc bạn gửi đề xuất giá khác; {poster} sẽ đồng ý hoặc từ chối.
            </Text>
            <Button disabled={busy} onPress={() => setProposeOpen(true)}>Đề xuất giá</Button>
          </View>
        ) : null}

        <View style={styles.history}>
          <Text style={styles.label}>Lịch sử giá</Text>
          {initial
            ? <HistoryRow entry={initial} mine initialLabel poster={poster} />
            : (
              <HistoryShell mine label="Bạn ứng tuyển" amount={taskBudgetAmount} time={formatShortDateTime(applicationCreatedAt)}
                badge={<Badge tone="neutral">{taskBudgetAmount != null ? 'Theo ngân sách ban đầu' : 'Thoả thuận'}</Badge>} />
            )}
          {negotiation.map((e) => <HistoryRow key={e.id} entry={e} mine={e.createdByAccountId === viewerId} poster={poster} />)}
        </View>

        <Text style={styles.footnote}>
          Mỗi lúc chỉ có một đề xuất giá đang mở. Đề xuất phải được đồng ý, từ chối hoặc thu hồi thì bên nào mới gửi được đề xuất mới. Đề xuất bị từ chối hay thu hồi không làm thay đổi giá đang áp dụng.
        </Text>
      </View>

      <ProposeModal
        visible={proposeOpen}
        poster={poster}
        busy={busy}
        onClose={() => setProposeOpen(false)}
        onSubmit={(amount, note) => {
          setProposeOpen(false)
          void run(() => createPriceProposal(applicationId, amount, note || undefined), 'Đã gửi đề xuất giá.')
        }}
      />
    </Card>
  )
}

function Tile({ label, value, hint, active }: { label: string, value: string, hint: string, active?: boolean }) {
  return (
    <View style={[styles.tile, active && { borderColor: colors.brand, backgroundColor: colors.brandTint }]}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.footnote}>{hint}</Text>
    </View>
  )
}

function statusBadge(entry: PriceHistoryEntry, mine: boolean, poster: string) {
  if (entry.status === 'ACCEPTED') return <Badge tone="success">{`${mine ? (entry.acceptedByName ?? poster) : 'Bạn'} đồng ý`}</Badge>
  if (entry.status === 'WITHDRAWN') return <Badge tone="neutral">{`${mine ? 'Bạn' : poster} đã thu hồi`}</Badge>
  if (entry.status === 'REJECTED') return <Badge tone="danger">{`${mine ? 'Người đăng' : 'Bạn'} từ chối`}</Badge>
  return <Badge tone="warning">{mine ? 'Chờ người đăng' : 'Chờ bạn trả lời'}</Badge>
}

function HistoryRow({ entry, mine, poster, initialLabel }: { entry: PriceHistoryEntry, mine: boolean, poster: string, initialLabel?: boolean }) {
  const label = initialLabel ? 'Bạn ứng tuyển' : mine ? 'Bạn đề xuất' : `${poster} đề xuất`
  return <HistoryShell mine={mine} label={label} amount={entry.amount} time={formatShortDateTime(entry.createdAt)} badge={statusBadge(entry, mine, poster)} />
}

function HistoryShell({ mine, label, amount, time, badge }: { mine: boolean, label: string, amount: number | null, time: string, badge: React.ReactNode }) {
  return (
    <View style={styles.hrow}>
      <View style={[styles.hicon, { backgroundColor: mine ? colors.brandTint : colors.bgSunken }]}>
        <Feather name={mine ? 'send' : 'user'} size={14} color={mine ? colors.brand : colors.textMuted} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={styles.rowBetween}>
          <Text style={styles.hlabel}>{label}</Text>
          <Text style={styles.hamount}>{amount != null ? formatVnd(amount) : 'Thoả thuận'}</Text>
        </View>
        <View style={styles.rowBetween}>
          <View style={{ flexShrink: 1 }}>{badge}</View>
          <Text style={styles.footnote}>{time}</Text>
        </View>
      </View>
    </View>
  )
}

function ProposeModal({ visible, poster, busy, onClose, onSubmit }: {
  visible: boolean, poster: string, busy: boolean, onClose: () => void, onSubmit: (amount: number, note: string) => void
}) {
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const submit = () => {
    const v = Number(amount)
    if (!amount.trim() || Number.isNaN(v) || v < BUDGET_MIN_THOUSAND || v > BUDGET_MAX_THOUSAND) {
      setError(`Mức giá phải từ ${(BUDGET_MIN_THOUSAND * 1000).toLocaleString('vi-VN')}\u00A0đ đến ${(BUDGET_MAX_THOUSAND * 1000).toLocaleString('vi-VN')}\u00A0đ.`)
      return
    }
    onSubmit(v * 1000, note.trim())
    setAmount('')
    setNote('')
  }
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.modalCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.heading}>Đề xuất giá</Text>
            <Pressable onPress={onClose} hitSlop={12}><Feather name="x" size={20} color={colors.textMuted} /></Pressable>
          </View>
          <Text style={styles.muted}>Đề xuất này hiện ngay cho {poster} và vào lịch sử giá của việc.</Text>
          <TextField
            label={`Mức bạn đề nghị (nghìn đồng)${amount ? ` = ${formatThousandVnd(amount)}` : ''}`}
            value={amount}
            onChangeText={(v) => { setAmount(v.replace(/\D/g, '')); setError('') }}
            keyboardType="number-pad"
            error={error}
            editable={!busy}
          />
          <QuickAmountChips value={amount} onChange={setAmount} disabled={busy} />
          <TextField label="Lời nhắn (không bắt buộc)" value={note} onChangeText={setNote} multiline editable={!busy}
            style={{ minHeight: 70, textAlignVertical: 'top' }} />
          <Button onPress={submit} disabled={busy}>Gửi đề xuất</Button>
          <Button variant="secondary" onPress={onClose}>Huỷ</Button>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  gap: { gap: spacing.sp3 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sp2 },
  label: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  heading: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  muted: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, color: colors.textMuted, lineHeight: 20 },
  footnote: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, color: colors.textMuted, lineHeight: 18 },
  tile: { padding: spacing.sp3, borderRadius: radius.md, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.bgSunken, gap: 2 },
  tileValue: { fontFamily: typography.fontBlack, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  box: { padding: spacing.sp3, borderRadius: radius.md, gap: spacing.sp2 },
  boxTitle: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  history: { gap: spacing.sp3, paddingTop: spacing.sp3, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  hrow: { flexDirection: 'row', gap: spacing.sp3 },
  hicon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  hlabel: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  hamount: { fontFamily: typography.fontBold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textTitle },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: spacing.gutterMobile },
  modalCard: { backgroundColor: colors.surfaceCard, borderRadius: radius.lg, padding: spacing.sp4, gap: spacing.sp3 },
})
