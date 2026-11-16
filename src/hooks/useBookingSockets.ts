import { useEffect, useRef } from 'react'
import { useWebSocket } from './useWebSocket'
import type { BookingStatus } from '../api/tasks'
import type { ChatMessageResponse } from '../api/chat'
import type { ExtraCostMoneySummaryResponse } from '../api/poster'

// Cac kenh realtime theo tung application sau khi da giao viec (/topic/booking/{applicationId}/...). Port tu
// task-connect-fe/src/features/booking/use*Socket.ts, nhung dung chung 1 ket noi STOMP cua app (useWebSocket)
// thay vi moi hook mo 1 ket noi rieng nhu web. applicationId = null nghia la chua can nghe gi.

/** Dang ky 1 kenh con cua application, huy khi applicationId doi hoac component het. Loi parse JSON thi bo qua frame do. */
function useBookingTopic<T>(applicationId: string | null, suffix: string, onMessage: (payload: T) => void) {
  const { subscribe } = useWebSocket()
  const onMessageRef = useRef(onMessage)
  onMessageRef.current = onMessage

  useEffect(() => {
    if (!applicationId) return undefined
    return subscribe(`/topic/booking/${applicationId}/${suffix}`, (frame) => {
      try {
        onMessageRef.current(JSON.parse(frame.body) as T)
      } catch {
        // Frame khong phai JSON hop le - bo qua, khong lam sap man hinh.
      }
    })
  }, [applicationId, suffix, subscribe])
}

/** Khop payload BookingStatusPublisher - chi dung truong status, cac truong khac (neu co) bo qua. */
export interface BookingStatusPing {
  status: BookingStatus
}

/** Trang thai booking doi (Tasker bam Bat dau di chuyen / Den noi / Bao xong, Poster xac nhan) - de ben con lai thay ngay. */
export function useBookingStatusSocket({ applicationId, onStatusChange }: {
  applicationId: string | null
  onStatusChange: (ping: BookingStatusPing) => void
}) {
  useBookingTopic<BookingStatusPing>(applicationId, 'status', onStatusChange)
}

/** Khop payload BookingLocationPublisher.BookingLocationPing. */
export interface BookingLocationPing {
  lat: number
  lng: number
  updatedAt: string
}

/** Vi tri live cua Tasker (phia Poster) - chi can nghe khi booking dang MOVING. */
export function useBookingLocationSocket({ applicationId, onLocation }: {
  applicationId: string | null
  onLocation: (ping: BookingLocationPing) => void
}) {
  useBookingTopic<BookingLocationPing>(applicationId, 'location', onLocation)
}

/** Tin hieu "danh gia vua doi" (khong kem du lieu) - luon goi lai GET /reviews de lay du lieu that. */
export function useReviewsSocket({ applicationId, onReviewsChanged }: {
  applicationId: string | null
  onReviewsChanged: () => void
}) {
  useBookingTopic<unknown>(applicationId, 'reviews', () => onReviewsChanged())
}

/** De xuat doi gio moi / doi trang thai (PROPOSED, ACCEPTED, REJECTED, WITHDRAWN) - nhan nguyen message tu server. */
export function useRescheduleProposalSocket({ applicationId, onProposalChange }: {
  applicationId: string | null
  onProposalChange: (message: ChatMessageResponse) => void
}) {
  useBookingTopic<ChatMessageResponse>(applicationId, 'reschedule-proposal', onProposalChange)
}

/** Tong hop chi phi phat sinh doi (dang batch moi, duyet, tu choi, thu hoi, nap them) - nhan nguyen summary tu server. */
export function useExtraCostSocket({ applicationId, onSummaryChange }: {
  applicationId: string | null
  onSummaryChange: (summary: ExtraCostMoneySummaryResponse) => void
}) {
  useBookingTopic<ExtraCostMoneySummaryResponse>(applicationId, 'extra-costs', onSummaryChange)
}
