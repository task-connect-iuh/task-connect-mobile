import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import * as ImagePicker from 'expo-image-picker'
import * as Location from 'expo-location'
import { reverseGeocodeApi } from '../../api/map'
import type { ResolvedAddress } from '../../api/map'
import { createAvatarUploadUrl, getMyProfile, updateMyProfile } from '../../api/users'
import type { ProfileResponse } from '../../api/users'
import type { SecuritySettingsResponse } from '../../api/auth'
import { ApiError } from '../../api/client'
import { toast } from '../../stores/toastStore'
import { useAuthStore } from '../../stores/authStore'
import { Alert } from '../../components/Alert'
import { AddressAutocomplete } from '../../components/AddressAutocomplete'
import { Avatar } from '../../components/Avatar'
import { Badge } from '../../components/Badge'
import { Button } from '../../components/Button'
import { Card } from '../../components/Card'
import { TextField } from '../../components/TextField'
import { VietmapPicker } from '../../components/VietmapPicker'
import { colors, radius, spacing, typography } from '../../theme/tokens'
import { uploadFileToPresignedUrl } from '../../utils/s3Upload'
import { PhoneChangeDialog } from '../profile/PhoneChangeDialog'

// Whitelist khop dung common/storage/ImageContentTypes.java.
const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp']

/** Suy ra content-type tu mimeType cua expo-image-picker, fallback theo duoi file. */
function guessContentType(uri: string, mimeType?: string | null): string | null {
  if (mimeType) return mimeType
  const ext = uri.split('.').pop()?.toLowerCase()
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg'
  if (ext === 'png') return 'image/png'
  if (ext === 'webp') return 'image/webp'
  return null
}

interface PersonalInfoSectionProps {
  security: SecuritySettingsResponse | null
  /** Highlight o Dia chi khi den tu ProfileScreen ("Cap nhat dia chi"). */
  focusAddress?: boolean
}

/**
 * Cai dat -> Thong tin ca nhan (mobile, port tu task-connect-fe/src/features/settings/PersonalInfoTab.tsx, 2026-11-09):
 * noi duy nhat sua anh dai dien, ho ten, so dien thoai, dia chi/khu vuc/toa do - chuyen tu form "Sua ho so" cu cua
 * ProfileScreen.tsx. Form luon o che do sua, nut Luu chi bat khi co thay doi. Anh dai dien luu ngay khi chon (ho so
 * moi thi luu cung lan bam Luu dau tien).
 */
