import { useEffect, useState, type ReactNode } from 'react'
import { Image, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import { Badge } from '../../../components/Badge'
import { Button } from '../../../components/Button'
import type { ChatMessageResponse, ExtraCostBatchStatus } from '../../../api/chat'
import { EXTRA_COST_WITHDRAW_REASON_LABEL } from '../../../api/poster'
import { borderWidth, colors, radius, spacing, typography } from '../../../theme/tokens'
import { formatChatTime, formatVnd } from '../../../utils/chatFormat'
import { ImageViewer, ProposalStatusBadge, ReactionsBar } from './ChatBits'
import { keepMoneyTogether } from '../../../utils/textWrap'

// Cac the tuong tac trong chat (de xuat gia, doi lich, chi phi phat sinh, doi gio can xac nhan) - port tu web.
// Cum icon canh the cua web duoc thay bang nhan giu lau mo bang hanh dong (onOpenActions).

interface FrameProps {
  message: ChatMessageResponse
  viewerAccountId: string
  tone: 'money' | 'brand' | 'plain'
  onOpenActions: (message: ChatMessageResponse) => void
  onReact: (messageId: string, emoji: string) => void
  children: ReactNode
  center?: boolean
  readOnly?: boolean
}

function CardFrame({ message, viewerAccountId, tone, onOpenActions, onReact, children, center, readOnly }: FrameProps) {
  const mine = message.senderAccountId === viewerAccountId
  const toneStyle = tone === 'money' ? styles.money : tone === 'brand' ? styles.brand : styles.plain
  return (
    <View style={{ alignItems: center ? 'center' : mine ? 'flex-end' : 'flex-start' }}>
      <Pressable onLongPress={() => onOpenActions(message)} delayLongPress={250} style={[styles.card, toneStyle]}>
        {children}
        <Text style={styles.sent}>Gửi {formatChatTime(message.createdAt)}</Text>
      </Pressable>
      {!center && (
        <ReactionsBar reactions={message.reactions} viewerAccountId={viewerAccountId} onToggle={(e) => onReact(message.id, e)} readOnly={readOnly} />
      )}
    </View>
  )
}

interface CommonProps {
  message: ChatMessageResponse
  viewerAccountId: string
  busy: boolean
  onOpenActions: (message: ChatMessageResponse) => void
  onReact: (messageId: string, emoji: string) => void
  // Hoi thoai da dong: chi xem, an het nut Dong y/Tu choi/Thu hoi.
  readOnly?: boolean
}

export function PriceProposalCard({
  message, viewerAccountId, busy, platformFeeRate, onAccept, onReject, onWithdraw, onOpenActions, onReact, readOnly,
}: CommonProps & { platformFeeRate: number | null, onAccept: () => void, onReject: () => void, onWithdraw: () => void }) {
  const mine = message.senderAccountId === viewerAccountId
  const status = message.proposalStatus ?? 'PROPOSED'
  const proposed = status === 'PROPOSED'
  const active = status !== 'REJECTED' && status !== 'WITHDRAWN' && status !== 'EXPIRED'
  const amount = message.priceProposalAmount ?? 0
  return (
    <CardFrame message={message} viewerAccountId={viewerAccountId} tone={active ? 'money' : 'plain'} onOpenActions={onOpenActions} onReact={onReact} readOnly={readOnly}>
      <View style={styles.headRow}>
        <Text style={[styles.label, active && { color: colors.moneyFg }]}>{mine ? 'Bạn đề xuất giá' : 'Đề xuất giá'}</Text>
        <ProposalStatusBadge status={status} mine={mine} closed={readOnly} />
      </View>
      <Text style={[styles.amount, { color: active ? colors.moneyStrong : colors.textMuted }, !active && styles.struck]}>
        {formatVnd(amount)}
      </Text>
      {active && platformFeeRate != null && (
        <View style={{ marginTop: 2 }}>
          <Text style={styles.small}>Phí nền tảng ({Math.round(platformFeeRate * 100)}%): −{formatVnd(amount * platformFeeRate)}</Text>
          <Text style={styles.small}>Tasker thực nhận: {formatVnd(amount * (1 - platformFeeRate))}</Text>
        </View>
      )}
      {!!message.body && <Text style={styles.note} textBreakStrategy="balanced">{keepMoneyTogether(message.body)}</Text>}
      {proposed && !readOnly && (
        <View style={styles.actions}>
          {mine ? (
            <Button variant="secondary" disabled={busy} onPress={onWithdraw}>Thu hồi</Button>
          ) : (
            <>
              <Button disabled={busy} onPress={onAccept}>{`Đồng ý ${formatVnd(amount)}`}</Button>
              <Button variant="secondary" disabled={busy} onPress={onReject}>Từ chối</Button>
            </>
          )}
        </View>
      )}
    </CardFrame>
  )
}

export function RescheduleProposalCard({
  message, viewerAccountId, busy, onAccept, onReject, onWithdraw, onOpenActions, onReact, readOnly,
}: CommonProps & { onAccept: () => void, onReject: () => void, onWithdraw: () => void }) {
  const mine = message.senderAccountId === viewerAccountId
  const status = message.proposalStatus ?? 'PROPOSED'
  const proposed = status === 'PROPOSED'
  return (
    <CardFrame message={message} viewerAccountId={viewerAccountId} tone={proposed ? 'brand' : 'plain'} onOpenActions={onOpenActions} onReact={onReact} readOnly={readOnly}>
      <View style={styles.headRow}>
        <Text style={styles.label}>{mine ? 'Bạn đề xuất đổi lịch' : 'Đề xuất đổi lịch'}</Text>
        <ProposalStatusBadge status={status} mine={mine} closed={readOnly} />
      </View>
      <View style={styles.inline}>
        <Feather name="calendar" size={18} color={colors.brandStrong} />
        <Text style={styles.when}>{message.proposedTime ? formatChatTime(message.proposedTime) : '—'}</Text>
      </View>
      {!!message.body && <Text style={styles.note} textBreakStrategy="balanced">{keepMoneyTogether(message.body)}</Text>}
      {proposed && !readOnly && (
        <View style={styles.actions}>
          {mine ? (
            <Button variant="secondary" disabled={busy} onPress={onWithdraw}>Thu hồi</Button>
          ) : (
            <>
              <Button disabled={busy} onPress={onAccept}>Đồng ý đổi lịch</Button>
              <Button variant="secondary" disabled={busy} onPress={onReject}>Từ chối</Button>
            </>
          )}
        </View>
      )}
    </CardFrame>
  )
}

// Badge cua mobile khong co tone "money" nhu web -> CONFIRMED dung "brand" de tach khoi APPROVED.
const BATCH_BADGE: Record<ExtraCostBatchStatus, { tone: 'warning' | 'success' | 'neutral' | 'danger' | 'brand', icon: keyof typeof Feather.glyphMap, label: string }> = {
  PENDING: { tone: 'warning', icon: 'clock', label: 'Chờ duyệt' },
  APPROVED: { tone: 'success', icon: 'check', label: 'Đã đồng ý khoảng giá' },
  // Them 2026-10-31 (mo hinh khoang gia + xac nhan gia thuc te) - chi CONFIRMED moi tinh vao tong.
  CONFIRMED: { tone: 'brand', icon: 'file-text', label: 'Đã xác nhận giá' },
  REJECTED: { tone: 'danger', icon: 'x', label: 'Đã từ chối' },
  WITHDRAWN: { tone: 'neutral', icon: 'corner-up-left', label: 'Đã thu hồi' },
  // APPROVED qua 6h chua xac nhan gia (hoac phien "Nap" lien quan het han) - BE tu revert ve day.
  EXPIRED: { tone: 'neutral', icon: 'clock', label: 'Hết hạn xác nhận giá' },
}

function rangeLabel(minAmount: number, maxAmount: number) {
  return `${formatVnd(minAmount)} – ${formatVnd(maxAmount)}`
}

// "Con Xh Yp de xac nhan gia" tu confirmDeadlineAt - chi la hien thi, FE KHONG tu chuyen trang thai
// (batch van APPROVED tren man hinh den khi BE tra EXPIRED o lan doc sau, lazy-expire).
function formatCountdown(deadlineIso: string, now: number): string | null {
  const left = new Date(deadlineIso).getTime() - now
  if (left <= 0) return null
  const hours = Math.floor(left / 3_600_000)
  const minutes = Math.floor((left % 3_600_000) / 60_000)
  return `Còn ${hours}h${String(minutes).padStart(2, '0')}p để xác nhận giá`
}

/**
 * The tin nhan EXTRA_COST_BATCH - port tu task-connect-fe/src/features/chat/components/ExtraCostBatchCard.tsx
 * (mo hinh khoang gia + xac nhan gia thuc te, 2026-10-31). Moi khoan hien KHOANG min-max cho den khi
 * batch CONFIRMED moi hien gia thuc te + anh hoa don. Nhom nut theo "mine": Poster thay Dong y/Tu choi
 * (PENDING) hoac ghi chu cho (APPROVED); Tasker thay Thu hoi (PENDING) hoac Xac nhan gia thuc te/Huy
 * khoan nay (APPROVED).
 */
export function ExtraCostBatchCard({
  message, viewerAccountId, busy, onApprove, onReject, onWithdraw, onOpenConfirmPrice, onOpenWithdrawReason,
  onOpenActions, onReact, readOnly,
}: CommonProps & {
  onApprove: () => void
  onReject: () => void
  // Thu hoi NHANH khi batch con PENDING (ly do tuy chon) - khac onOpenWithdrawReason (batch da
  // APPROVED, bat buoc chon ly do qua sheet rieng).
  onWithdraw: () => void
  onOpenConfirmPrice: () => void
  onOpenWithdrawReason: () => void
}) {
  const [viewer, setViewer] = useState<{ gallery: 'photo' | 'receipt', index: number } | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const mine = message.senderAccountId === viewerAccountId
  const batch = message.extraCostBatch
  const approvedDeadline = batch?.status === 'APPROVED' ? batch.confirmDeadlineAt : null

  // Nhip 1 phut cho dong ho "Con Xh Yp" - hook phai goi KHONG dieu kien (truoc early-return
  // "!batch" ben duoi), neu khong se vi pham rules-of-hooks.
  useEffect(() => {
    if (!approvedDeadline) return
    const t = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [approvedDeadline])

  if (!batch) return null
  const pending = batch.status === 'PENDING'
  const approved = batch.status === 'APPROVED'
  const confirmed = batch.status === 'CONFIRMED'
  const tinted = pending || approved
  const badge = BATCH_BADGE[batch.status]
  const photos = batch.items.filter((item) => item.photoUrl != null)
  const receipts = confirmed ? batch.items.filter((item) => item.receiptPhotoUrl != null) : []
  const countdownLabel = approved && batch.confirmDeadlineAt ? formatCountdown(batch.confirmDeadlineAt, now) : null
  const gallery = viewer?.gallery === 'receipt' ? receipts : photos
  return (
    <CardFrame message={message} viewerAccountId={viewerAccountId} tone={tinted ? 'money' : 'plain'} onOpenActions={onOpenActions} onReact={onReact} readOnly={readOnly}>
      <View style={styles.headRow}>
        <Text style={[styles.label, tinted && { color: colors.moneyFg }]}>
          {mine ? `Bạn đăng chi phí phát sinh · lần ${batch.batchNo}` : `Chi phí phát sinh · lần ${batch.batchNo}`}
        </Text>
        <Badge tone={badge.tone} icon={badge.icon}>{badge.label}</Badge>
      </View>
      {batch.items.map((item, i) => (
        <View key={i} style={{ marginBottom: spacing.sp1 }}>
          <View style={styles.itemRow}>
            <Text style={styles.itemName}>{item.name}</Text>
            <Text style={styles.itemAmount}>
              {confirmed && item.actualAmount != null
                ? `+${formatVnd(item.actualAmount)}`
                : `+${rangeLabel(item.minAmount, item.maxAmount)}`}
            </Text>
          </View>
          {confirmed && (
            <Text style={styles.small}>{`Khoảng đã duyệt ${rangeLabel(item.minAmount, item.maxAmount)}`}</Text>
          )}
        </View>
      ))}
      {photos.length > 0 && (
        <View style={styles.photos}>
          {photos.map((item, i) => (
            <Pressable key={i} onPress={() => setViewer({ gallery: 'photo', index: i })}>
              <Image source={{ uri: item.photoUrl! }} style={styles.photo} />
            </Pressable>
          ))}
        </View>
      )}
      {receipts.length > 0 && (
        <View style={{ marginTop: spacing.sp2 }}>
          <Text style={styles.small}>Ảnh hoá đơn</Text>
          <View style={styles.photos}>
            {receipts.map((item, i) => (
              <Pressable key={i} onPress={() => setViewer({ gallery: 'receipt', index: i })}>
                <Image source={{ uri: item.receiptPhotoUrl! }} style={styles.photo} />
              </Pressable>
            ))}
          </View>
        </View>
      )}
      <Text style={[styles.amount, { color: tinted ? colors.moneyStrong : colors.textTitle, marginTop: spacing.sp2 }]}>
        {confirmed ? `+${formatVnd(batch.totalAmount ?? 0)}` : `+${rangeLabel(batch.totalMinAmount, batch.totalMaxAmount)}`}
      </Text>
      {!confirmed && batch.status !== 'WITHDRAWN' && (
        <Text style={styles.small}>Khoảng giá — chưa phải số tiền cuối cùng.</Text>
      )}
      {!!batch.note && <Text style={styles.note}>{batch.note}</Text>}
      {approved && countdownLabel && (
        <View style={{ marginTop: spacing.sp3, alignSelf: 'flex-start' }}>
          <Badge tone="warning" icon="clock">{countdownLabel}</Badge>
        </View>
      )}
      {batch.status === 'WITHDRAWN' && batch.withdrawReasonCode && (
        <View style={styles.reasonBox}>
          <Text style={styles.label}>Lý do thu hồi</Text>
          <Text style={styles.note}>{EXTRA_COST_WITHDRAW_REASON_LABEL[batch.withdrawReasonCode]}</Text>
          {!!batch.withdrawReasonNote && <Text style={styles.small}>{batch.withdrawReasonNote}</Text>}
        </View>
      )}
      {pending && !readOnly && (
        <View style={styles.actions}>
          {mine ? (
            <Button variant="secondary" disabled={busy} onPress={onWithdraw}>Thu hồi</Button>
          ) : (
            <>
              <Button disabled={busy} onPress={onApprove}>Đồng ý khoảng giá</Button>
              <Button variant="secondary" disabled={busy} onPress={onReject}>Từ chối</Button>
            </>
          )}
        </View>
      )}
      {approved && !readOnly && (
        mine ? (
          <View style={styles.actions}>
            <Button disabled={busy} onPress={onOpenConfirmPrice}>Xác nhận giá thực tế</Button>
            <Button variant="secondary" disabled={busy} onPress={onOpenWithdrawReason}>Huỷ khoản này</Button>
          </View>
        ) : (
          <Text style={styles.small}>Đang chờ Tasker đi mua và xác nhận giá thật.</Text>
        )
      )}
      {viewer !== null && (
        <ImageViewer
          images={gallery.map((p) => ({
            url: (viewer.gallery === 'photo' ? p.photoUrl : p.receiptPhotoUrl)!, fileName: p.name,
          }))}
          startIndex={viewer.index}
          onClose={() => setViewer(null)}
        />
      )}
    </CardFrame>
  )
}

export function TimeChangeReconfirmCard({
  createdAt, kind: messageKind = 'time', reasons = null, fallbackPriceLabel = null, newScheduledAtLabel, pendingResponse,
  canReconfirm, busy, onReconfirm, actionLabel, onAction,
}: {
  createdAt: string
  // 'time' = Poster doi gio, 'time-set' = Poster chot gio lan dau (gio cu la "thoa thuan"),
  // 'price' = Poster tu choi de xuat gia (2026-11-06, cung 1 nut "Van nhan viec").
  kind?: 'time' | 'time-set' | 'price'
  // Gia chot da dinh dang neu Tasker tiep tuc (chi dung cho kind='price'), null neu khong co ngan sach.
  fallbackPriceLabel?: string | null
  // Ly do THAT SU dang cho Tasker xac nhan (tu don cua Tasker), chi truyen cho tin "can xac nhan" GAN NHAT. Khi co
  // va the dang pendingResponse thi noi dung the theo day thay vi theo kind: ca gio lan gia -> gop 1 the, 1 ly do da
  // het thi khong noi sai. null/undefined (Poster, chua tai don) -> dung kind cua tin.
  reasons?: { time: boolean; price: boolean; timeIsFirstSet: boolean } | null
  newScheduledAtLabel: string | null
  pendingResponse: boolean
  canReconfirm: boolean
  busy: boolean
  onReconfirm: () => void
  actionLabel?: string
  onAction?: () => void
}) {
  const showButton = pendingResponse && canReconfirm
  // Dang cho xac nhan thi theo ly do thuc te cua don; da xu ly xong (lich su) thi theo loai tin goc.
  let kind: 'time' | 'time-set' | 'price' | 'both' = messageKind
  if (pendingResponse && reasons) {
    if (reasons.time && reasons.price) kind = 'both'
    else if (reasons.time) kind = reasons.timeIsFirstSet ? 'time-set' : 'time'
    else if (reasons.price) kind = 'price'
  }
  const isPrice = kind === 'price'
  const timeLabel = kind === 'time-set' || (kind === 'both' && reasons?.timeIsFirstSet) ? 'Thời gian làm việc' : 'Thời gian mới'
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={[styles.card, pendingResponse ? styles.money : styles.plain, { opacity: pendingResponse ? 1 : 0.85 }]}>
        <View style={styles.inline}>
          <Feather name={isPrice ? 'dollar-sign' : 'calendar'} size={18} color={colors.brandStrong} />
          <Text style={[styles.label, { flexShrink: 1 }]}>
            {kind === 'both'
              ? 'Cần bạn xác nhận lại'
              : isPrice ? 'Người đăng đã từ chối đề xuất giá' : kind === 'time-set' ? 'Người đăng đã chốt thời gian' : 'Người đăng vừa đổi thời gian mong muốn'}
          </Text>
        </View>
        {kind === 'both' ? (
          <>
            <Text style={styles.note}>
              • {timeLabel}: <Text style={styles.when}>{newScheduledAtLabel ?? 'Chưa xác định'}</Text>
            </Text>
            <Text style={styles.note}>
              • Người đăng đã từ chối đề xuất giá, giá chốt là <Text style={styles.when}>{fallbackPriceLabel ?? 'theo thoả thuận'}</Text> theo ngân sách đã đăng
            </Text>
          </>
        ) : isPrice ? (
          <Text style={styles.note}>
            Nếu bạn vẫn nhận việc, giá chốt là <Text style={styles.when}>{fallbackPriceLabel ?? 'theo thoả thuận'}</Text> theo ngân sách đã đăng.
          </Text>
        ) : (
          <Text style={styles.note}>
            {timeLabel}: <Text style={styles.when}>{newScheduledAtLabel ?? 'Chưa xác định'}</Text>.
          </Text>
        )}
        {showButton && (
          <View style={styles.actions}>
            <Button disabled={busy} loading={busy} onPress={onReconfirm}>Vẫn nhận việc</Button>
          </View>
        )}
        {actionLabel && onAction && (
          <Pressable onPress={onAction} hitSlop={8} style={[styles.inline, { marginTop: spacing.sp2 }]}>
            <Feather name="list" size={13} color={colors.textLink} />
            <Text style={styles.link}>{actionLabel}</Text>
          </Pressable>
        )}
        <Text style={styles.sent}>Gửi {formatChatTime(createdAt)}</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { maxWidth: '90%', minWidth: 240, borderRadius: radius.lg, padding: spacing.sp4, borderWidth: borderWidth.base },
  money: { backgroundColor: colors.moneyTint, borderColor: colors.money },
  brand: { backgroundColor: colors.brandTint, borderColor: colors.brand },
  plain: { backgroundColor: colors.surfaceCard, borderColor: colors.border, opacity: 0.9 },
  headRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sp2, marginBottom: spacing.sp2 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  label: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: typography.label.letterSpacing },
  amount: { fontFamily: typography.fontBlack, fontSize: 24 },
  struck: { textDecorationLine: 'line-through' },
  small: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  note: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody, marginTop: 4 },
  when: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  actions: { gap: spacing.sp2, marginTop: spacing.sp3 },
  sent: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted, marginTop: spacing.sp2 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sp2 },
  itemName: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  itemAmount: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp2, marginTop: spacing.sp2 },
  photo: { width: 64, height: 64, borderRadius: radius.sm, backgroundColor: colors.bgSunken },
  reasonBox: { marginTop: spacing.sp3, padding: spacing.sp3, borderRadius: radius.md, backgroundColor: colors.bgSunken },
  link: { fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textLink },
})
