import { Image, StyleSheet, Text, View } from 'react-native'
import { colors, typography } from '../theme/tokens'

interface AvatarProps {
  name?: string
  src?: string | null
  size?: number
}

/** Anh dai dien tron - hien anh that neu co src, khong thi hien chu cai dau cua ten, bam theo
 *  hop dong Avatar cua @ds (task-connect-fe). */
export function Avatar({ name, src, size = 64 }: AvatarProps) {
  const initial = name?.trim().charAt(0).toUpperCase() || '?'
  const style = { width: size, height: size, borderRadius: size }

  if (src) {
    return <Image source={{ uri: src }} style={[styles.image, style]} />
  }
  return (
    <View style={[styles.fallback, style]}>
      <Text style={[styles.initial, { fontSize: size * 0.4, lineHeight: size * 0.4 * 1.2 }]}>{initial}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  image: { backgroundColor: colors.bgSunken },
  fallback: {
    backgroundColor: colors.brandTint,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.borderBrand,
  },
  // includeFontPadding/textAlignVertical: Android cong them khoang dem tren-duoi theo metrics cua font nen chu cai bi tut xuong.
  initial: {
    fontFamily: typography.fontBlack, color: colors.brandStrong, textAlign: 'center',
    includeFontPadding: false, textAlignVertical: 'center',
  },
})
