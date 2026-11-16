import { useState, type ReactNode } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { Feather } from '@expo/vector-icons'
import { Badge } from '../../../components/Badge'
import { Button } from '../../../components/Button'
import type { ChatMessageResponse, ExtraCostBatchStatus } from '../../../api/chat'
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

const BATCH_BADGE: Record<ExtraCostBatchStatus, { tone: 'warning' | 'success' | 'neutral' | 'danger', icon: keyof typeof Feather.glyphMap, label: string }> = {
  PENDING: { tone: 'warning', icon: 'clock', label: 'Chờ duyệt' },
  APPROVED: { tone: 'success', icon: 'check', label: 'Đã đồng ý' },
  REJECTED: { tone: 'danger', icon: 'x', label: 'Đã từ chối' },
  WITHDRAWN: { tone: 'neutral', icon: 'corner-up-left', label: 'Đã thu hồi' },
}

export function ExtraCostBatchCard({
  message, viewerAccountId, busy, onApprove, onReject, onWithdraw, onOpenActions, onReact, readOnly,
}: CommonProps & { onApprove: () => void, onReject: () => void, onWithdraw: () => void }) {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null)
  const mine = message.senderAccountId === viewerAccountId
  const batch = message.extraCostBatch
  if (!batch) return null
  const pending = batch.status === 'PENDING'
  const badge = BATCH_BADGE[batch.status]
  const photos = batch.items.filter((item) => item.photoUrl != null)
  return (
    <CardFrame message={message} viewerAccountId={viewerAccountId} tone={pending ? 'money' : 'plain'} onOpenActions={onOpenActions} onReact={onReact} readOnly={readOnly}>
      <View style={styles.headRow}>
        <Text style={[styles.label, pending && { color: colors.moneyFg }]}>{mine ? 'Bạn đăng chi phí phát sinh' : 'Chi phí phát sinh'}</Text>
        <Badge tone={badge.tone} icon={badge.icon}>{badge.label}</Badge>
      </View>
      {batch.items.map((item, i) => (
        <View key={i} style={styles.itemRow}>
          <Text style={styles.itemName}>{item.name}</Text>
          <Text style={styles.itemAmount}>+{formatVnd(item.amount)}</Text>
        </View>
      ))}
      {photos.length > 0 && (
        <View style={styles.photos}>
          {photos.map((item, i) => (
            <Pressable key={i} onPress={() => setViewerIndex(i)}>
              <Image source={{ uri: item.photoUrl! }} style={styles.photo} />
            </Pressable>
          ))}
        </View>
      )}
      <Text style={[styles.amount, { color: pending ? colors.moneyStrong : colors.textTitle, marginTop: spacing.sp2 }]}>
        +{formatVnd(batch.totalAmount)}
      </Text>
      {!!batch.note && <Text style={styles.note}>{batch.note}</Text>}
      {pending && !readOnly && (
        <View style={styles.actions}>
          {mine ? (
            <Button variant="secondary" disabled={busy} onPress={onWithdraw}>Thu hồi</Button>
          ) : (
            <>
              <Button disabled={busy} onPress={onApprove}>Đồng ý</Button>
              <Button variant="secondary" disabled={busy} onPress={onReject}>Từ chối</Button>
            </>
          )}
        </View>
      )}
      {viewerIndex !== null && (
        <ImageViewer
          images={photos.map((p) => ({ url: p.photoUrl!, fileName: p.name }))}
          startIndex={viewerIndex}
          onClose={() => setViewerIndex(null)}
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
  link: { fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textLink },
})
