// Tham so route cho tung stack/tab - mo rong dan khi them man hinh thuoc feature khac
// (tasks, tasker, chat...), hien chi co Auth + khung vai tro rong.

export type AuthStackParamList = {
  Login: undefined
  Register: undefined
  ForgotPassword: undefined
  ResetPassword: { email: string }
  VerifyEmail: { email: string }
}

export type PosterTabParamList = {
  PosterHome: undefined
}

export type TaskerTabParamList = {
  TaskerHome: undefined
}
