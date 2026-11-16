/// <reference lib="dom" />

// PUT truc tiep 1 file local (uri tu expo-image-picker) len S3 presigned URL, khong qua backend
// (apiFetch) - S3 khong hieu ApiResponse envelope cua backend. Khac ban web (nhan thang File):
// RN khong co File tu input, phai tu doc uri thanh Blob truoc qua fetch() noi bo roi PUT blob
// do - pattern chuan cho upload S3 tren React Native, khong can them thu vien nao.
export async function uploadFileToPresignedUrl(uploadUrl: string, uri: string, contentType: string): Promise<void> {
  console.log('[S3Upload] Starting upload:', { uri, contentType, uploadUrlLength: uploadUrl.length })

  // Doc file thanh blob - RN fetch tu uri local
  const fileResponse = await fetch(uri)
  const blob = await fileResponse.blob()

  console.log('[S3Upload] Blob created:', { size: blob.size, type: blob.type })

  // QUAN TRONG: Phai override blob.type thanh contentType chinh xac, vi RN blob.type co the
  // khac voi contentType duoc dung luc tao presigned URL, dan toi 403 tu S3 (signature ko hop le).
  const correctedBlob = blob.type === contentType
    ? blob
    : new Blob([blob], { type: contentType })

  console.log('[S3Upload] Corrected blob type:', correctedBlob.type)

  const response = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': contentType,
      // CHI gui Content-Type, khong them header nao khac (Accept, User-Agent...) - S3 presigned
      // URL chi cho phep dung nhung header da duoc ky luc tao URL.
    },
    body: correctedBlob,
  })

  console.log('[S3Upload] Upload response:', { status: response.status, ok: response.ok })

  if (!response.ok) {
    const errorText = await response.text().catch(() => 'Không đọc được lỗi từ S3')
    console.error('[S3Upload] Upload failed:', { status: response.status, errorText })
    throw new Error(`Tải file lên thất bại (HTTP ${response.status}). Thử lại hoặc chọn ảnh khác.`)
  }

  console.log('[S3Upload] Upload successful')
}
