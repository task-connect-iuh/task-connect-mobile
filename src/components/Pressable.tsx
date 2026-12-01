import type { ComponentProps } from 'react'
import { Pressable as RNPressable, StyleSheet } from 'react-native'

// Pressable dung chung thay cho Pressable cua react-native: tu them trang thai pressed ro rang
// (23-mobile.md: "trang thai pressed phai ro rang cho moi phan tu cham duoc") cho cac cho truoc day
// chi truyen style tinh, khong co phan hoi nao khi cham. Khong dong vao:
//  - phan tu da tu xu ly pressed (style dang ham `({ pressed }) => ...`) hoac co android_ripple
//  - phan tu khong co onPress (chi nhan giu, vd bong bong chat - tranh nhay khi cuon)
//  - phan tu truyen noFeedback (nen mo cua modal, vung chan cham stopPropagation, anh xem toan man)

type Props = ComponentProps<typeof RNPressable> & {
  /** true = khong them hieu ung pressed (nen mo modal, vung chi de chan cham lan ra ngoai). */
  noFeedback?: boolean
}

/** Pressable co san phan hoi pressed (mo nhe) neu noi dung goi chua tu xu ly. */
export function Pressable({ noFeedback, style, ...rest }: Props) {
  const handlesPressed = typeof style === 'function' || rest.android_ripple != null
  if (noFeedback || handlesPressed || !rest.onPress) {
    return <RNPressable style={style} {...rest} />
  }
  return (
    <RNPressable
      {...rest}
      style={({ pressed }) => [style, pressed && !rest.disabled && styles.pressed]}
    />
  )
}

const styles = StyleSheet.create({
  // Cung kieu phan hoi voi SectionHeader.tsx (mo khi cham) - khong scale, khong doi kich thuoc.
  pressed: { opacity: 0.7 },
})
