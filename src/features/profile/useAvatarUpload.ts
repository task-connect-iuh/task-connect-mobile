import { useState } from 'react'
import * as ImagePicker from 'expo-image-picker'
import { ApiError } from '../../api/client'
import { createAvatarUploadUrl, updateMyProfile } from '../../api/users'
import type { ProfileResponse } from '../../api/users'
import { toast } from '../../stores/toastStore'
import { uploadFileToPresignedUrl } from '../../utils/s3Upload'
import { guessFileContentType } from '../../utils/verificationFormat'

// Whitelist khop dung common/storage/ImageContentTypes.java (giong PersonalInfoSection).
const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export type AvatarSource = 'camera' | 'library'

/**
 * Doi anh dai dien ngay tu man Ho so (2026-11-15): chup bang camera hoac chon tu thu vien, cat vuong 1:1, tai len S3 qua
 * presigned URL roi luu avatarUrl vao ho so - cung luong voi Cai dat -> Thong tin ca nhan. Chi dung khi ho so da ton tai.
 */
export function useAvatarUpload(onUpdated: (next: ProfileResponse) => void) {
  const [uploading, setUploading] = useState(false)

  /** Xin quyen, mo camera/thu vien, tai anh len va cap nhat ho so; loi hien toast, huy chon thi bo qua. */
  async function pickAndUpload(source: AvatarSource) {
    const permission = source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) {
      toast.danger(source === 'camera' ? 'Cần cấp quyền camera để chụp ảnh đại diện.' : 'Cần cấp quyền truy cập thư viện ảnh để đổi ảnh đại diện.')
      return
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, allowsEditing: true, aspect: [1, 1] }
    const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options)
    if (result.canceled || !result.assets[0]) return
    const asset = result.assets[0]
    const contentType = guessFileContentType(asset.uri, asset.mimeType)
    if (!contentType || !ALLOWED_AVATAR_TYPES.includes(contentType)) {
      toast.danger('Chỉ nhận ảnh JPEG, PNG hoặc WEBP.')
      return
    }
    setUploading(true)
    try {
      const { uploadUrl, publicUrl } = await createAvatarUploadUrl(contentType)
      await uploadFileToPresignedUrl(uploadUrl, asset.uri, contentType)
      onUpdated(await updateMyProfile({ avatarUrl: publicUrl }))
      toast.success('Đã đổi ảnh đại diện.')
    } catch (error) {
      toast.danger(error instanceof ApiError || error instanceof Error ? error.message : 'Tải ảnh lên thất bại.')
    } finally {
      setUploading(false)
    }
  }

  return { uploading, pickAndUpload }
}
