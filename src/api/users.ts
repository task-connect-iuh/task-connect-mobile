import { apiFetch } from './client'

// Khop dung enum that cua backend, xem vn.taskconnect.user.api.{KycStatus,SkillVerificationStatus,CertificationStatus}.
// Port tu task-connect-fe/src/api/users.ts - phan Ho so, KYC (nop/xem/huy), Ky nang + chung chi
// (nop/xem/huy) va Lich ranh, dung cho man Ho so, KycScreen va TaskerSkillsScreen cua mobile.
export type KycStatus = 'NOT_SUBMITTED' | 'VERIFYING' | 'VERIFIED' | 'REJECTED' | 'CANCELLED'
export type SkillVerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED' | 'CANCELLED'
export type CertificationStatus = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED'
export type KycImageSide = 'FRONT' | 'BACK'
export type Gender = 'MALE' | 'FEMALE' | 'OTHER'
// Khop vn.taskconnect.user.api.LocationType - Task Poster tu khai bao trong "Gioi thieu ngan".
export type LocationType = 'NHA_RIENG' | 'CAN_HO_CHUNG_CU' | 'CUA_HANG' | 'VAN_PHONG'
// Khop vn.taskconnect.user.api.AvailabilityMode - che do lich lam viec Tasker tu khai bao.
export type AvailabilityMode = 'FLEXIBLE' | 'CUSTOM'

export interface ProfileResponse {
  accountId: string
  fullName: string | null
  avatarUrl: string | null
  addressText: string | null
  bio: string | null
  operatingArea: string | null
  locationLat: number | null
  locationLng: number | null
  preferredRadiusKm: number | null
  locationType: LocationType | null
  arrivalNotes: string | null
  jobCategoryIds: string[]
  kycStatus: KycStatus
  email: string | null
  phone: string | null
  availabilityMode: AvailabilityMode | null
  // Trang thai nhan viec cua Tasker (2026-11-15, V115): "Dang nhan viec moi" (tat thi khong xuat hien trong goi y cho Poster
  // va khong nhan thong bao viec gap) va "Nhan viec gap" (chi bat duoc khi dang nhan viec moi).
  acceptingNewJobs: boolean
  acceptsUrgentJobs: boolean
}

export interface UpdateProfilePayload {
  fullName?: string
  avatarUrl?: string
  addressText?: string
  bio?: string
  operatingArea?: string
  locationLat?: number
  locationLng?: number
  preferredRadiusKm?: number
  locationType?: LocationType
  arrivalNotes?: string
  // undefined = khong gui field nay (giu nguyen), [] = xoa het lua chon cu.
  jobCategoryIds?: string[]
  availabilityMode?: AvailabilityMode
}

export interface AvatarUploadUrlResponse {
  uploadUrl: string
  publicUrl: string
  expiresAt: string
}

/** Ho so cua chinh minh - nem USR-404-PROFILE_NOT_FOUND neu chua tung PATCH lan nao (lazy-create). */
export function getMyProfile() {
  return apiFetch<ProfileResponse>('/users/me')
}

/** PATCH mot phan - field nao khong gui giu nguyen gia tri cu. Lan goi dau tien tao moi ho so. */
/**
 * Ho so cong khai cua 1 tai khoan khac (khop PublicProfileResponse.java) - chi khai bao cac truong mobile dang
 * dung. phone/email lo ra theo yeu cau nghiep vu (ben kia can lien he truc tiep), null neu tai khoan chua co.
 */
