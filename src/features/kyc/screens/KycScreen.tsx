import { useCallback, useState } from 'react'
import { ActivityIndicator, Image, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from '@react-navigation/native'
import type { NotificationType } from '../../../api/notifications'
import { useNotificationRefresh } from '../../../hooks/useNotificationRefresh'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { Feather } from '@expo/vector-icons'
import * as ImagePicker from 'expo-image-picker'
import { cancelMyKyc, createKycUploadUrl, getMyLatestKyc, getMyLatestKycDetail, submitKyc } from '../../../api/users'
import type { Gender, KycDetailResponse, KycImageSide, KycStatusResponse } from '../../../api/users'
import { ApiError } from '../../../api/client'
import { useProfileBadgeStore } from '../../../stores/profileBadgeStore'
import { toast } from '../../../stores/toastStore'
import { confirmAlert } from '../../../stores/confirmStore'
import { Alert } from '../../../components/Alert'
import { Badge } from '../../../components/Badge'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { Chip } from '../../../components/Chip'
import { DateField } from '../../../components/DateField'
import { Field } from '../../../components/Field'
import { KeyboardSafeView } from '../../../components/KeyboardSafeView'
import { StickyActionBar } from '../../../components/StickyActionBar'
import { TextField } from '../../../components/TextField'
import { ImageViewer } from '../../chat/components/ChatBits'
import { borderWidth, colors, radius, spacing, typography } from '../../../theme/tokens'
import { uploadFileToPresignedUrl } from '../../../utils/s3Upload'
import { formatDate, formatDateTime, guessFileContentType, maskIdNumber, toTitleCase, todayDateString, yesterdayDateString } from '../../../utils/verificationFormat'
import type { TaskerStackParamList } from '../../../app/navigation/types'

type Props = NativeStackScreenProps<TaskerStackParamList, 'TaskerKyc'>

// Whitelist khop dung common/storage/ImageContentTypes.java (giong KycPage.tsx cua web).
const ALLOWED_ID_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const ID_NUMBER_PATTERN = /^\d{9}$|^\d{12}$/
const GENDER_OPTIONS: { value: Gender, label: string }[] = [
  { value: 'MALE', label: 'Nam' },
  { value: 'FEMALE', label: 'Nữ' },
  { value: 'OTHER', label: 'Khác' },
]
const GENDER_LABEL: Record<Gender, string> = { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' }

// 4 buoc nop KYC - khop KYC_STEPS cua KycPage.tsx (web), icon doi sang Feather.
const KYC_STEPS: { key: string, label: string, icon: keyof typeof Feather.glyphMap }[] = [
  { key: 'form', label: 'Nhập thông tin', icon: 'edit-3' },
  { key: 'doc', label: 'Tải ảnh CCCD', icon: 'credit-card' },
  { key: 'review', label: 'Chờ duyệt', icon: 'clock' },
  { key: 'done', label: 'Được duyệt', icon: 'shield' },
]

interface PickedImage {
  uri: string
  key: string
}

/** Chi so buoc hien tai theo trang thai server - VERIFYING o "Cho duyet", VERIFIED xong ca 4 buoc. */
function kycStepIndex(status: KycStatusResponse['status'] | null): number {
  switch (status) {
    case 'VERIFYING': return 2
    case 'VERIFIED': return 4
    default: return 0
  }
}

/** Thanh 4 buoc ngang gon cho man dien thoai - thay rail LifecycleTracker vertical cua web. */
function KycSteps({ current }: { current: number }) {
  return (
    <View style={styles.stepsRow}>
      {KYC_STEPS.map((step, i) => {
        const done = i < current
        const active = i === current
        const fg = active ? colors.brandStrong : done ? colors.brand : colors.textFaint
        return (
          <View key={step.key} style={styles.step}>
            <View style={[styles.stepDot, { backgroundColor: active ? colors.brand : done ? colors.brandTintStrong : colors.bgSunken }]}>
              <Feather name={done ? 'check' : step.icon} size={14} color={active ? colors.textOnBrand : fg} />
            </View>
            <Text style={[styles.stepLabel, { color: fg, fontFamily: active ? typography.fontSemibold : typography.fontCore }]}>{step.label}</Text>
          </View>
        )
      })}
    </View>
  )
}

/** Mot dong nhan - gia tri trong the thong tin chi doc, tuong duong DataRow cua @ds. */
function DataRow({ label, value, last }: { label: string, value: string, last?: boolean }) {
  return (
    <View style={[styles.dataRow, !last && styles.dataRowBorder]}>
      <Text style={styles.dataLabel}>{label}</Text>
      <Text style={styles.dataValue}>{value}</Text>
    </View>
  )
}

/** O anh CCCD 1 mat: xem truoc anh vua tai (bam de phong to) + 2 nut "Chup anh"/"Thu vien" thay cho FileDropzone cua web. */
function IdImageSlot({ label, image, uploading, disabled, error, onPick, onPreview }: {
  label: string
  image: PickedImage | null
  uploading: boolean
  disabled: boolean
  error?: string
  onPick: (source: 'camera' | 'library') => void
  onPreview: () => void
}) {
  return (
    <View style={styles.slot}>
      <Text style={styles.slotLabel}>{label}</Text>
      <Pressable
        style={[styles.slotPreview, !!error && styles.slotPreviewError]}
        onPress={onPreview}
        disabled={!image || uploading}
        accessibilityLabel={image ? `Phóng to ảnh ${label.toLowerCase()}` : undefined}
      >
        {image
          ? (
              <>
                <Image source={{ uri: image.uri }} style={styles.slotImage} resizeMode="cover" />
                <View style={styles.zoomHint}>
                  <Feather name="maximize-2" size={14} color={colors.textOnBrand} />
                </View>
              </>
            )
          : <Feather name="image" size={28} color={colors.textFaint} />}
        {uploading && (
          <View style={styles.slotOverlay}>
            <ActivityIndicator color={colors.textOnBrand} />
            <Text style={styles.slotOverlayText}>Đang tải…</Text>
          </View>
        )}
      </Pressable>
      <View style={styles.slotActions}>
        <Pressable style={({ pressed }) => [styles.slotButton, pressed && styles.pressed, disabled && styles.disabled]} disabled={disabled} onPress={() => onPick('camera')}>
          <Feather name="camera" size={16} color={colors.brand} />
          <Text style={styles.slotButtonText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>Chụp ảnh</Text>
        </Pressable>
        <Pressable style={({ pressed }) => [styles.slotButton, pressed && styles.pressed, disabled && styles.disabled]} disabled={disabled} onPress={() => onPick('library')}>
          <Feather name="folder" size={16} color={colors.brand} />
          <Text style={styles.slotButtonText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>Thư viện</Text>
        </Pressable>
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  )
}

/**
 * Xac thuc danh tinh (KYC, UC05) cho Tasker - port KycPage.tsx (web), mo tu khoi "Xac minh danh
 * tinh" o tab Ho so. Mot man duy nhat doi noi dung theo trang thai lan nop gan nhat: chua nop/
 * REJECTED/CANCELLED -> form nop (canSubmit, khop KycVerificationService o BE); VERIFYING -> xem
 * ho so da gui + huy; VERIFIED -> the thong tin da duyet chi doc (so CCCD da che, khong hien lai
 * anh giay to - giong web). Khac web: anh CCCD chup thang bang camera hoac chon tu thu vien, thanh
 * buoc ngang thay rail ben phai, thong bao thanh cong qua toast toan cuc.
 */
// Loai push khien trang thai KYC doi trong luc Tasker dang mo san man hinh nay (xem useNotificationRefresh).
const KYC_REFRESH_TYPES = new Set<NotificationType>(['KYC_APPROVED', 'KYC_REJECTED'])

export function KycScreen({ navigation }: Props) {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [latest, setLatest] = useState<KycStatusResponse | null>(null)
  const [loadError, setLoadError] = useState('')

  const [fullNameOnId, setFullNameOnId] = useState('')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [gender, setGender] = useState<Gender | ''>('')
  const [idNumber, setIdNumber] = useState('')
  const [frontImage, setFrontImage] = useState<PickedImage | null>(null)
  const [backImage, setBackImage] = useState<PickedImage | null>(null)
  const [uploadingSide, setUploadingSide] = useState<KycImageSide | null>(null)
  // Cong tac phia client giong checkbox o web - khong gui len BE, chi khoa nut gui.
  const [agree, setAgree] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<{ fullNameOnId?: string, dateOfBirth?: string, gender?: string, idNumber?: string, front?: string, back?: string }>({})
  const [busy, setBusy] = useState(false)

  const [cancelBusy, setCancelBusy] = useState(false)
  const [cancelError, setCancelError] = useState('')

  // Chi tiet ho so: dung cho ca VERIFYING (mo rong "Xem ho so da gui") lan VERIFIED (the chi doc).
  const [detail, setDetail] = useState<KycDetailResponse | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [viewerIndex, setViewerIndex] = useState<number | null>(null)
  // Anh vua chup/chon trong form dang phong to (uri cuc bo) - null la dang dong.
  const [formPreviewUri, setFormPreviewUri] = useState<string | null>(null)

  /** Tai trang thai lan nop gan nhat (404 KYC_NOT_FOUND = chua tung nop), kem chi tiet neu da VERIFIED. */
  const load = useCallback(async () => {
    setLoadError('')
    try {
      const response = await getMyLatestKyc()
      setLatest(response)
      // Dong bo badge "!" o tab Ho so (TaskerTabs.tsx) ngay sau khi nop/huy, khong cho push.
      useProfileBadgeStore.getState().setKycStatus(response.status)
      if (response.status === 'VERIFIED') {
        getMyLatestKycDetail().then(setDetail).catch(() => { /* roi ve the rut gon */ })
      }
    } catch (error) {
      if (error instanceof ApiError && error.code === 'USR-404-KYC_NOT_FOUND') {
        setLatest(null)
        useProfileBadgeStore.getState().setKycStatus('NOT_SUBMITTED')
      } else {
        setLoadError(error instanceof ApiError ? error.message : 'Không tải được trạng thái xác thực. Kiểm tra mạng rồi thử lại.')
      }
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      let active = true
      void load().finally(() => { if (active) setLoading(false) })
      return () => { active = false }
    }, [load]),
  )

  // Admin vua duyet/tu choi KYC luc Tasker dang mo san man hinh nay (WebSocket) - tu lam moi, khong bat roi man hinh roi vao lai (2026-10-28).
  useNotificationRefresh(KYC_REFRESH_TYPES, () => { void load() })

  /** Keo de lam moi - dong luon phan "Xem ho so da gui" dang mo de lan mo sau tai lai du lieu moi. */
  async function handleRefresh() {
    setRefreshing(true)
    setDetailOpen(false)
    await load()
    setRefreshing(false)
  }

  const canSubmit = !latest || latest.status === 'REJECTED' || latest.status === 'CANCELLED'

  // Khi form dang hien, thanh buoc phan anh tien do dien tai cho (giong trackerStep cua web).
  const infoFilled = fullNameOnId.trim() !== '' && dateOfBirth !== '' && !!gender && ID_NUMBER_PATTERN.test(idNumber.trim())
  const imagesUploaded = !!frontImage && !!backImage
  const stepIndex = !canSubmit
    ? kycStepIndex(latest ? latest.status : null)
    : infoFilled && imagesUploaded ? 2 : infoFilled ? 1 : 0

  /** Mo rong/thu gon "Xem ho so da gui" khi dang VERIFYING - tai chi tiet o lan mo dau tien. */
  function toggleDetail() {
    if (detailOpen) {
      setDetailOpen(false)
      return
    }
    setDetailOpen(true)
    if (detail) return
    setDetailError('')
    setDetailLoading(true)
    getMyLatestKycDetail()
      .then(setDetail)
      .catch((error) => setDetailError(error instanceof ApiError ? error.message : 'Không tải được hồ sơ đã gửi. Kiểm tra mạng rồi thử lại.'))
      .finally(() => setDetailLoading(false))
  }

  /** Hoi xac nhan roi huy lan nop dang VERIFYING (khoa pessimistic o BE tranh dua voi Admin duyet). */
  function confirmCancel() {
    if (!latest) return
    confirmAlert(
      'Huỷ hồ sơ xác thực danh tính?',
      'Bạn sẽ cần nộp lại từ đầu nếu muốn xác thực danh tính sau này.',
      [
        { text: 'Đóng', style: 'cancel' },
        {
          text: 'Huỷ hồ sơ',
          style: 'destructive',
          onPress: () => void (async () => {
            setCancelBusy(true)
            setCancelError('')
            try {
              await cancelMyKyc(latest.id)
              setDetail(null)
              setDetailOpen(false)
              toast.success('Đã huỷ hồ sơ xác minh danh tính.')
              await load()
            } catch (error) {
              setCancelError(error instanceof ApiError ? error.message : 'Không huỷ được hồ sơ. Kiểm tra mạng rồi thử lại.')
            } finally {
              setCancelBusy(false)
            }
          })(),
        },
      ],
    )
  }

  /** Chup hoac chon anh 1 mat CCCD roi tai thang len S3 qua presigned URL (giong handleUpload cua web). */
  async function handlePick(side: KycImageSide, source: 'camera' | 'library') {
    const errorKey = side === 'FRONT' ? 'front' : 'back'
    setFieldErrors((prev) => ({ ...prev, [errorKey]: undefined }))
    const permission = source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) {
      setFieldErrors((prev) => ({ ...prev, [errorKey]: source === 'camera' ? 'Cần cấp quyền camera để chụp ảnh CCCD.' : 'Cần cấp quyền thư viện ảnh để chọn ảnh CCCD.' }))
      return
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 }
    const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options)
    if (result.canceled || !result.assets[0]) return
    const asset = result.assets[0]
    const contentType = guessFileContentType(asset.uri, asset.mimeType)
    if (!contentType || !ALLOWED_ID_IMAGE_TYPES.includes(contentType)) {
      setFieldErrors((prev) => ({ ...prev, [errorKey]: 'Chỉ nhận ảnh JPEG, PNG hoặc WEBP.' }))
      return
    }
    setUploadingSide(side)
    try {
      const { uploadUrl, objectKey } = await createKycUploadUrl(side, contentType)
      await uploadFileToPresignedUrl(uploadUrl, asset.uri, contentType)
      const picked = { uri: asset.uri, key: objectKey }
      if (side === 'FRONT') setFrontImage(picked)
      else setBackImage(picked)
    } catch (error) {
      const message = error instanceof ApiError || error instanceof Error ? error.message : 'Tải ảnh lên thất bại.'
      setFieldErrors((prev) => ({ ...prev, [errorKey]: message }))
    } finally {
      setUploadingSide(null)
    }
  }

  /** Kiem tra tung o giong web roi nop ho so; thanh cong thi xoa form va tai lai trang thai. */
  async function handleSubmit() {
    const nextErrors: typeof fieldErrors = {}
    if (!fullNameOnId.trim()) nextErrors.fullNameOnId = 'Nhập họ tên đúng như trên CCCD.'
    if (!dateOfBirth) nextErrors.dateOfBirth = 'Nhập ngày sinh.'
    else if (dateOfBirth >= todayDateString()) nextErrors.dateOfBirth = 'Ngày sinh phải ở trong quá khứ.'
    if (!gender) nextErrors.gender = 'Chọn giới tính.'
    if (!ID_NUMBER_PATTERN.test(idNumber.trim())) nextErrors.idNumber = 'Số CCCD/CMND gồm 9 hoặc 12 chữ số.'
    if (!frontImage) nextErrors.front = 'Tải ảnh mặt trước.'
    if (!backImage) nextErrors.back = 'Tải ảnh mặt sau.'
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0 || !frontImage || !backImage || !gender) {
      toast.danger('Vui lòng điền đầy đủ thông tin bắt buộc.')
      return
    }

    setBusy(true)
    try {
      await submitKyc({
        fullNameOnId: toTitleCase(fullNameOnId),
        dateOfBirth,
        gender,
        idNumber: idNumber.trim(),
        idCardFrontKey: frontImage.key,
        idCardBackKey: backImage.key,
      })
      setFullNameOnId('')
      setDateOfBirth('')
      setGender('')
      setIdNumber('')
      setFrontImage(null)
      setBackImage(null)
      setAgree(false)
      setDetail(null)
      toast.success('Nộp hồ sơ xác minh danh tính thành công, đang chờ xét duyệt.')
      await load()
    } catch (error) {
      toast.danger(error instanceof ApiError ? error.message : 'Không nộp được hồ sơ. Kiểm tra mạng rồi thử lại.')
    } finally {
      setBusy(false)
    }
  }

  const header = (
    <View style={styles.header}>
      <Pressable onPress={() => navigation.goBack()} hitSlop={12} accessibilityLabel="Quay lại">
        <Feather name="arrow-left" size={24} color={colors.textTitle} />
      </Pressable>
      <Text style={styles.headerTitle}>Xác thực danh tính</Text>
      <View style={styles.headerSpacer} />
    </View>
  )

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.headerWrap}>{header}</View>
        <View style={styles.centerFill}><ActivityIndicator size="large" color={colors.brand} /></View>
      </SafeAreaView>
    )
  }

  const formLocked = busy || uploadingSide !== null

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <KeyboardSafeView>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} colors={[colors.brand]} tintColor={colors.brand} />}
        >
          {header}
          <Text style={styles.subtitle}>Bắt buộc trước khi khai báo kỹ năng và nhận việc.</Text>

          {loadError ? <Alert tone="danger" title="Không tải được trạng thái">{loadError}</Alert> : null}

          <Card>
            <KycSteps current={stepIndex} />
          </Card>

          {canSubmit && (
            <Card>
              <View style={styles.cardGap}>
                {latest?.status === 'REJECTED' && (
                  <Alert tone="danger" title="Hồ sơ trước bị từ chối">
                    {latest.rejectionReason ? `Lý do: ${latest.rejectionReason}` : 'Kiểm tra lại thông tin và ảnh giấy tờ rồi nộp lại.'}
                  </Alert>
                )}
                {latest?.status === 'CANCELLED' && (
                  <Alert tone="info" title="Bạn đã huỷ hồ sơ gần nhất">Nộp lại hồ sơ mới bên dưới khi sẵn sàng.</Alert>
                )}

                <Text style={styles.cardTitle}>Thông tin trên CCCD</Text>
                <TextField
                  label="Họ và tên trên CCCD *"
                  value={fullNameOnId}
                  onChangeText={setFullNameOnId}
                  onBlur={() => setFullNameOnId((current) => (current.trim() ? toTitleCase(current) : current))}
                  editable={!busy}
                  autoCapitalize="words"
                  error={fieldErrors.fullNameOnId}
                />
                <DateField label="Ngày sinh *" value={dateOfBirth} onChange={setDateOfBirth} max={yesterdayDateString()} startWithYear editable={!busy} error={fieldErrors.dateOfBirth} />
                <Field label="Giới tính" required error={fieldErrors.gender}>
                  <View style={styles.chipWrap}>
                    {GENDER_OPTIONS.map((option) => (
                      <Chip key={option.value} selected={gender === option.value} onPress={() => !busy && setGender(option.value)}>{option.label}</Chip>
                    ))}
                  </View>
                </Field>
                <View>
                  <TextField
                    label="Số CCCD/CMND *"
                    value={idNumber}
                    onChangeText={(v) => setIdNumber(v.replace(/\D/g, ''))}
                    keyboardType="number-pad"
                    maxLength={12}
                    editable={!busy}
                    error={fieldErrors.idNumber}
                  />
                  {!fieldErrors.idNumber ? <Text style={styles.hintText}>9 hoặc 12 chữ số</Text> : null}
                </View>

                <View style={styles.divider} />

                <View>
                  <Text style={styles.cardTitle}>Ảnh CCCD</Text>
                  <Text style={styles.hintText}>Hai mặt, chụp đủ sáng, không loá. Chỉ dùng để xác minh và xử lý khiếu nại.</Text>
                </View>
                <View style={styles.slotRow}>
                  <IdImageSlot
                    label="Mặt trước"
                    image={frontImage}
                    uploading={uploadingSide === 'FRONT'}
                    disabled={formLocked}
                    error={fieldErrors.front}
                    onPick={(source) => void handlePick('FRONT', source)}
                    onPreview={() => frontImage && setFormPreviewUri(frontImage.uri)}
                  />
                  <IdImageSlot
                    label="Mặt sau"
                    image={backImage}
                    uploading={uploadingSide === 'BACK'}
                    disabled={formLocked}
                    error={fieldErrors.back}
                    onPick={(source) => void handlePick('BACK', source)}
                    onPreview={() => backImage && setFormPreviewUri(backImage.uri)}
                  />
                </View>

                <Pressable style={({ pressed }) => [styles.agreeRow, pressed && styles.pressed]} onPress={() => !busy && setAgree((v) => !v)}>
                  <Feather name={agree ? 'check-square' : 'square'} size={22} color={agree ? colors.brand : colors.textMuted} />
                  <View style={styles.flexGrow}>
                    <Text style={styles.agreeTitle}>Tôi xác nhận thông tin là của tôi</Text>
                    <Text style={styles.hintText}>TaskConnect chỉ dùng ảnh giấy tờ để xác minh danh tính và xử lý khiếu nại. Không hiển thị cho người dùng khác.</Text>
                  </View>
                </Pressable>
              </View>
            </Card>
          )}

          {!canSubmit && latest?.status === 'VERIFYING' && (
            <Card>
              <View style={styles.cardGap}>
                <Badge tone="warning" icon="clock">Đang chờ duyệt</Badge>
                <Alert tone="info" title="Hồ sơ xác thực danh tính đang được xử lý">
                  Hồ sơ của bạn đang chờ xét duyệt, thường dưới 24 giờ làm việc. Bạn đã có thể khai báo kỹ năng và nộp chứng chỉ trong lúc chờ.
                </Alert>
                <Text style={styles.mutedText}>Nộp lúc {formatDateTime(latest.submittedAt)}</Text>
                {cancelError ? <Alert tone="danger" title="Không huỷ được hồ sơ">{cancelError}</Alert> : null}

                <Button variant="secondary" onPress={toggleDetail}>{detailOpen ? 'Ẩn hồ sơ đã gửi' : 'Xem hồ sơ đã gửi'}</Button>
                {detailOpen && (
                  <View style={styles.cardGap}>
                    {detailLoading ? <ActivityIndicator color={colors.brand} /> : null}
                    {detailError ? <Alert tone="danger" title="Không tải được hồ sơ">{detailError}</Alert> : null}
                    {detail && (
                      <>
                        <View style={styles.sunkenBox}>
                          <Text style={styles.sectionLabel}>THÔNG TIN KHAI TRÊN CCCD</Text>
                          <DataRow label="Họ và tên trên CCCD" value={detail.fullNameOnId} />
                          <DataRow label="Ngày sinh" value={detail.dateOfBirth ? formatDate(detail.dateOfBirth) : '—'} />
                          <DataRow label="Giới tính" value={detail.gender ? GENDER_LABEL[detail.gender] : '—'} />
                          <DataRow label="Số CCCD/CMND" value={detail.idNumber} last />
                        </View>
                        <Text style={styles.sectionLabel}>ẢNH GIẤY TỜ · BẤM ĐỂ PHÓNG TO</Text>
                        <View style={styles.slotRow}>
                          {[detail.idCardFrontViewUrl, detail.idCardBackViewUrl].map((url, index) => (
                            <Pressable key={url} style={styles.slot} onPress={() => setViewerIndex(index)}>
                              <Image source={{ uri: url }} style={styles.detailImage} resizeMode="cover" />
                              <Text style={styles.hintText}>{index === 0 ? 'Mặt trước CCCD' : 'Mặt sau CCCD'}</Text>
                            </Pressable>
                          ))}
                        </View>
                      </>
                    )}
                  </View>
                )}

                <Button variant="danger" onPress={confirmCancel} loading={cancelBusy}>Huỷ hồ sơ</Button>
              </View>
            </Card>
          )}

          {!canSubmit && latest?.status === 'VERIFIED' && (
            <Card>
              <View style={styles.cardGap}>
                <Badge tone="success" icon="check-circle">
                  {latest.reviewedAt ? `Đã xác minh ${formatDate(latest.reviewedAt)}` : 'Đã xác minh'}
                </Badge>
                <Text style={styles.sectionLabel}>THÔNG TIN ĐÃ ĐƯỢC DUYỆT · CHỈ ĐỌC</Text>
                {detail
                  ? (
                      <View>
                        <DataRow label="Họ tên trên CCCD" value={detail.fullNameOnId} />
                        <DataRow label="Số CCCD/CMND" value={maskIdNumber(detail.idNumber)} />
                        <DataRow label="Ngày sinh" value={detail.dateOfBirth ? formatDate(detail.dateOfBirth) : '—'} />
                        <DataRow label="Ảnh CCCD" value="2 mặt · đã lưu an toàn" last />
                      </View>
                    )
                  : <Text style={styles.mutedText}>Danh tính của bạn đã được TaskConnect xác minh.</Text>}
                <View style={styles.lockRow}>
                  <Feather name="lock" size={14} color={colors.textMuted} />
                  <Text style={styles.hintText}>Ảnh giấy tờ không hiển thị lại để bảo vệ thông tin cá nhân.</Text>
                </View>
              </View>
            </Card>
          )}
        </ScrollView>
        {canSubmit ? (
          <StickyActionBar>
            <View style={{ flex: 1 }}>
              <Button onPress={() => void handleSubmit()} loading={busy} disabled={uploadingSide !== null || !agree}>
                {latest?.status === 'REJECTED' || latest?.status === 'CANCELLED' ? 'Gửi lại hồ sơ' : 'Gửi hồ sơ xác thực'}
              </Button>
            </View>
          </StickyActionBar>
        ) : null}
      </KeyboardSafeView>

      {viewerIndex !== null && detail && (
        <ImageViewer
          images={[
            { url: detail.idCardFrontViewUrl, fileName: 'Mặt trước CCCD' },
            { url: detail.idCardBackViewUrl, fileName: 'Mặt sau CCCD' },
          ]}
          startIndex={viewerIndex}
          onClose={() => setViewerIndex(null)}
        />
      )}

      {formPreviewUri && (
        <ImageViewer
          images={[{ url: formPreviewUri, fileName: 'Ảnh CCCD' }]}
          startIndex={0}
          onClose={() => setFormPreviewUri(null)}
        />
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgApp },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  headerWrap: { padding: spacing.gutterMobile },
  content: { padding: spacing.gutterMobile, gap: spacing.sp4, paddingBottom: spacing.sp10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  headerSpacer: { width: 24 },
  subtitle: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, marginTop: -spacing.sp2 },
  cardGap: { gap: spacing.sp4 },
  cardTitle: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  sectionLabel: { fontFamily: typography.fontMedium, fontSize: typography.label.fontSize, color: colors.textMuted },
  mutedText: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  hintText: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textFaint, marginTop: spacing.sp1 },
  errorText: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.danger },
  divider: { borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp2 },
  flexGrow: { flex: 1 },
  pressed: { transform: [{ translateY: 1 }] },
  disabled: { opacity: 0.5 },

  stepsRow: { flexDirection: 'row' },
  step: { flex: 1, alignItems: 'center', gap: spacing.sp1 },
  stepDot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stepLabel: { fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, textAlign: 'center' },

  slotRow: { flexDirection: 'row', gap: spacing.sp3 },
  slot: { flex: 1, gap: spacing.sp2 },
  slotLabel: { fontFamily: typography.fontMedium, fontSize: typography.label.fontSize, color: colors.textMuted },
  slotPreview: {
    height: 110, borderRadius: radius.md, borderWidth: borderWidth.base, borderColor: colors.border, borderStyle: 'dashed',
    backgroundColor: colors.bgSunken, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  slotPreviewError: { borderColor: colors.danger },
  slotImage: { width: '100%', height: '100%' },
  slotOverlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(4,37,34,0.6)', alignItems: 'center', justifyContent: 'center', gap: spacing.sp1 },
  slotOverlayText: { fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textOnBrand },
  slotActions: { flexDirection: 'row', gap: spacing.sp2 },
  slotButton: {
    flex: 1, minHeight: spacing.tapMin, borderRadius: radius.md, borderWidth: borderWidth.base, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: spacing.sp1, paddingVertical: spacing.sp2,
  },
  slotButtonText: { fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.brand, textAlign: 'center' },
  zoomHint: {
    position: 'absolute', right: spacing.sp2, bottom: spacing.sp2, width: 28, height: 28, borderRadius: 14,
    backgroundColor: 'rgba(4,37,34,0.6)', alignItems: 'center', justifyContent: 'center',
  },
  detailImage: { width: '100%', height: 110, borderRadius: radius.md, borderWidth: borderWidth.base, borderColor: colors.border },

  agreeRow: { flexDirection: 'row', gap: spacing.sp3, alignItems: 'flex-start', minHeight: spacing.tapMin },
  agreeTitle: { fontFamily: typography.fontMedium, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },

  sunkenBox: { backgroundColor: colors.bgSunken, borderRadius: radius.md, padding: spacing.sp4, gap: spacing.sp1 },
  dataRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sp3, paddingVertical: spacing.sp2 },
  dataRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  dataLabel: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, flexShrink: 0 },
  dataValue: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody, flex: 1, textAlign: 'right' },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
})
