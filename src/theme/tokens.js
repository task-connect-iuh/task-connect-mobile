// Sao chep DUNG gia tri tu task-connect-claude/.claude/skills/taskconnect-design/tokens/*.css
// (colors.css, spacing.css, shape.css, typography.css, fonts.css) - theo 23-mobile.md, CAM tu
// dat mau hoac spacing moi o day. Token DS doi thi cap nhat lai file nay cho khop, khong de lech.
// CSS variable goc (vd --teal-500) doi ten thanh camelCase (teal500) cho hop quy uoc JS.

export const colors = {
  // Base ramps
  teal50: '#F0F7F5', teal100: '#D9ECE8', teal200: '#B4D9D2', teal300: '#7FBDB3',
  teal400: '#3F9C90', teal500: '#0F766E', teal600: '#0C6058', teal700: '#094A45',
  teal800: '#063733', teal900: '#042522',

  amber50: '#FDF6E7', amber100: '#FAE9C4', amber200: '#F3D28C', amber300: '#EDBB53',
  amber400: '#E0A008', amber500: '#C08706', amber600: '#9A6C05', amber700: '#6E4D04',

  ink900: '#14201C', ink800: '#1F2937', ink700: '#374151', ink500: '#636B78',
  ink400: '#697280', ink300: '#C7CBD1',
  paper0: '#FAF8F4', paper1: '#F4F1EA', paper2: '#EBE7DE', paper3: '#DFD9CD',
  white: '#FFFFFF',

  clay500: '#A8442F', clay100: '#F6E3DE',
  slate500: '#3E5C6B', slate100: '#E4EDF1',

  // Semantic aliases
  brand: '#0F766E', // --brand (--teal-500)
  brandStrong: '#094A45', // --brand-strong (--teal-700)
  brandDeep: '#042522', // --brand-deep (--teal-900)
  brandTint: '#F0F7F5', // --brand-tint (--teal-50)
  brandTintStrong: '#D9ECE8', // --brand-tint-strong (--teal-100)

  moneyFg: '#4A3303',
  onDeep: '#FFFFFF',
  onDeepMuted: '#B4D9D2',

  money: '#E0A008', // --money (--amber-400)
  moneyStrong: '#9A6C05', // --money-strong (--amber-600)
  moneyTint: '#FDF6E7',
  moneyTintStrong: '#FAE9C4',

  bgApp: '#FAF8F4', // --bg-app (--paper-0) - giay am, KHONG phai trang tinh
  bgSunken: '#F4F1EA',
  bgSection: '#F0F7F5',
  surfaceCard: '#FFFFFF',
  surfaceCardAlt: '#FAF8F4',
  surfaceInverse: '#063733',

  textTitle: '#14201C',
  textBody: '#1F2937',
  textMuted: '#636B78',
  textFaint: '#697280',
  textOnBrand: '#F2F8F6',
  textOnMoney: '#6E4D04',
  textLink: '#0C6058',
  textLinkHover: '#063733',

  border: '#DFD9CD',
  borderStrong: '#1F2937',
  borderBrand: '#0F766E',
  borderSubtle: '#EBE7DE',
  focusRing: '#3F9C90',

  danger: '#A8442F', // clay-500
  dangerTint: '#F6E3DE',
  info: '#3E5C6B', // slate-500
  infoTint: '#E4EDF1',
  success: '#0F766E',
  successTint: '#F0F7F5',
  // --warning: var(--amber-500), --warning-tint: var(--amber-50) - token rieng cho canh bao
  // khong lien quan tien, KHAC --money (amber-400). Guardrail "amber chi danh cho tien" ap
  // dung cho --money, khong ap dung cho --warning (token rieng, da co san trong colors.css).
  warning: '#C08706', // amber-500
  warningTint: '#FDF6E7', // amber-50
}

// --sp-* (spacing.css)
export const spacing = {
  sp1: 4, sp2: 8, sp3: 12, sp4: 16, sp5: 20,
  sp6: 24, sp8: 32, sp10: 40, sp12: 48, sp16: 64, sp20: 80,
  gutterMobile: 16,
  controlHSm: 36, controlH: 48, controlHLg: 56,
  tapMin: 48,
}

// --r-*, --bw (shape.css)
export const radius = {
  sm: 8, md: 12, lg: 16, xl: 20, pill: 999,
}
export const borderWidth = { base: 2, hair: 1 }

// --fs-*/--lh-*/--fw-* (typography.css, fonts.css)
export const typography = {
  fontCore: 'BeVietnamPro_400Regular',
  fontMedium: 'BeVietnamPro_500Medium',
  fontSemibold: 'BeVietnamPro_600SemiBold',
  fontBold: 'BeVietnamPro_700Bold',
  fontBlack: 'BeVietnamPro_800ExtraBold', // DS --fw-black la 800, goi thanh ExtraBold trong font package
  primary: 'BeVietnamPro_400Regular', // Alias cho fontCore

  // letterSpacing = --ls-* (em) doi sang px theo fontSize (RN khong co don vi em).
  display: { fontSize: 44, lineHeight: Math.round(44 * 1.16), letterSpacing: 44 * -0.02 },
  h1: { fontSize: 32, lineHeight: Math.round(32 * 1.22), letterSpacing: 32 * -0.015 },
  h2: { fontSize: 24, lineHeight: Math.round(24 * 1.3), letterSpacing: 24 * -0.01 },
  h3: { fontSize: 19, lineHeight: Math.round(19 * 1.38), letterSpacing: 19 * -0.005 },
  bodyLg: { fontSize: 17, lineHeight: Math.round(17 * 1.6) },
  body: { fontSize: 15, lineHeight: Math.round(15 * 1.6) },
  base: { fontSize: 15, lineHeight: Math.round(15 * 1.6) }, // Alias cho body
  sm: { fontSize: 13, lineHeight: Math.round(13 * 1.5) },
  xs: { fontSize: 12, lineHeight: Math.round(12 * 1.45) },
  label: { fontSize: 12, letterSpacing: 12 * 0.06 }, // --fs-label / --ls-label
  // --fs-amount-lg/amount/amount-sm: so tien luon tabular-nums (xem fontVariant o noi dung).
  amountLg: { fontSize: 30, lineHeight: Math.round(30 * 1.3) },
  amount: { fontSize: 20, lineHeight: Math.round(20 * 1.4) },
  amountSm: { fontSize: 15, lineHeight: Math.round(15 * 1.5) },
}

// --- Motion: sao chep DUNG tu @ds/tokens/motion.css (--dur-fast/--dur/--dur-slow, --ease/--ease-out).
// Chi dung cho thay doi trang thai + hieu ung xuat hien lan dau cua section (20-design-system.md).
// bezier la 4 diem cua cubic-bezier() de truyen vao Easing.bezier cua react-native.
export const motion = {
  durFast: 120, // --dur-fast (ms)
  dur: 200, // --dur (ms)
  durSlow: 420, // --dur-slow (ms)
  ease: [0.2, 0.7, 0.3, 1], // --ease
  easeOut: [0.16, 1, 0.3, 1], // --ease-out
  revealOffset: 12, // translateY ban dau cua hieu ung xuat hien = --sp-3, tran 12px theo DS
}