export interface PublicProfileResponse {
  accountId: string
  fullName: string | null
  avatarUrl: string | null
  operatingArea: string | null
  email: string | null
  phone: string | null
  // Them 2026-11-09 cho tab "Nguoi khac thay gi" o ProfileScreen - khop PublicProfileResponse.java (web da co san).
  bio?: string | null
  verifiedSkills?: { categoryId: string, categoryName: string, verifiedAt: string, yearsExperience?: number, priceMin?: number | null, priceMax?: number | null }[]
  availability?: AvailabilitySlotResponse[]
  // Them 2026-11-10 - ban kinh lam viec uu tien (km) Tasker tu khai, hien tren the Tasker o tab "Nguoi khac thay gi".
  preferredRadiusKm?: number | null
  // KYC da VERIFIED (chi dung/sai) va che do gio lam (FLEXIBLE = gio linh hoat) - hien tag tren the Tasker.
  identityVerified?: boolean
  availabilityMode?: 'FLEXIBLE' | 'CUSTOM' | null
  // Phan 'Gioi thieu ngan' cua Poster: loai dia diem + ten cac nhom dich vu thuong thue (khop web).
  locationType?: LocationType | null
  jobCategoryNames?: string[]
}

/** GET /users/{accountId} - dung cho the "Tasker nhan viec" / "Nguoi dang viec" sau khi giao viec (giong web). */
export function getPublicProfile(accountId: string) {
  return apiFetch<PublicProfileResponse>(`/users/${accountId}`)
}

export function updateMyProfile(payload: UpdateProfilePayload) {
  return apiFetch<ProfileResponse>('/users/me', { method: 'PATCH', body: payload })
}

/**
 * Tasker doi trang thai nhan viec (PUT /users/me/work-status, 2026-11-15). Luon gui du ca hai; BE tu choi (400) neu
 * acceptsUrgentJobs = true khi acceptingNewJobs = false nen tat nhan viec thi gui kem acceptsUrgentJobs = false.
 */
export function updateMyWorkStatus(payload: { acceptingNewJobs: boolean, acceptsUrgentJobs: boolean }) {
  return apiFetch<ProfileResponse>('/users/me/work-status', { method: 'PUT', body: payload })
}

/** Xin presigned PUT URL de tu tai anh dai dien len S3 (public-read), dung publicUrl tra ve sau khi PATCH /users/me. */
export function createAvatarUploadUrl(contentType: string) {
  return apiFetch<AvatarUploadUrlResponse>('/users/me/avatar-upload-url', { method: 'POST', body: { contentType } })
}

export interface KycStatusResponse {
  id: string
  status: KycStatus
  submittedAt: string
  reviewedAt: string | null
  rejectionReason: string | null
}

/** Trang thai lan nop KYC gan nhat - nem USR-404-KYC_NOT_FOUND neu chua tung nop (hieu la "chua xac thuc"). */
export function getMyLatestKyc() {
  return apiFetch<KycStatusResponse>('/users/me/kyc-verifications/latest')
}

export interface KycUploadUrlResponse {
  uploadUrl: string
  objectKey: string
  expiresAt: string
}

export interface SubmitKycPayload {
  fullNameOnId: string
  // "yyyy-mm-dd" - backend nhan LocalDate.
  dateOfBirth: string
  gender: Gender
  idNumber: string
  idCardFrontKey: string
  idCardBackKey: string
}

// Khac KycStatusResponse - co ho ten/ngay sinh/gioi tinh/so CCCD da giai ma va presigned URL
// xem anh, khop KycReviewDetailResponse.java. dateOfBirth/gender co the null cho ban ghi nop truoc V16.
export interface KycDetailResponse {
  id: string
  accountId: string
  fullNameOnId: string
  dateOfBirth: string | null
  gender: Gender | null
  idNumber: string
  idCardFrontViewUrl: string
  idCardBackViewUrl: string
  status: KycStatus
  submittedAt: string
  reviewedAt: string | null
  rejectionReason: string | null
}

/** Xin presigned PUT URL rieng tu de tu tai anh CCCD (mat truoc/sau) len S3, khong co publicUrl. */
export function createKycUploadUrl(side: KycImageSide, contentType: string) {
  return apiFetch<KycUploadUrlResponse>('/users/me/kyc-verifications/upload-url', {
    method: 'POST',
    body: { side, contentType },
  })
}

/** Nop ho so KYC moi - loi USR-409-KYC_ALREADY_VERIFYING/USR-409-KYC_ALREADY_VERIFIED neu dang co lan nop hop le. */
export function submitKyc(payload: SubmitKycPayload) {
  return apiFetch<KycStatusResponse>('/users/me/kyc-verifications', { method: 'POST', body: payload })
}

