import { useState } from 'react'
import { Image, Modal, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import { Badge } from '../../../components/Badge'
import { borderWidth, colors, radius, spacing, typography } from '../../../theme/tokens'
import type {
  ChatAttachmentResponse, ChatMessageResponse, ChatReactionResponse, ProposalStatus,
} from '../../../api/chat'
import { keepMoneyTogether } from '../../../utils/textWrap'
import { formatChatTime } from '../../../utils/chatFormat'

// ---------- Nhan trang thai de xuat (port ProposalStatusBadge) ----------

export function ProposalStatusBadge({ status, mine, closed = false }: { status: ProposalStatus, mine: boolean, closed?: boolean }) {
  if (status === 'ACCEPTED') return <Badge tone="success" icon="check">Đã đồng ý</Badge>
  if (status === 'WITHDRAWN') return <Badge tone="neutral" icon="corner-up-left">{mine ? 'Bạn đã thu hồi' : 'Đối phương đã thu hồi'}</Badge>
  if (status === 'REJECTED') return <Badge tone="neutral" icon="x">Không còn hiệu lực</Badge>
  if (status === 'EXPIRED') return <Badge tone="neutral" icon="clock">Đã hết hạn</Badge>
  if (closed) return <Badge tone="neutral" icon="lock">Hội thoại đã đóng</Badge>
  return <Badge tone="warning" icon="clock">{mine ? 'Đang chờ đối phương' : 'Chờ bạn quyết định'}</Badge>
}

// ---------- Trich dan / tom tat tin nhan (port ReplyQuoteHeader + PinnedMessagesBar) ----------

export function quoteSnippet(message: ChatMessageResponse): string {
  if (message.recalledAt) return 'Tin nhắn đã được thu hồi'
  switch (message.messageType) {
    case 'IMAGE': return message.body || 'Đã gửi hình ảnh'
    case 'VIDEO': return message.body || 'Đã gửi video'
    case 'FILE': return message.body || 'Đã gửi file'
    case 'VOICE': return 'Tin nhắn thoại'
    case 'PRICE_PROPOSAL': return 'Đề xuất giá'
    case 'RESCHEDULE_PROPOSAL': return 'Đề xuất đổi lịch'
    case 'EXTRA_COST_BATCH': return 'Chi phí phát sinh'
    default: return message.body ?? ''
  }
}

export function ReplyQuoteHeader({ target, viewerAccountId, onJumpTo, inverse }: {
  target: ChatMessageResponse | null
  viewerAccountId: string
  onJumpTo?: () => void
  /** true khi nam trong bong bong mau brand (tin cua minh) de chu doc duoc tren nen toi. */
  inverse?: boolean
}) {
  const sender = target ? (target.senderAccountId === viewerAccountId ? 'Bạn' : target.senderName ?? 'Người dùng') : 'Tin nhắn gốc'
  const fg = inverse ? colors.onDeepMuted : colors.textMuted
  return (
    <Pressable onPress={onJumpTo} style={[styles.quote, inverse && styles.quoteInverse]}>
      <Text style={[styles.quoteSender, { color: fg }]}>{sender}</Text>
      <Text style={[styles.quoteBody, { color: fg }]} numberOfLines={1}>{target ? quoteSnippet(target) : 'Không còn tồn tại'}</Text>
    </Pressable>
  )
}

export function ReplyComposerBar({ target, viewerAccountId, onCancel }: {
  target: ChatMessageResponse
  viewerAccountId: string
  onCancel: () => void
}) {
  const sender = target.senderAccountId === viewerAccountId ? 'Bạn' : target.senderName ?? 'Người dùng'
  return (
    <View style={styles.replyBar}>
      <Text style={styles.replyBarText} numberOfLines={1}>
        <Text style={{ color: colors.textMuted }}>Đang trả lời {sender}: </Text>{quoteSnippet(target)}
      </Text>
      <Pressable onPress={onCancel} hitSlop={12} accessibilityLabel="Huỷ trả lời">
        <Feather name="x" size={18} color={colors.textMuted} />
      </Pressable>
    </View>
  )
}

export function PinnedMessagesBar({ messages, onJumpTo }: {
  messages: ChatMessageResponse[]
  onJumpTo: (messageId: string) => void
}) {
  const [open, setOpen] = useState(false)
  const pinned = messages
    .filter((m) => !!m.pinnedAt && !m.recalledAt)
    .sort((a, b) => new Date(a.pinnedAt ?? 0).getTime() - new Date(b.pinnedAt ?? 0).getTime())
  if (pinned.length === 0) return null
  const shown = open ? pinned : pinned.slice(-1)
  return (
    <View style={styles.pinBar}>
      {shown.map((m) => (
        <Pressable key={m.id} style={styles.pinRow} onPress={() => onJumpTo(m.id)}>
          <Feather name="bookmark" size={14} color={colors.textMuted} />
          <Text style={styles.pinText} numberOfLines={1}>{quoteSnippet(m)}</Text>
        </Pressable>
      ))}
      {pinned.length > 1 && (
        <Pressable onPress={() => setOpen((v) => !v)} hitSlop={8}>
          <Text style={styles.pinToggle}>{open ? 'Thu gọn' : `Xem ${pinned.length} tin đã ghim`}</Text>
        </Pressable>
      )}
    </View>
  )
}

// ---------- Reactions (port ReactionsBar) ----------

export function ReactionsBar({ reactions, viewerAccountId, onToggle, readOnly = false }: {
  reactions: ChatReactionResponse[]
  viewerAccountId: string
  onToggle: (emoji: string) => void
  // Hoi thoai da dong: chi xem, khong bam de tha/bo cam xuc.
  readOnly?: boolean
}) {
  const groups: { emoji: string, count: number, mine: boolean }[] = []
  for (const r of reactions) {
    const g = groups.find((x) => x.emoji === r.emoji)
    if (g) {
      g.count += 1
      if (r.accountId === viewerAccountId) g.mine = true
    } else {
      groups.push({ emoji: r.emoji, count: 1, mine: r.accountId === viewerAccountId })
    }
  }
  if (groups.length === 0) return null
  return (
    <View style={styles.reactions}>
      {groups.map((g) => (
        <Pressable key={g.emoji} disabled={readOnly} onPress={() => onToggle(g.emoji)} style={[styles.reaction, g.mine && styles.reactionMine]}>
          <Text style={styles.reactionText}>{g.emoji} {g.count}</Text>
        </Pressable>
      ))}
    </View>
  )
}

// ---------- Dong SYSTEM (port SystemMessageRow) ----------

export function SystemMessageRow({ body, createdAt, actionLabel, onAction }: {
  body: string
  createdAt: string
  actionLabel?: string
  onAction?: () => void
}) {
  return (
    <View style={styles.system}>
      <Text style={styles.systemText} textBreakStrategy="balanced">{keepMoneyTogether(body)}</Text>
      <Text style={styles.systemText}>{formatChatTime(createdAt)}</Text>
      {actionLabel && onAction && (
        <Pressable onPress={onAction} hitSlop={8} style={styles.systemAction}>
          <Feather name="list" size={13} color={colors.textLink} />
          <Text style={styles.systemActionText}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  )
}

// ---------- Xem anh toan man hinh (port ImageLightbox) ----------

export function ImageViewer({ images, startIndex, onClose }: {
  images: Pick<ChatAttachmentResponse, 'url' | 'fileName'>[]
  startIndex: number
  onClose: () => void
}) {
  const { width, height } = useWindowDimensions()
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.viewer}>
        <ScrollView
          horizontal pagingEnabled showsHorizontalScrollIndicator={false}
          contentOffset={{ x: startIndex * width, y: 0 }}
        >
          {images.map((img) => (
            <Pressable noFeedback key={img.url} onPress={onClose} style={{ width, height, justifyContent: 'center' }}>
              <Image source={{ uri: img.url }} style={{ width, height: height * 0.8 }} resizeMode="contain" />
            </Pressable>
          ))}
        </ScrollView>
        <Pressable onPress={onClose} style={styles.viewerClose} hitSlop={12} accessibilityLabel="Đóng">
          <Feather name="x" size={26} color={colors.white} />
        </Pressable>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  quote: {
    borderLeftWidth: borderWidth.base, borderLeftColor: colors.brand, backgroundColor: colors.bgSunken,
    borderRadius: radius.sm, paddingHorizontal: spacing.sp2, paddingVertical: spacing.sp1, marginBottom: spacing.sp1,
  },
  quoteInverse: { backgroundColor: colors.brandStrong, borderLeftColor: colors.onDeepMuted },
  quoteSender: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight },
  quoteBody: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight },
  replyBar: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sp2, paddingHorizontal: spacing.sp4,
    paddingVertical: spacing.sp2, backgroundColor: colors.bgSunken, borderTopWidth: borderWidth.hair, borderTopColor: colors.border,
  },
  replyBarText: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textBody },
  pinBar: {
    paddingHorizontal: spacing.sp4, paddingVertical: spacing.sp2, gap: spacing.sp1,
    backgroundColor: colors.bgSunken, borderBottomWidth: borderWidth.hair, borderBottomColor: colors.border,
  },
  pinRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  pinText: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textBody },
  pinToggle: { fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textLink },
  reactions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp1, marginTop: spacing.sp1 },
  reaction: {
    paddingHorizontal: spacing.sp2, paddingVertical: 2, borderRadius: radius.pill,
    borderWidth: borderWidth.hair, borderColor: colors.border, backgroundColor: colors.surfaceCard,
  },
  reactionMine: { borderColor: colors.brand, backgroundColor: colors.brandTint },
  reactionText: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textBody },
  system: {
    alignSelf: 'center', alignItems: 'center', maxWidth: '90%', gap: 2, backgroundColor: colors.bgSunken,
    borderWidth: borderWidth.hair, borderColor: colors.border, borderRadius: radius.lg,
    paddingHorizontal: spacing.sp3, paddingVertical: spacing.sp1,
  },
  systemText: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted, textAlign: 'center' },
  systemAction: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2 },
  systemActionText: { fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textLink },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)' },
  viewerClose: { position: 'absolute', top: spacing.sp12, right: spacing.sp4 },
})
