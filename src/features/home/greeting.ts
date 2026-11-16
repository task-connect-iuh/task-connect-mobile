// Loi chao theo gio trong ngay cho dau trang Tong quan.

/** Chon cau chao theo gio dia phuong cua may (sang < 11h, trua < 14h, chieu < 18h, con lai toi). */
export function greetingByHour(date: Date = new Date()): string {
  const h = date.getHours()
  if (h < 11) return 'Chào buổi sáng'
  if (h < 14) return 'Chào buổi trưa'
  if (h < 18) return 'Chào buổi chiều'
  return 'Chào buổi tối'
}
