import { apiFetch } from './client'

// Danh gia hai chieu sau khi booking COMPLETED. Port tu task-connect-fe/src/api/reviews.ts (khop
// vn.taskconnect.review.api): danh gia HIDDEN cho toi khi CA HAI ben cung gui, luc do chuyen PUBLISHED;
// hoac het cua so danh gia (14 ngay ke tu luc hoan tat) thi cac danh gia da gui duoc cong khai.
export type ReviewVisibilityStatus = 'HIDDEN' | 'PUBLISHED'

/** Khop ReviewView.java. */
export interface ReviewResponse {
  id: string
  applicationId: string
  reviewerId: string
  revieweeId: string
  score: number
  comment: string | null
  // Tag nhanh da chon luc gui - rong neu khong chon tag nao hoac danh gia gui truoc V65.
  tags: string[]
  visibilityStatus: ReviewVisibilityStatus
  createdAt: string
}

/** Khop ReviewPairView.java - mine luon thay duoc, theirs chi khac null khi da PUBLISHED. */
export interface ReviewPairResponse {
  mine: ReviewResponse | null
  theirs: ReviewResponse | null
  // Han chot gui danh gia (ISO) = luc hoan tat + 14 ngay (review_window_days), null neu booking chua COMPLETED.
  windowEndsAt: string | null
  // true khi da qua han - khong gui duoc nua (RVW-409-REVIEW_WINDOW_EXPIRED).
  windowClosed: boolean
}

/** Gui 1 danh gia cho application nay - chi goi duoc khi booking da COMPLETED, moi nguoi gui toi da 1 lan. */
export function submitReview(applicationId: string, score: number, comment: string | undefined, tags: string[]) {
  return apiFetch<ReviewResponse>(`/tasks/applications/${applicationId}/reviews`, {
    method: 'POST',
    body: { score, comment, tags },
  })
}

/** Cap danh gia cua application nay tu goc nhin tai khoan dang goi. */
export function getReviews(applicationId: string) {
  return apiFetch<ReviewPairResponse>(`/tasks/applications/${applicationId}/reviews`)
}

// Diem uy tin cua chinh minh, tach theo vai (OQ-06, V108) - port tu task-connect-fe/src/api/reviews.ts.
export interface ReputationView {
  accountId: string
  role: 'TASKER' | 'POSTER'
  averageScore: number | null
  reviewCount: number
}

export interface MyReputationResponse {
  asTasker: ReputationView
  asPoster: ReputationView
}

/** GET /reviews/reputation/me - chi co diem cua chinh minh. */
export function getMyReputation() {
  return apiFetch<MyReputationResponse>('/reviews/reputation/me')
}

/** Khop TaskerPerformance.java - chi so hieu suat khi lam Tasker; hai phan tram null = chua co du lieu. */
export interface TaskerPerformance {
  completedCount: number
  completionRatePercent: number | null
  onTimeRatePercent: number | null
}

/** GET /reviews/reputation/me/performance - so viec hoan tat, % hoan tat, % dung gio cua chinh minh (vai Tasker). */
export function getMyPerformance() {
  return apiFetch<TaskerPerformance>('/reviews/reputation/me/performance')
}

/**
 * Khop PosterPerformance.java (khop web api/reviews.ts). Mobile chi dung 3 truong cho the "UY TIN CHI TRA" (2026-12-01):
 * - completedCount: so viec da hoan tat khi lam Poster (Poster da xac nhan hoan tat)
 * - onTimePayoutRatePercent: "Thanh toan dung han" (%) - ty le booking COMPLETED ma CHINH Poster tu bam xac nhan truoc
 *   khi he thong tu dong chuyen; null khi chua co booking COMPLETED nao
 * - avgPayoutHours: "Thoi han thanh toan trung binh" (gio); null khi chua du du lieu
 * bookedCount / openComplaintsCount BE van tra nhung khong hien (bo khoi the 2026-12-01).
 */
export interface PosterPerformance {
  completedCount: number
  bookedCount: number
  onTimePayoutRatePercent: number | null
  avgPayoutHours: number | null
  openComplaintsCount: number
}

/** GET /reviews/reputation/me/poster-performance - so viec hoan tat khi lam Poster cua chinh minh. */
export function getMyPosterPerformance() {
  return apiFetch<PosterPerformance>('/reviews/reputation/me/poster-performance')
}

/** GET /reviews/reputation/{accountId} - diem uy tin cua mot tai khoan bat ky (man xem ho so cong khai cua nguoi khac). */
export function getReputationOf(accountId: string) {
  return apiFetch<MyReputationResponse>(`/reviews/reputation/${accountId}`)
}

/** GET /reviews/reputation/{accountId}/poster-performance - so viec hoan tat khi lam Poster cua mot tai khoan bat ky. */
export function getPosterPerformanceOf(accountId: string) {
  return apiFetch<PosterPerformance>(`/reviews/reputation/${accountId}/poster-performance`)
}

/** GET /reviews/reputation/{accountId}/performance - so viec hoan tat, % hoan tat, % dung gio cua mot tai khoan bat ky (vai Tasker). */
export function getTaskerPerformanceOf(accountId: string) {
  return apiFetch<TaskerPerformance>(`/reviews/reputation/${accountId}/performance`)
}
