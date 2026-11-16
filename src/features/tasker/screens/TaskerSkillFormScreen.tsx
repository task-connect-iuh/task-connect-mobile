import { useEffect, useState } from 'react'
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { Feather } from '@expo/vector-icons'
import * as DocumentPicker from 'expo-document-picker'
import * as ImagePicker from 'expo-image-picker'
import {
  createCertificateUploadUrl,
  getMySkills,
  listCertificateRequirements,
  listServiceCategories,
  submitSkill,
} from '../../../api/users'
import type { CategoryCertificateRequirementResponse, ServiceCategoryResponse, TaskerSkillResponse } from '../../../api/users'
import { ApiError } from '../../../api/client'
import { toast } from '../../../stores/toastStore'
import { Alert } from '../../../components/Alert'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { DateField } from '../../../components/DateField'
import { Field } from '../../../components/Field'
import { KeyboardSafeView } from '../../../components/KeyboardSafeView'
import { SelectField } from '../../../components/SelectField'
import { StickyActionBar } from '../../../components/StickyActionBar'
import { TextField } from '../../../components/TextField'
import { QuickAmountChips } from '../../../components/QuickAmountChips'
import { ImageViewer } from '../../chat/components/ChatBits'
import { borderWidth, colors, radius, spacing, typography } from '../../../theme/tokens'
import { uploadFileToPresignedUrl } from '../../../utils/s3Upload'
import { tomorrowDateString } from '../../../utils/taskForm'
import { guessFileContentType, todayDateString } from '../../../utils/verificationFormat'
import type { TaskerStackParamList } from '../../../app/navigation/types'

type Props = NativeStackScreenProps<TaskerStackParamList, 'TaskerSkillForm'>

// Whitelist khop ALLOWED_CERTIFICATE_TYPES cua TaskerSkillsPage.tsx (web) - anh hoac PDF.
const ALLOWED_CERTIFICATE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']

// Bien do gia tham khao, don vi NGHIN dong (go "50" nghia la 50.000 d) - nguong chot cung nguoi
// dung 2026-09-16, khop @Min/@Max priceMin/priceMax o SubmitSkillRequest.java (giong web).
const PRICE_MIN_THOUSAND = 50
const PRICE_MAX_THOUSAND = 10_000
const PRICE_RANGE_MESSAGE = `Giá tham khảo phải từ ${(PRICE_MIN_THOUSAND * 1000).toLocaleString('vi-VN')}\u00A0đ đến ${(PRICE_MAX_THOUSAND * 1000).toLocaleString('vi-VN')}\u00A0đ.`

interface PickedCertificate {
  uri: string
  name: string
  key: string
  isPdf: boolean
}

/** Chuoi so (don vi nghin dong) co nam trong bien do cho phep khong - rong coi nhu hop le vi gia khong bat buoc. */
function isPriceInRange(digitsInThousand: string) {
  if (!digitsInThousand) return true
  const n = Number(digitsInThousand)
  return !Number.isNaN(n) && n >= PRICE_MIN_THOUSAND && n <= PRICE_MAX_THOUSAND
}

/** "222" (nghin dong) -> "= 222.000 đ" de nguoi dung thay ro so tien that; rong neu chua nhap. */
function thousandHint(digitsInThousand: string) {
  const n = Number(digitsInThousand)
  if (!digitsInThousand || Number.isNaN(n)) return 'Đơn vị nghìn đồng — vd nhập 50 nghĩa là 50.000 đ.'
  return `= ${(n * 1000).toLocaleString('vi-VN')}\u00A0đ`
}

/**
 * Form khai bao ky nang gop nop chung chi cho MOT nhom dich vu - port SkillForm trong
 * TaskerSkillsPage.tsx (web), tach thanh man rieng trong stack. Dung cho ca lan dau va nop lai
 * sau REJECTED/CANCELLED; quy tac kiem tra giong het web (gia "tat ca hoac khong", ngay cap
 * khong o tuong lai, ngay het han tuy chon nhung phai sau hom nay). File chung chi: chup anh,
 * chon anh hoac chon PDF thay cho FileDropzone. Nop xong quay ve TaskerSkills kem thong bao.
 */
