import { useState } from 'react'
import { Image, Linking, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import type { ChatMessageResponse } from '../../../api/chat'
import { borderWidth, colors, radius, spacing, typography } from '../../../theme/tokens'
import { formatBytes, formatClock } from '../../../utils/chatFormat'
import { ImageViewer, ReactionsBar, ReplyQuoteHeader } from './ChatBits'
import { VoicePlayer } from './VoiceBits'

interface ChatMessageBubbleProps {
  message: ChatMessageResponse
  allMessages: ChatMessageResponse[]
  viewerAccountId: string
  onOpenActions: (message: ChatMessageResponse) => void
  onReact: (messageId: string, emoji: string) => void
  // Hoi thoai da dong: chi xem, khong tha cam xuc.
  readOnly?: boolean
  onJumpTo: (messageId: string) => void
}

/**
 * Tin TEXT/IMAGE/FILE/VIDEO/VOICE (port ChatMessageBubble web). Tren mobile cum icon canh tin duoc thay bang
 * nhan giu lau (long-press) mo bang hanh dong: tha cam xuc, tra loi, ghim, thu hoi.
 */
export function ChatMessageBubble({
  message, allMessages, viewerAccountId, onOpenActions, onReact, onJumpTo, readOnly,
}: ChatMessageBubbleProps) {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null)
  const mine = message.senderAccountId === viewerAccountId
  const align = mine ? 'flex-end' : 'flex-start'

  if (message.recalledAt) {
    return (
      <View style={{ alignItems: align }}>
        <Text style={styles.recalled}>Tin nhắn đã được thu hồi</Text>
      </View>
    )
  }

  const replyTarget = message.replyToMessageId
    ? allMessages.find((m) => m.id === message.replyToMessageId) ?? null
    : null
  const isText = message.messageType === 'TEXT'
  const fg = mine && isText ? colors.textOnBrand : colors.textBody
  const muted = mine && isText ? colors.onDeepMuted : colors.textMuted
  const pinned = !!message.pinnedAt

  return (
    <View style={{ alignItems: align }}>
      <Pressable
        onLongPress={() => onOpenActions(message)}
        delayLongPress={250}
        style={[
          styles.bubble,
          isText
            ? (mine ? styles.mineText : styles.theirsText)
            : styles.media,
          { maxWidth: isText ? '82%' : '86%' },
        ]}
      >
        {message.replyToMessageId && (
          <ReplyQuoteHeader
            target={replyTarget}
            viewerAccountId={viewerAccountId}
            inverse={mine && isText}
            onJumpTo={() => onJumpTo(message.replyToMessageId!)}
          />
        )}

        {message.messageType === 'IMAGE' && (
          <View style={styles.grid}>
            {message.attachments.map((a, i) => (
              <Pressable
                key={a.url}
                onPress={() => setViewerIndex(i)}
                onLongPress={() => onOpenActions(message)}
                style={{ width: message.attachments.length > 1 ? '49%' : '100%' }}
              >
                <Image source={{ uri: a.url }} style={styles.image} resizeMode="cover" />
              </Pressable>
            ))}
          </View>
        )}

        {message.messageType === 'VOICE' && message.attachments[0] && (
          <VoicePlayer url={message.attachments[0].url} />
        )}

        {message.messageType === 'VIDEO' && message.attachments[0] && (
          <Pressable style={styles.fileRow} onPress={() => Linking.openURL(message.attachments[0].url)}>
            <Feather name="play-circle" size={22} color={colors.brand} />
            <Text style={styles.fileName} numberOfLines={1}>Phát video</Text>
            <Text style={styles.fileSize}>{formatBytes(message.attachments[0].fileSizeBytes)}</Text>
          </Pressable>
        )}

        {message.messageType === 'FILE' && message.attachments.map((a) => (
          <Pressable key={a.url} style={styles.fileRow} onPress={() => Linking.openURL(a.url)}>
            <Feather name="file" size={20} color={colors.textBody} />
            <Text style={styles.fileName} numberOfLines={1}>{a.fileName}</Text>
            <Text style={styles.fileSize}>{formatBytes(a.fileSizeBytes)}</Text>
            <Feather name="download" size={16} color={colors.textMuted} />
          </Pressable>
        ))}

        {!!message.body && (
          <Text style={[isText ? styles.textBody : styles.caption, { color: fg }]}>{message.body}</Text>
        )}

        <View style={styles.meta}>
          {pinned && <Feather name="bookmark" size={11} color={muted} />}
          <Text style={[styles.time, { color: muted }]}>{formatClock(message.createdAt)}</Text>
        </View>
      </Pressable>

      <ReactionsBar
        reactions={message.reactions}
        viewerAccountId={viewerAccountId}
        onToggle={(emoji) => onReact(message.id, emoji)}
        readOnly={readOnly}
      />

      {viewerIndex !== null && (
        <ImageViewer images={message.attachments} startIndex={viewerIndex} onClose={() => setViewerIndex(null)} />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  bubble: { borderRadius: radius.lg, paddingHorizontal: spacing.sp3, paddingVertical: spacing.sp2 },
  mineText: {
    backgroundColor: colors.brand, borderWidth: borderWidth.base, borderColor: colors.brand,
    borderBottomRightRadius: radius.sm,
  },
  theirsText: {
    backgroundColor: colors.surfaceCard, borderWidth: borderWidth.base, borderColor: colors.border,
    borderBottomLeftRadius: radius.sm,
  },
  media: { backgroundColor: colors.surfaceCard, borderWidth: borderWidth.base, borderColor: colors.border, padding: spacing.sp2 },
  textBody: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight },
  caption: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, marginTop: spacing.sp2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp1, minWidth: 200 },
  image: { width: '100%', height: 160, borderRadius: radius.sm, backgroundColor: colors.bgSunken },
  fileRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sp2, padding: spacing.sp2,
    borderWidth: borderWidth.hair, borderColor: colors.border, borderRadius: radius.sm, minWidth: 220,
  },
  fileName: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  fileSize: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 2 },
  time: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight },
  recalled: {
    fontFamily: typography.fontCore, fontStyle: 'italic', fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textFaint,
    paddingHorizontal: spacing.sp3, paddingVertical: spacing.sp2,
  },
})