/** Tu huy lan nop KYC cua chinh minh khi con dang VERIFYING - loi USR-409-KYC_NOT_PENDING_REVIEW neu da duoc xu ly. */
export function cancelMyKyc(kycVerificationId: string) {
  return apiFetch<KycStatusResponse>(`/users/me/kyc-verifications/${kycVerificationId}/cancel`, { method: 'PATCH' })
}

/** Chi tiet day du lan nop KYC gan nhat cua chinh minh (ho ten, ngay sinh, so CCCD, URL xem anh). */
export function getMyLatestKycDetail() {
  return apiFetch<KycDetailResponse>('/users/me/kyc-verifications/latest/detail')
}

// ---------------------------------------------------------------------------
// Danh muc dich vu - Master Data dung chung cho Ky nang Tasker va "Ban thuong thue viec gi" Poster.
// ---------------------------------------------------------------------------

export interface ServiceCategoryResponse {
  id: string
  code: string
  name: string
  description: string | null
  minExperienceYears: number
}

export function listServiceCategories() {
  return apiFetch<ServiceCategoryResponse[]>('/users/service-categories')
}

export interface CategoryCertificateRequirementResponse {
  certificateTypeId: string
  certificateTypeCode: string
  certificateTypeName: string
  mandatory: boolean
  minExperienceYears: number
}

/** Chung chi duoc chap nhan cho 1 category - quan he OR giua cac dong, chi can 1 duoc duyet la du. */
export function listCertificateRequirements(categoryId: string) {
  return apiFetch<CategoryCertificateRequirementResponse[]>(`/users/service-categories/${categoryId}/certificate-requirements`)
}

// ---------------------------------------------------------------------------
// Ho so ky nang Tasker gop nop chung chi (chi Tasker, hasRole('TASKER') o backend).
// ---------------------------------------------------------------------------

export interface CertificateUploadUrlResponse {
  uploadUrl: string
  objectKey: string
  expiresAt: string
}

export interface SubmitSkillPayload {
  categoryId: string
  yearsExperience: number
  priceMin?: number
  priceMax?: number
  certificateTypeId: string
  certificateNumber?: string
  issuingAuthority?: string
  issuedDate?: string
  expiryDate?: string
  fileKey: string
}

export interface TaskerSkillResponse {
  categoryId: string
  yearsExperience: number
  priceMin: number | null
  priceMax: number | null
  verificationStatus: SkillVerificationStatus
  verifiedAt: string | null
  // Dung de goi cancelMyCertification khi verificationStatus === 'PENDING'.
  latestCertificationId: string | null
  latestCertificationStatus: CertificationStatus | null
  latestCertificationRejectionReason: string | null
  // Rut gon tu lan nop chung chi gan nhat - dung ve the tom tat, null neu chua tung nop.
  latestCertificateNumber: string | null
  latestIssuingAuthority: string | null
  latestIssuedDate: string | null
}

/** Xin presigned PUT URL rieng tu de tu tai file chung chi (anh hoac PDF) len S3. */
export function createCertificateUploadUrl(categoryId: string, contentType: string) {
  return apiFetch<CertificateUploadUrlResponse>(`/users/me/tasker-skills/${categoryId}/certificate-upload-url`, {
    method: 'POST',
    body: { contentType },
  })
}

/** Dang ky (hoac nop lai sau REJECTED/CANCELLED) ky nang cho 1 category kem chung chi - chan neu chua tung nop KYC. */
export function submitSkill(payload: SubmitSkillPayload) {
  return apiFetch<TaskerSkillResponse>('/users/me/tasker-skills', { method: 'POST', body: payload })
}

/** Danh sach moi category chinh chu da khai bao, kem trang thai chung chi gan nhat. */
export function getMySkills() {
  return apiFetch<TaskerSkillResponse[]>('/users/me/tasker-skills')
}

