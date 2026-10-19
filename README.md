# task-connect-mobile

React Native (Expo) — ứng dụng mobile cho Task Poster và Tasker, dùng chung bộ REST API
với `task-connect-be` (xem `task-connect-claude/.claude/rules/23-mobile.md`).

## Trạng thái

Đã cài dependency thật (Expo SDK 58, React Navigation, Zustand) và dựng xong **Auth +
khung navigation** (2026-10-19) — xem `docs/PROGRESS-MOBILE.md` để biết chi tiết và việc
còn thiếu.

**Lưu ý trùng tên thư mục**: `src/app/` ở đây là khung navigation/bootstrap (giống
`task-connect-fe/src/app/`), KHÔNG phải quy ước `app/` của Expo Router (file-based
routing) — dự án này dùng React Navigation thủ công, không cài `expo-router`. `npx expo
export`/`expo start` có thể in dòng "Using src/app as the root directory for Expo Router"
do heuristic phát hiện thư mục tên `app`, nhưng không ảnh hưởng vì `package.json.main` vẫn
trỏ thẳng `expo/AppEntry.js` → `App.tsx` ở gốc, không qua expo-router.

**Phạm vi chức năng CHƯA CHỐT chính thức** — xem
`task-connect-claude/docs/OPEN-QUESTIONS.md` mục OQ-01. Cây thư mục dưới đây dựng theo
định hướng tạm của báo cáo v1.4 (đã xác nhận với người dùng ngày 2026-10-18 để có cơ sở
dựng thư mục, KHÔNG phải quyết định chốt OQ-01):

- `auth` — đăng nhập, đăng ký, quên/đặt lại mật khẩu, xác minh email/SĐT
- `profile` — hồ sơ cá nhân
- `kyc` — xác minh danh tính Tasker
- `tasks` — đăng và theo dõi công việc (Task Poster)
- `tasker` — tìm việc và ứng tuyển (Tasker)
- `booking` — theo dõi vòng đời booking
- `wallet` — ví và lịch sử giao dịch
- `chat` — nhắn tin thời gian thực
- `notifications` — thông báo (trong ứng dụng + đẩy)

Không có: toàn bộ phân hệ Admin (chắc chắn theo `23-mobile.md`).

## Cấu trúc

```
src/
  api/          REST client theo module, dùng chung endpoint với web
  app/          Navigation shell, bootstrap session, role/guest guard
  app/navigation/
  features/     Feature-first, mỗi feature có screens/ riêng
  components/   UI dùng chung, token từ src/theme/tokens.js
  theme/        tokens.js — sao chép đúng từ @ds/tokens/*.css, không tự đặt màu/spacing mới
  stores/       Zustand
  hooks/
  utils/
```

## Việc còn thiếu trước khi code màn hình thật

1. Chốt OQ-01 (phạm vi chính xác từng màn hình: có / chỉ xem / không có).
2. `npm install` + `npx expo install` để chốt version thật của RN/Expo/navigation/Zustand.
3. Sao token từ `@ds/tokens/*.css` vào `src/theme/tokens.js` (hiện chưa có file này).
4. Thiết kế cơ chế push notification (FCM/Expo push) — hiện backend chưa có hạ tầng gửi
   push, chỉ có WebSocket in-app (xem khảo sát trong hội thoại tạo project này).
