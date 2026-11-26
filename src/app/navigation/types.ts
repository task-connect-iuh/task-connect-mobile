// Tham so route cho tung stack/tab - mo rong dan khi them man hinh thuoc feature khac
// (tasks, tasker, chat...), hien chi co Auth + khung vai tro rong.

export type AuthStackParamList = {
  Login: undefined
  Register: undefined
  ForgotPassword: undefined
  ResetPassword: { email: string }
  // entryNotice: thong bao hien san khi vua duoc dieu huong toi day (vd tu LoginScreen khi
  // tai khoan chua xac thuc email) - khac info/error phat sinh tu thao tac ngay tren man nay.
  VerifyEmail: { email: string, entryNotice?: string }
  // Man gioi thieu vuot ngang - chi hien lan dau mo app tren thiet bi (xem hasSeenOnboarding, 2026-11-12).
  Onboarding: undefined
  // Che do khach (2026-11-12): xem viec dang mo khong can dang nhap, cung API /public/tasks voi web.
  GuestJobs: undefined
  GuestJobDetail: { taskId: string }
}

// Man Cai dat (2026-11-09) dung chung 2 stack - tab mo san, focusField='address' highlight o Dia chi.
export interface SettingsParams {
  tab?: 'personal' | 'security'
  focusField?: 'address'
}

export interface ChatDetailParams {
  applicationId: string
  counterpartName?: string
  counterpartAvatarUrl?: string | null
  openProposalDialog?: boolean
  scrollToMessageId?: string
}

export type PosterTabParamList = {
  PosterHome: undefined
  PosterMyTasks: undefined
  // Tab giua chi la nut hanh dong: bam mo man PosterPostTask trong stack, khong co noi dung tab rieng.
  PosterPost: undefined
  Inbox: undefined
  Profile: undefined
}

export type PosterStackParamList = {
  PosterTabs: undefined
  // focusApplicationId: mo tu thong bao ung vien moi/rut don/xac nhan lai gio - cuon toi va lam
  // noi dung the ung vien do (tuong duong ?applicationId= cua TaskCandidatesPage tren web).
  PosterTaskDetail: { taskId: string, focusApplicationId?: string }
  // Man thanh toan escrow UC11 FULL_ESCROW - mo tu "Giu 100% qua he thong" hoac nut "Tiep tuc thanh toan"
  // tren the ung vien dang PENDING_ESCROW.
  PosterEscrowPayment: { taskId: string, applicationId: string }
  // Tasker goi y AI + Poster chu dong moi (UC09) - mo tu nut o khoi "Ung vien" khi task dang OPEN va chua co ai duoc chon.
  PosterSuggestedTaskers: { taskId: string }
  ChatDetail: ChatDetailParams
  // Dang viec moi (UC06) - mo tu tab giua cua thanh tab Poster. categoryId: chon san nhom dich vu (tu luoi dich vu o Tong quan).
  // title: tieu de dien san tu o "Ban can sua gi hom nay?" o Tong quan.
  PosterPostTask: { categoryId?: string, title?: string } | undefined
  // Chuong thong bao goc tren-phai mo man nay (khong con la tab).
  Notifications: undefined
  Settings: SettingsParams | undefined
}

export type TaskerTabParamList = {
  TaskerHome: undefined
  // q: tu khoa go tu o "Tim viec quanh ban" o Tong quan (chuoi rong = xoa tu khoa cu).
  TaskerFeed: { q?: string } | undefined
  TaskerMyJobs: undefined
  Inbox: undefined
  Profile: undefined
}

export type TaskerStackParamList = {
  TaskerTabs: undefined
  TaskerMyJobDetail: { applicationId: string }
  // Chi tiet viec trong feed Tim viec (UC10) - ung tuyen / nhan tin hoi them.
  TaskerJobDetail: { taskId: string }
  Notifications: undefined
  ChatDetail: ChatDetailParams
  // Xac thuc danh tinh (UC05) - mo tu khoi "Xac minh danh tinh" o tab Ho so, moi trang thai deu vao duoc.
  TaskerKyc: undefined
  // Ky nang & chung chi (UC04). Thong bao thanh cong cua TaskerSkillForm di qua toast toan cuc (stores/toastStore).
  TaskerSkills: undefined
  TaskerSkillForm: { categoryId: string }
  TaskerSkillDetail: { categoryId: string }
  // Thu nhap cua toi + lien ket tai khoan nhan tien (doi ung ThuNhapPage.tsx web, 2026-11-02).
  TaskerEarnings: undefined
  TaskerBankLink: undefined
  Settings: SettingsParams | undefined
}
