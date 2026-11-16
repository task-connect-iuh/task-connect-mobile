import { View } from 'react-native'
import { colors } from '../theme/tokens'

// Toa do/ty le sao dung 1:1 tu @ds/assets/logo-mark.svg (viewBox 0 0 200 200):
// circle(55,100,r32), circle(145,100,r32), rect pill(80,90,40,20,rx10), circle(100,100,r11)
// + stroke trang 3px - cung mot <g> duoc dung lai trong logo-lockup.svg (nguon cua
// Logo.tsx/logo-lockup.png). Ve bang View thuan (khong anh/SVG) vi hinh chi gom hinh tron + 1
// pill, khong can them react-native-svg chi de hien 1 icon tinh.
const VIEWBOX = 200

// Hai bang mau co dinh cua logo, copy dung tu 2 file SVG goc - KHONG phai token moi tu dat,
// khac voi colors.money (dung cho UI tien bac) vi day la mau thuong hieu co dinh cua bieu
// tuong, khong doi theo theme:
// - "default" (@ds/assets/logo-mark.svg): dung tren nen sang (--bg-app), xem Logo.tsx.
// - "inverse" (@ds/assets/logo-mark-inverse.svg): dung tren nen toi (vd header brandDeep cua
//   PosterTabs/TaskerTabs) - vong tron thu 2 von la mau toi (ink800) se chim vao nen toi nen
//   DS da co san ban doi mau rieng cho truong hop nay, khong phai tu pha mau.
const PALETTE = {
  default: { circle1: colors.brand, circle2: colors.ink800, accent: '#FBBF24', accentStroke: colors.white },
  inverse: { circle1: colors.white, circle2: '#A7D9D0', accent: '#F5C34B', accentStroke: colors.white },
}

interface LogoMarkProps {
  size?: number
  /** "inverse" danh cho nen toi (header brandDeep) - doi mau theo @ds/assets/logo-mark-inverse.svg. */
  tone?: 'default' | 'inverse'
}

/** Bieu tuong TaskConnect don le (khong kem chu "TaskConnect"/slogan) - dung cho header cac
 *  man sau dang nhap, khac Logo.tsx (lockup day du, chi dung cho 5 man Auth). */
export function LogoMark({ size = 32, tone = 'default' }: LogoMarkProps) {
  const scale = size / VIEWBOX
  const circleR = 32 * scale
  const circleD = circleR * 2
  const palette = PALETTE[tone]

  return (
    <View style={{ width: size, height: size }}>
      <View style={{
        position: 'absolute',
        left: (55 - 32) * scale,
        top: (100 - 32) * scale,
        width: circleD,
        height: circleD,
        borderRadius: circleR,
        backgroundColor: palette.circle1,
      }}
      />
      <View style={{
        position: 'absolute',
        left: (145 - 32) * scale,
        top: (100 - 32) * scale,
        width: circleD,
        height: circleD,
        borderRadius: circleR,
        backgroundColor: palette.circle2,
      }}
      />
      <View style={{
        position: 'absolute',
        left: 80 * scale,
        top: 90 * scale,
        width: 40 * scale,
        height: 20 * scale,
        borderRadius: 10 * scale,
        backgroundColor: palette.accent,
      }}
      />
      <View style={{
        position: 'absolute',
        left: (100 - 11) * scale,
        top: (100 - 11) * scale,
        width: 22 * scale,
        height: 22 * scale,
        borderRadius: 11 * scale,
        backgroundColor: palette.accent,
        borderWidth: 3 * scale,
        borderColor: palette.accentStroke,
      }}
      />
    </View>
  )
}