// Khop CertificationReviewResponse.java o backend - chinh chu Tasker tu xem lai lich su nop.
export interface CertificationDetailResponse {
  id: string
  certificateTypeId: string
  certificateNumber: string | null
  issuingAuthority: string | null
  issuedDate: string | null
  expiryDate: string | null
  fileViewUrl: string
  experienceProofUrl: string | null
  claimedExperienceYears: number | null
  status: CertificationStatus
  rejectionReason: string | null
  submittedAt: string
  reviewedAt: string | null
}

/** Toan bo lich su nop chung chi cua chinh minh cho 1 category, moi nhat truoc. */
export function getMyCertifications(categoryId: string) {
  return apiFetch<CertificationDetailResponse[]>(`/users/me/tasker-skills/${categoryId}/certifications`)
}

/** Tu huy 1 lan nop chung chi khi con PENDING_REVIEW - loi USR-409-CERTIFICATION_NOT_PENDING_REVIEW neu da duoc xu ly. */
export function cancelMyCertification(certificationId: string) {
  return apiFetch<TaskerSkillResponse>(`/users/me/tasker-certifications/${certificationId}/cancel`, { method: 'PATCH' })
}

// ---------------------------------------------------------------------------
// Lich ranh Tasker - doc lap voi KYC/ky nang, khong qua duyet.
// ---------------------------------------------------------------------------

export interface AvailabilitySlotResponse {
  id: string
  dayOfWeek: number
  startTime: string
  endTime: string
}

export interface AvailabilitySlotPayload {
  dayOfWeek: number
  startTime: string
  endTime: string
}

export function addAvailabilitySlot(payload: AvailabilitySlotPayload) {
  return apiFetch<AvailabilitySlotResponse>('/users/me/tasker-availability', { method: 'POST', body: payload })
}

export function getMyAvailabilitySlots() {
  return apiFetch<AvailabilitySlotResponse[]>('/users/me/tasker-availability')
}

export function updateAvailabilitySlot(slotId: string, payload: Partial<AvailabilitySlotPayload>) {
  return apiFetch<AvailabilitySlotResponse>(`/users/me/tasker-availability/${slotId}`, { method: 'PATCH', body: payload })
}

export function deleteAvailabilitySlot(slotId: string) {
  return apiFetch<void>(`/users/me/tasker-availability/${slotId}`, { method: 'DELETE' })
}

// ---------------------------------------------------------------------------
// So dia chi Poster tu luu de chon nhanh khi dang viec - port tu task-connect-fe/src/api/users.ts.
// ---------------------------------------------------------------------------

export interface SavedAddressResponse {
  id: string
  label: string
  addressText: string
  lat: number
  lng: number
  locationType: LocationType | null
  arrivalNotes: string | null
}

export interface SavedAddressPayload {
  label: string
  addressText: string
  lat: number
  lng: number
  locationType?: LocationType
  arrivalNotes?: string
}

/** Danh sach dia chi da luu cua chinh Poster (toi da 5). */
export function getMySavedAddresses() {
  return apiFetch<SavedAddressResponse[]>('/users/me/saved-addresses')
}

/** Luu mot dia chi moi - chi tai khoan mang role TASK_POSTER goi duoc. */
export function addSavedAddress(payload: SavedAddressPayload) {
  return apiFetch<SavedAddressResponse>('/users/me/saved-addresses', { method: 'POST', body: payload })
}

/** Xoa mot dia chi da luu. */
export function deleteSavedAddress(addressId: string) {
  return apiFetch<void>(`/users/me/saved-addresses/${addressId}`, { method: 'DELETE' })
}

/** Khop ProfileViewStatsResponse.java - so luot xem ho so cong khai trong N ngay qua (moi lan tai khoan khac mo ho so = 1). */
export interface ProfileViewStats {
  days: number
  viewCount: number
}

/** GET /users/me/profile-views - luot xem ho so cong khai cua chinh minh (mac dinh 30 ngay qua). */
export function getMyProfileViews() {
  return apiFetch<ProfileViewStats>('/users/me/profile-views')
}