export function TaskerSkillFormScreen({ navigation, route }: Props) {
  const { categoryId } = route.params

  const [category, setCategory] = useState<ServiceCategoryResponse | null>(null)
  const [existing, setExisting] = useState<TaskerSkillResponse | undefined>(undefined)
  const [requirements, setRequirements] = useState<CategoryCertificateRequirementResponse[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [yearsExperience, setYearsExperience] = useState('')
  const [priceMin, setPriceMin] = useState('')
  const [priceMax, setPriceMax] = useState('')
  const [certificateTypeId, setCertificateTypeId] = useState('')
  const [certificateNumber, setCertificateNumber] = useState('')
  const [issuingAuthority, setIssuingAuthority] = useState('')
  const [issuedDate, setIssuedDate] = useState('')
  const [expiryDate, setExpiryDate] = useState('')
  const [file, setFile] = useState<PickedCertificate | null>(null)
  const [uploading, setUploading] = useState(false)
  // Dang phong to anh chung chi vua chup/chon (PDF khong phong to duoc trong app).
  const [previewOpen, setPreviewOpen] = useState(false)

  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  // Tai ten nhom dich vu, ho so cu (de dien san kinh nghiem/gia khi nop lai) va loai chung chi chap nhan.
  useEffect(() => {
    let cancelled = false
    Promise.all([listServiceCategories(), getMySkills(), listCertificateRequirements(categoryId)])
      .then(([categoryList, skillList, requirementList]) => {
        if (cancelled) return
        setCategory(categoryList.find((c) => c.id === categoryId) ?? null)
        const previous = skillList.find((s) => s.categoryId === categoryId)
        setExisting(previous)
        if (previous) {
          setYearsExperience(String(previous.yearsExperience))
          // BE luu dong nguyen, chia 1000 de hien dung don vi nghin da nhap luc dau.
          if (previous.priceMin != null) setPriceMin(String(Math.round(previous.priceMin / 1000)))
          if (previous.priceMax != null) setPriceMax(String(Math.round(previous.priceMax / 1000)))
        }
        setRequirements(requirementList)
        if (requirementList.length === 1) setCertificateTypeId(requirementList[0].certificateTypeId)
      })
      .catch((error) => { if (!cancelled) setLoadError(error instanceof ApiError ? error.message : 'Không tải được dữ liệu. Kiểm tra mạng rồi thử lại.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [categoryId])

  /** Tai 1 file da chon len S3 qua presigned URL rieng tu cua chung chi, luu objectKey de nop. */
  async function uploadPicked(uri: string, name: string, mimeType: string | null | undefined) {
    const contentType = guessFileContentType(uri, mimeType)
    if (!contentType || !ALLOWED_CERTIFICATE_TYPES.includes(contentType)) {
      setErrors((prev) => ({ ...prev, file: 'Chỉ nhận ảnh JPEG/PNG/WEBP hoặc file PDF.' }))
      return
    }
    setUploading(true)
    try {
      const { uploadUrl, objectKey } = await createCertificateUploadUrl(categoryId, contentType)
      await uploadFileToPresignedUrl(uploadUrl, uri, contentType)
      setFile({ uri, name, key: objectKey, isPdf: contentType === 'application/pdf' })
    } catch (error) {
      setErrors((prev) => ({ ...prev, file: error instanceof ApiError || error instanceof Error ? error.message : 'Tải file lên thất bại.' }))
    } finally {
      setUploading(false)
    }
  }

  /** Chup anh / chon anh tu thu vien bang expo-image-picker. */
  async function pickImage(source: 'camera' | 'library') {
    setErrors((prev) => ({ ...prev, file: '' }))
    const permission = source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) {
      setErrors((prev) => ({ ...prev, file: source === 'camera' ? 'Cần cấp quyền camera để chụp chứng chỉ.' : 'Cần cấp quyền thư viện ảnh để chọn ảnh chứng chỉ.' }))
      return
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 }
    const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options)
    if (result.canceled || !result.assets[0]) return
    const asset = result.assets[0]
    await uploadPicked(asset.uri, asset.fileName ?? 'Ảnh chứng chỉ', asset.mimeType)
  }

  /** Chon file PDF (chung chi ban mem) bang expo-document-picker. */
  async function pickPdf() {
    setErrors((prev) => ({ ...prev, file: '' }))
    const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true })
    if (result.canceled || !result.assets[0]) return
    const asset = result.assets[0]
    await uploadPicked(asset.uri, asset.name, asset.mimeType)
  }

  /** Kiem tra giong SkillForm.handleSubmit cua web roi nop; loi validate field-map tu BE gan vao dung o. */
  async function handleSubmit() {
    const today = todayDateString()
    const nextErrors: Record<string, string> = {}
    const years = Number(yearsExperience)
    if (!yearsExperience || Number.isNaN(years) || years < 0 || years > 60) nextErrors.yearsExperience = 'Nhập số năm kinh nghiệm hợp lệ (0-60).'
    if (priceMin && !priceMax) nextErrors.priceMax = 'Đã nhập giá tối thiểu thì phải nhập cả giá tối đa.'
    if (!priceMin && priceMax) nextErrors.priceMin = 'Đã nhập giá tối đa thì phải nhập cả giá tối thiểu.'
    if (priceMin && !isPriceInRange(priceMin)) nextErrors.priceMin = PRICE_RANGE_MESSAGE
    if (priceMax && !isPriceInRange(priceMax)) nextErrors.priceMax = PRICE_RANGE_MESSAGE
    if (!nextErrors.priceMin && !nextErrors.priceMax && priceMin && priceMax && Number(priceMax) <= Number(priceMin)) {
      nextErrors.priceMax = 'Giá tối đa phải lớn hơn giá tối thiểu.'
    }
    if (!certificateTypeId) nextErrors.certificateTypeId = 'Chọn loại chứng chỉ.'
    if (!certificateNumber.trim()) nextErrors.certificateNumber = 'Nhập số hiệu chứng chỉ.'
    if (!issuingAuthority.trim()) nextErrors.issuingAuthority = 'Nhập nơi cấp.'
    if (!issuedDate) nextErrors.issuedDate = 'Nhập ngày cấp.'
    else if (issuedDate > today) nextErrors.issuedDate = 'Ngày cấp không được ở tương lai.'
    if (expiryDate) {
      if (expiryDate <= today) nextErrors.expiryDate = 'Ngày hết hạn phải sau ngày hiện tại.'
      else if (issuedDate && expiryDate < issuedDate) nextErrors.expiryDate = 'Ngày hết hạn phải sau ngày cấp.'
    }
    if (!file) nextErrors.file = 'Tải file chứng chỉ.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0 || !file) {
      toast.danger('Vui lòng điền đầy đủ thông tin bắt buộc.')
      return
    }

    setBusy(true)
    try {
      await submitSkill({
        categoryId,
        yearsExperience: years,
        priceMin: priceMin.trim() ? Number(priceMin) * 1000 : undefined,
        priceMax: priceMax.trim() ? Number(priceMax) * 1000 : undefined,
        certificateTypeId,
        certificateNumber: certificateNumber.trim(),
        issuingAuthority: issuingAuthority.trim(),
        issuedDate,
        expiryDate: expiryDate || undefined,
        fileKey: file.key,
      })
      toast.success('Nộp hồ sơ kỹ năng thành công, đang chờ xét duyệt.')
      navigation.popTo('TaskerSkills')
    } catch (error) {
      const fieldErrors = error instanceof ApiError && error.details && typeof error.details === 'object'
        ? error.details as Record<string, string>
        : null
      if (fieldErrors && Object.keys(fieldErrors).length > 0) {
        setErrors((prev) => {
          const next = { ...prev }
          for (const [key, message] of Object.entries(fieldErrors)) next[key === 'fileKey' ? 'file' : key] = message
          return next
        })
        toast.danger('Một số thông tin chưa hợp lệ, kiểm tra lại các ô được đánh dấu.')
      } else {
        toast.danger(error instanceof ApiError ? error.message : 'Không nộp được hồ sơ. Kiểm tra mạng rồi thử lại.')
      }
    } finally {
      setBusy(false)
    }
  }

  const title = existing ? 'Nộp lại kỹ năng' : 'Khai báo kỹ năng'
  const locked = busy || uploading

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <KeyboardSafeView>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <View style={styles.header}>
            <Pressable onPress={() => navigation.goBack()} hitSlop={12} accessibilityLabel="Quay lại">
              <Feather name="arrow-left" size={24} color={colors.textTitle} />
            </Pressable>
            <Text style={styles.headerTitle}>{title}</Text>
            <View style={styles.headerSpacer} />
          </View>
          {category ? <Text style={styles.subtitle}>{category.name}</Text> : null}

          {loading ? <ActivityIndicator size="large" color={colors.brand} /> : null}
          {loadError ? <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert> : null}

          {!loading && !loadError && (
            <>
              {existing?.verificationStatus === 'REJECTED' && existing.latestCertificationRejectionReason ? (
                <Alert tone="danger" title="Lần nộp trước bị từ chối">{existing.latestCertificationRejectionReason}</Alert>
              ) : null}

              <Card>
                <View style={styles.cardGap}>
                  <Text style={styles.cardTitle}>Kinh nghiệm & giá tham khảo</Text>
                  <TextField
                    label="Số năm kinh nghiệm *"
                    value={yearsExperience}
                    onChangeText={(v) => setYearsExperience(v.replace(/\D/g, ''))}
                    keyboardType="number-pad"
                    maxLength={2}
                    editable={!busy}
                    error={errors.yearsExperience}
                  />
                  {category && category.minExperienceYears > 0 && !errors.yearsExperience ? (
                    <Text style={styles.hintText}>Nhóm này yêu cầu tối thiểu {category.minExperienceYears} năm kinh nghiệm.</Text>
                  ) : null}
                  <View>
                    <TextField
                      label="Giá tối thiểu (nghìn đồng)"
                      value={priceMin}
                      onChangeText={(v) => setPriceMin(v.replace(/\D/g, ''))}
                      keyboardType="number-pad"
                      maxLength={5}
                      editable={!busy}
                      error={errors.priceMin}
                    />
                    <QuickAmountChips value={priceMin} onChange={setPriceMin} disabled={busy} />
                    {!errors.priceMin ? <Text style={styles.hintText}>{thousandHint(priceMin)}</Text> : null}
                  </View>
                  <View>
                    <TextField
                      label="Giá tối đa (nghìn đồng)"
                      value={priceMax}
                      onChangeText={(v) => setPriceMax(v.replace(/\D/g, ''))}
                      keyboardType="number-pad"
                      maxLength={5}
                      editable={!busy}
                      error={errors.priceMax}
                    />
                    <QuickAmountChips value={priceMax} onChange={setPriceMax} disabled={busy} />
                    {!errors.priceMax ? <Text style={styles.hintText}>{priceMax ? thousandHint(priceMax) : 'Để trống cả hai ô giá nếu chưa muốn công bố. Đã nhập một ô thì phải nhập cả hai.'}</Text> : null}
                  </View>
                </View>
              </Card>

              <Card>
                <View style={styles.cardGap}>
                  <Text style={styles.cardTitle}>Chứng chỉ hành nghề</Text>
                  <Field label="Loại chứng chỉ" required error={errors.certificateTypeId} hint="Chỉ cần một trong các loại dưới đây được duyệt">
                    <SelectField
                      value={certificateTypeId}
                      onChange={setCertificateTypeId}
                      disabled={busy || !requirements}
                      placeholder="Chọn loại chứng chỉ"
                      options={(requirements ?? []).map((r) => ({ value: r.certificateTypeId, label: r.certificateTypeName }))}
                    />
                  </Field>
                  <TextField
                    label="Số hiệu chứng chỉ *"
                    value={certificateNumber}
                    onChangeText={setCertificateNumber}
                    maxLength={100}
                    editable={!busy}
                    autoCapitalize="characters"
                    error={errors.certificateNumber}
                  />
                  <TextField
                    label="Nơi cấp *"
                    value={issuingAuthority}
                    onChangeText={setIssuingAuthority}
                    maxLength={255}
                    editable={!busy}
                    error={errors.issuingAuthority}
                  />
                  <DateField label="Ngày cấp *" value={issuedDate} onChange={setIssuedDate} max={todayDateString()} startWithYear editable={!busy} error={errors.issuedDate} hint="Không được ở tương lai" />
                  <DateField
                    label="Ngày hết hạn"
                    value={expiryDate}
                    onChange={setExpiryDate}
                    min={tomorrowDateString()}
                    clearable
                    placeholder="Không có hạn"
                    editable={!busy}
                    error={errors.expiryDate}
                    hint="Không bắt buộc — để trống nếu chứng chỉ có hiệu lực vĩnh viễn"
                  />

                  <Field label="File chứng chỉ" required error={errors.file} hint="Ảnh chụp hoặc file PDF">
                    <Pressable
                      style={[styles.filePreview, !!errors.file && styles.filePreviewError]}
                      onPress={() => file && !file.isPdf && setPreviewOpen(true)}
                      disabled={!file || file.isPdf || uploading}
                    >
                      {file && !file.isPdf ? (
                        <>
                          <Image source={{ uri: file.uri }} style={styles.fileImage} resizeMode="cover" />
                          <View style={styles.zoomHint}>
                            <Feather name="maximize-2" size={14} color={colors.textOnBrand} />
                          </View>
                        </>
                      ) : null}
                      {file?.isPdf ? (
                        <View style={styles.pdfRow}>
                          <Feather name="file-text" size={28} color={colors.brand} />
                          <Text style={styles.pdfName} numberOfLines={2}>{file.name}</Text>
                        </View>
                      ) : null}
                      {!file && !uploading ? <Feather name="upload" size={28} color={colors.textFaint} /> : null}
                      {uploading && (
                        <View style={styles.overlay}>
                          <ActivityIndicator color={colors.textOnBrand} />
                          <Text style={styles.overlayText}>Đang tải…</Text>
                        </View>
                      )}
                    </Pressable>
                    <View style={styles.fileActions}>
                      {([
                        { key: 'camera', icon: 'camera', label: 'Chụp ảnh', onPress: () => void pickImage('camera') },
                        { key: 'library', icon: 'image', label: 'Ảnh có sẵn', onPress: () => void pickImage('library') },
                        { key: 'pdf', icon: 'file-text', label: 'File PDF', onPress: () => void pickPdf() },
                      ] as const).map((action) => (
                        <Pressable
                          key={action.key}
                          style={({ pressed }) => [styles.fileButton, pressed && styles.pressed, locked && styles.disabled]}
                          disabled={locked}
                          onPress={action.onPress}
                        >
                          <Feather name={action.icon} size={16} color={colors.brand} />
                          <Text style={styles.fileButtonText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{action.label}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </Field>
                </View>
              </Card>
            </>
          )}
        </ScrollView>
        {!loading && !loadError ? (
          <StickyActionBar>
            <View style={{ flex: 1 }}>
              <Button onPress={() => void handleSubmit()} loading={busy} disabled={uploading}>Nộp hồ sơ</Button>
            </View>
          </StickyActionBar>
        ) : null}
      </KeyboardSafeView>

      {previewOpen && file && !file.isPdf && (
        <ImageViewer images={[{ url: file.uri, fileName: file.name }]} startIndex={0} onClose={() => setPreviewOpen(false)} />
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgApp },
  content: { padding: spacing.gutterMobile, gap: spacing.sp4, paddingBottom: spacing.sp10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  headerSpacer: { width: 24 },
  subtitle: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, marginTop: -spacing.sp2 },
  cardGap: { gap: spacing.sp4 },
  cardTitle: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  hintText: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textFaint, marginTop: spacing.sp1 },
  pressed: { transform: [{ translateY: 1 }] },
  disabled: { opacity: 0.5 },

  filePreview: {
    height: 140, borderRadius: radius.md, borderWidth: borderWidth.base, borderColor: colors.border, borderStyle: 'dashed',
    backgroundColor: colors.bgSunken, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  filePreviewError: { borderColor: colors.danger },
  fileImage: { width: '100%', height: '100%' },
  pdfRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, paddingHorizontal: spacing.sp4 },
  pdfName: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody, flexShrink: 1 },
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(4,37,34,0.6)', alignItems: 'center', justifyContent: 'center', gap: spacing.sp1 },
  overlayText: { fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textOnBrand },
  fileActions: { flexDirection: 'row', gap: spacing.sp2, marginTop: spacing.sp2 },
  fileButton: {
    flex: 1, minHeight: spacing.tapMin, borderRadius: radius.md, borderWidth: borderWidth.base, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: spacing.sp1, paddingVertical: spacing.sp2,
  },
  fileButtonText: { fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.brand, textAlign: 'center' },
  zoomHint: {
    position: 'absolute', right: spacing.sp2, bottom: spacing.sp2, width: 28, height: 28, borderRadius: 14,
    backgroundColor: 'rgba(4,37,34,0.6)', alignItems: 'center', justifyContent: 'center',
  },
})
