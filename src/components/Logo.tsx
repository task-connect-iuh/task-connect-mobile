import { Image } from 'react-native'

// Rasterize tu @ds/assets/logo-lockup.svg - RN khong render SVG truc tiep neu khong them
// native lib (react-native-svg), nen xuat san PNG roi dung Image thuong. Ban "inverse" (chu
// trang) khong dung o day vi man Auth mobile nen giay am (--bg-app), khong co panel teal dam
// nhu ban web (xem AuthLayout.tsx ben task-connect-fe).
//
// LUU Y: viewBox goc cua SVG (520x150, ty le 3.467) co padding trong KHONG DEU quanh vien -
// dung thang ty le do lam khung anh khien phan hinh ve that bi lech trai trong khung (phat
// hien thuc te 2026-10-19). Da xuat lai bang sharp voi .trim() cat sat vien that, ty le dung
// cua PNG sau khi trim la 1922x327 ~ 5.878 - PHAI dung ty le nay, khong dung lai 520/150.
const LOGO_ASPECT_RATIO = 1922 / 327

// Can lai cho tung noi dung (vd ScreenContainer dat o goc tren-trai man hinh) - khong ep san
// alignSelf o day nua, de View cha quyet dinh qua alignItems.
export function Logo({ width = 96 }: { width?: number }) {
  return (
    <Image
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      source={require('../../assets/images/logo-lockup.png')}
      style={{ width, height: width / LOGO_ASPECT_RATIO }}
      resizeMode="contain"
      accessibilityLabel="TaskConnect"
    />
  )
}