export function PersonalInfoSection({ security, focusAddress }: PersonalInfoSectionProps) {
  const activeRole = useAuthStore((state) => state.activeRole)
  const isTasker = activeRole === 'tasker'

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [isNewProfile, setIsNewProfile] = useState(false)
  const [lastProfile, setLastProfile] = useState<ProfileResponse | null>(null)

  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [addressText, setAddressText] = useState('')
  const [operatingArea, setOperatingArea] = useState('')
  const [locationLat, setLocationLat] = useState<number | null>(null)
  const [locationLng, setLocationLng] = useState<number | null>(null)

  const [showPhoneDialog, setShowPhoneDialog] = useState(false)
  const [showMapPicker, setShowMapPicker] = useState(false)
  const [avatarUploading, setAvatarUploading] = useState(false)
  const [avatarError, setAvatarError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<{ fullName?: string, operatingArea?: string, address?: string }>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [geocoding, setGeocoding] = useState(false)
  const [geocodeError, setGeocodeError] = useState('')

  function applyProfile(profile: ProfileResponse) {
    setFullName(profile.fullName ?? '')
    setPhone(profile.phone ?? '')
    setAvatarUrl(profile.avatarUrl)
    setAddressText(profile.addressText ?? '')
    setOperatingArea(profile.operatingArea ?? '')
    setLocationLat(profile.locationLat)
    setLocationLng(profile.locationLng)
    setLastProfile(profile)
  }

  useEffect(() => {
    let cancelled = false
    getMyProfile()
      .then((profile) => { if (!cancelled) applyProfile(profile) })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof ApiError && error.code === 'USR-404-PROFILE_NOT_FOUND') setIsNewProfile(true)
        else setLoadError(error instanceof ApiError ? error.message : 'Không tải được thông tin. Kiểm tra mạng rồi thử lại.')
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  const dirty = isNewProfile || !lastProfile
    || fullName.trim() !== (lastProfile.fullName ?? '')
    || addressText.trim() !== (lastProfile.addressText ?? '')
    || operatingArea.trim() !== (lastProfile.operatingArea ?? '')
    || locationLat !== lastProfile.locationLat
    || locationLng !== lastProfile.locationLng
    || avatarUrl !== lastProfile.avatarUrl

  /** Chon anh tu thu vien, tai len S3; ho so da co thi luu luon avatarUrl. */
  async function handleAvatarSelect() {
    setAvatarError('')
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) {
      setAvatarError('Cần cấp quyền truy cập thư viện ảnh để đổi ảnh đại diện.')
      return
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 })
    if (result.canceled || !result.assets[0]) return
    const asset = result.assets[0]
    const contentType = guessContentType(asset.uri, asset.mimeType)
    if (!contentType || !ALLOWED_AVATAR_TYPES.includes(contentType)) {
      setAvatarError('Chỉ nhận ảnh JPEG, PNG hoặc WEBP.')
      return
    }
    setAvatarUploading(true)
    try {
      const { uploadUrl, publicUrl } = await createAvatarUploadUrl(contentType)
      await uploadFileToPresignedUrl(uploadUrl, asset.uri, contentType)
      if (isNewProfile) {
        setAvatarUrl(publicUrl)
      } else {
        applyProfile(await updateMyProfile({ avatarUrl: publicUrl }))
        toast.success('Đã đổi ảnh đại diện.')
      }
    } catch (error) {
      setAvatarError(error instanceof ApiError || error instanceof Error ? error.message : 'Tải ảnh lên thất bại.')
    } finally {
      setAvatarUploading(false)
    }
  }

  /** Chi nhan toa do sau khi reverse geocode xac nhan dia chi that trong vung ho tro. */
  async function applyCoordinates(lat: number, lng: number, notFoundMessage: string) {
    setGeocodeError('')
    setGeocoding(true)
    try {
      const result = await reverseGeocodeApi(lat, lng)
      if (!result.supported || !result.addressText) {
        setGeocodeError(notFoundMessage)
        return
      }
      setLocationLat(lat)
      setLocationLng(lng)
      setAddressText(result.addressText)
      if (result.operatingArea) setOperatingArea(result.operatingArea)
      setFieldErrors((prev) => ({ ...prev, address: undefined, operatingArea: undefined }))
    } catch {
      setGeocodeError('Không xác minh được địa chỉ do lỗi mạng. Thử lại.')
    } finally {
      setGeocoding(false)
    }
  }

  async function handleUseCurrentLocation() {
    const permission = await Location.requestForegroundPermissionsAsync()
    if (!permission.granted) {
      setGeocodeError('Cần cấp quyền truy cập vị trí để dùng tính năng này.')
      return
    }
    setGeocoding(true)
    try {
      const position = await Location.getCurrentPositionAsync({})
      await applyCoordinates(position.coords.latitude, position.coords.longitude, 'Không xác định được địa chỉ từ vị trí hiện tại. Gõ địa chỉ và chọn từ gợi ý.')
    } catch {
      setGeocodeError('Không lấy được vị trí hiện tại. Kiểm tra GPS rồi thử lại.')
      setGeocoding(false)
    }
  }

  function applySuggestion(suggestion: ResolvedAddress) {
    setGeocodeError('')
    setLocationLat(suggestion.lat)
    setLocationLng(suggestion.lng)
    setAddressText(suggestion.addressText)
    if (suggestion.operatingArea) setOperatingArea(suggestion.operatingArea)
    setFieldErrors((prev) => ({ ...prev, address: undefined, operatingArea: undefined }))
  }

  const handleAddressValidity = useCallback((invalid: boolean) => {
    setFieldErrors((prev) => ({ ...prev, address: invalid ? 'Chưa chọn địa chỉ hợp lệ từ gợi ý.' : undefined }))
  }, [])

  function handleReset() {
    if (lastProfile) applyProfile(lastProfile)
    setFieldErrors({})
    setFormError('')
    setGeocodeError('')
  }

  async function handleSubmit() {
    const nextErrors: typeof fieldErrors = { address: fieldErrors.address }
    if (!fullName.trim()) nextErrors.fullName = 'Nhập họ tên.'
    if (!operatingArea.trim()) nextErrors.operatingArea = 'Chọn địa chỉ để tự điền khu vực hoạt động.'
    if (!nextErrors.address && !addressText.trim()) nextErrors.address = 'Chọn địa chỉ.'
    setFieldErrors(nextErrors)
    if (nextErrors.fullName || nextErrors.operatingArea || nextErrors.address) {
      toast.danger('Vui lòng điền đầy đủ thông tin bắt buộc.')
      return
    }
    setFormError('')
    setBusy(true)
    try {
      const updated = await updateMyProfile({
        fullName: fullName.trim(),
        avatarUrl: avatarUrl ?? undefined,
        addressText: addressText.trim(),
        operatingArea: operatingArea.trim(),
        locationLat: locationLat ?? undefined,
        locationLng: locationLng ?? undefined,
      })
      applyProfile(updated)
      setIsNewProfile(false)
      toast.success('Đã lưu thông tin cá nhân.')
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : 'Không lưu được. Kiểm tra mạng rồi thử lại.')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <View style={styles.center}><ActivityIndicator color={colors.brand} /></View>

  const phoneVerified = security ? security.phoneVerified : !!phone

  return (
    <View style={styles.gap}>
      {loadError ? <Alert tone="danger" title="Không tải được thông tin">{loadError}</Alert> : null}
      {isNewProfile ? <Alert tone="info" title="Bạn chưa có hồ sơ">Điền họ tên và địa chỉ rồi bấm Lưu để tạo hồ sơ lần đầu.</Alert> : null}
      {formError ? <Alert tone="danger" title="Không lưu được">{formError}</Alert> : null}

      <Card>
        <View style={styles.avatarRow}>
          <Pressable onPress={() => void handleAvatarSelect()} disabled={avatarUploading}>
            <Avatar name={fullName || 'Tài khoản'} src={avatarUrl} size={64} />
            <View style={styles.cameraBadge}><Feather name="camera" size={13} color={colors.textOnBrand} /></View>
          </Pressable>
          <View style={styles.flex1}>
            <Text style={styles.cardTitle}>Ảnh đại diện</Text>
            <Text style={styles.muted}>Ảnh rõ mặt, không đeo kính râm. {isTasker ? 'Người đăng việc' : 'Người nhận việc'} thấy ảnh này trước khi chốt.</Text>
            <Pressable onPress={() => void handleAvatarSelect()} disabled={avatarUploading}>
              <Text style={styles.link}>{avatarUploading ? 'Đang tải ảnh…' : 'Đổi ảnh'}</Text>
            </Pressable>
            {avatarError ? <Text style={styles.error}>{avatarError}</Text> : null}
          </View>
        </View>
      </Card>

      <Card>
        <View style={styles.gap}>
          <View>
            <Text style={styles.cardTitle}>Thông tin cá nhân</Text>
            <Text style={styles.muted}>Nơi duy nhất sửa họ tên, số điện thoại và địa chỉ. Hồ sơ chỉ hiển thị lại phần công khai.</Text>
          </View>

          <TextField label="Họ và tên *" value={fullName} onChangeText={setFullName} editable={!busy} error={fieldErrors.fullName} />

          {/* Trang thai xac minh SDT gan ngay tai dong SDT (truoc la the "Trang thai xac minh" rieng cuoi trang). */}
          <View style={styles.smallGap}>
            <Text style={styles.label}>Số điện thoại</Text>
            <View style={styles.inlineRow}>
              <View style={[styles.flex1, styles.phoneValue]}>
                <Text style={phone ? styles.value : styles.valueEmpty} numberOfLines={1}>{phone || 'Chưa có số điện thoại'}</Text>
                {phone ? <Badge tone={phoneVerified ? 'success' : 'warning'} icon={phoneVerified ? 'check-circle' : 'alert-circle'}>{phoneVerified ? 'Đã xác minh' : 'Chưa xác minh'}</Badge> : null}
              </View>
              <CompactAction icon={phone ? 'edit-2' : 'shield'} label={phone ? 'Đổi số' : 'Xác minh'} onPress={() => setShowPhoneDialog(true)} disabled={busy} />
            </View>
          </View>

          {/* Dia chi + 2 cach chon nhanh dat sat nhau; khu vuc tu dien nam ngay sau. */}
          <View style={[styles.smallGap, focusAddress ? styles.highlight : undefined]}>
            <AddressAutocomplete
              label="Địa chỉ đầy đủ (riêng tư) *"
              value={addressText}
              onSelectSuggestion={applySuggestion}
              onValidityChange={handleAddressValidity}
              disabled={busy}
              error={fieldErrors.address}
            />
            <View style={styles.inlineRow}>
              <CompactAction icon="map" label="Chọn bản đồ" onPress={() => setShowMapPicker(true)} disabled={busy} grow />
              <CompactAction icon="crosshair" label="Vị trí hiện tại" onPress={() => void handleUseCurrentLocation()} disabled={busy || geocoding} loading={geocoding} grow />
            </View>
            {geocodeError ? <Text style={styles.error}>{geocodeError}</Text> : null}
            <Text style={styles.hint}>{isTasker ? 'Dùng để tính khoảng cách tới việc. Địa chỉ không hiện công khai — chỉ hiện khu vực và bán kính ưu tiên.' : 'Mặc định khi đăng việc. Hồ sơ công khai chỉ hiện khu vực.'}</Text>
          </View>

          <View>
            <TextField label="Khu vực hoạt động *" placeholder="Tự động điền khi chọn địa chỉ" value={operatingArea} editable={false} error={fieldErrors.operatingArea} />
            <Text style={styles.hint}>Tự điền theo địa chỉ — phần duy nhất người khác thấy về nơi ở của bạn.</Text>
            {locationLat != null && locationLng != null ? (
              <View style={styles.pinnedRow}>
                <Feather name="check-circle" size={13} color={colors.brandStrong} />
                <Text style={styles.pinnedText}>Đã ghim vị trí trên bản đồ</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.smallGap}>
            <Button onPress={() => void handleSubmit()} loading={busy} disabled={!dirty}>Lưu thay đổi</Button>
            {!isNewProfile && dirty ? <Button variant="ghost" onPress={handleReset} disabled={busy}>Hoàn tác</Button> : null}
          </View>
        </View>
      </Card>

      <VietmapPicker
        visible={showMapPicker}
        initialLat={locationLat}
        initialLng={locationLng}
        onClose={() => setShowMapPicker(false)}
        onConfirm={(lat, lng) => {
          setShowMapPicker(false)
          void applyCoordinates(lat, lng, 'Vị trí này không có địa chỉ hợp lệ hoặc nằm ngoài khu vực hỗ trợ. Hãy chọn vị trí khác.')
        }}
      />

      {showPhoneDialog && (
        <PhoneChangeDialog
          currentPhone={phone || null}
          onClose={() => setShowPhoneDialog(false)}
          onChanged={(newPhone) => { setPhone(newPhone); setShowPhoneDialog(false) }}
        />
      )}
    </View>
  )
}

/**
 * Nut vien gon (cao 44, chu sm co dinh, icon trai) cho hanh dong phu trong form. Khong dung Button chung vi Button tu thu
 * nho chu theo do dai nhan (adjustsFontSizeToFit) -> 2 nut canh nhau bi lech co chu.
 */
function CompactAction({ icon, label, onPress, disabled, loading, grow }: {
  icon: keyof typeof Feather.glyphMap
  label: string
  onPress: () => void
  disabled?: boolean
  loading?: boolean
  grow?: boolean
}) {
  const off = disabled || loading
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: loading }}
      style={({ pressed }) => [styles.compact, grow && styles.flex1, off && styles.compactOff, pressed && !off && styles.compactPressed]}
    >
      {loading
        ? <ActivityIndicator size="small" color={colors.brand} />
        : (
            <>
              <Feather name={icon} size={15} color={off ? colors.textFaint : colors.brandStrong} />
              <Text style={[styles.compactText, off && styles.compactTextOff]} numberOfLines={1}>{label}</Text>
            </>
          )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  center: { paddingVertical: spacing.sp6, alignItems: 'center' },
  gap: { gap: spacing.sp4 },
  smallGap: { gap: spacing.sp2 },
  flex1: { flex: 1 },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp4 },
  cameraBadge: { position: 'absolute', right: -2, bottom: -2, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  muted: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, marginTop: spacing.sp1 },
  link: { fontFamily: typography.fontMedium, color: colors.textLink, marginTop: spacing.sp2 },
  error: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.danger },
  hint: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textFaint, marginTop: spacing.sp1 },
  label: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  value: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  valueEmpty: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textFaint },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  phoneValue: { gap: spacing.sp1, alignItems: 'flex-start' },
  compact: {
    minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingHorizontal: spacing.sp3 - 2, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderBrand, backgroundColor: colors.surfaceCard,
  },
  compactOff: { borderColor: colors.border, backgroundColor: colors.paper2 },
  compactPressed: { transform: [{ translateY: 1 }], opacity: 0.85 },
  compactText: { flexShrink: 1, fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brandStrong },
  compactTextOff: { color: colors.textMuted },
  pinnedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp1, marginTop: spacing.sp2 },
  pinnedText: { fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.brandStrong },
  highlight: { borderWidth: 2, borderColor: colors.warning, borderRadius: radius.md, padding: spacing.sp2 },
})
