import type { ChatAttachmentInput, ChatMessageType } from '../api/chat'
import { createAttachmentUploadUrl } from '../api/chat'
import type { SystemParametersResponse } from '../api/systemParameters'
import { uploadFileToPresignedUrl } from './s3Upload'

// Port tu task-connect-fe/src/features/chat/attachmentUpload.ts, doi File -> asset cua expo-image-picker.

export interface PickedFile {
  uri: string
  fileName: string
  mimeType: string
  fileSizeBytes: number
}

const KIND_LABEL: Record<string, string> = { IMAGE: 'ảnh', VIDEO: 'video', FILE: 'file', VOICE: 'ghi âm' }

function getAttachmentLimits(kind: ChatMessageType, params: SystemParametersResponse) {
  switch (kind) {
    case 'IMAGE': return { maxCount: params.chatImageMaxCountPerMessage, maxSizeBytes: params.chatImageMaxSizeMb * 1024 * 1024 }
    case 'VIDEO': return { maxCount: params.chatVideoMaxCountPerMessage, maxSizeBytes: params.chatVideoMaxSizeMb * 1024 * 1024 }
    case 'FILE': return { maxCount: params.chatFileMaxCountPerMessage, maxSizeBytes: params.chatFileMaxSizeMb * 1024 * 1024 }
    case 'VOICE': return { maxCount: 1, maxSizeBytes: params.chatVoiceMaxSizeMb * 1024 * 1024 }
    default: return null
  }
}

/** Chan phia client truoc khi upload; null = hop le (hoac chua co params - de BE quyet dinh). */
export function validateAttachmentSelection(
  kind: ChatMessageType,
  files: PickedFile[],
  params: SystemParametersResponse | null,
): string | null {
  if (!params) return null
  const limits = getAttachmentLimits(kind, params)
  if (!limits) return null
  const label = KIND_LABEL[kind] ?? 'tệp'
  if (files.length > limits.maxCount) return `Chỉ được gửi tối đa ${limits.maxCount} ${label} mỗi lần.`
  const oversized = files.find((file) => file.fileSizeBytes > limits.maxSizeBytes)
  if (oversized) {
    const maxMb = Math.round(limits.maxSizeBytes / (1024 * 1024))
    return `"${oversized.fileName}" vượt quá dung lượng cho phép (tối đa ${maxMb}MB).`
  }
  return null
}

/** Tai tuan tu tung file len S3; nem Error ngay tai file loi dau tien. */
export async function uploadChatAttachments(
  applicationId: string,
  kind: ChatMessageType,
  files: PickedFile[],
): Promise<ChatAttachmentInput[]> {
  const results: ChatAttachmentInput[] = []
  for (const file of files) {
    const { uploadUrl, objectKey } = await createAttachmentUploadUrl(applicationId, file.mimeType, kind)
    await uploadFileToPresignedUrl(uploadUrl, file.uri, file.mimeType)
    results.push({ objectKey, fileName: file.fileName, mimeType: file.mimeType, fileSizeBytes: file.fileSizeBytes })
  }
  return results
}
