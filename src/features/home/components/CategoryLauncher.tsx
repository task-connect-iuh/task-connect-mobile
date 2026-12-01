import { StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import type { ServiceCategoryResponse } from '../../../api/users'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { CATEGORY_ICON_BY_NAME } from '../../poster/taskStatus'

type IconName = keyof typeof Feather.glyphMap

// Nhan 2 dong: 2 chu dau o dong tren, phan con lai xuong dong (yeu cau nguoi dung 2026-10-28) de vua 5 o tren 1 hang (~65dp/o) - CHI la nhan hien thi, gia tri gui di van la categoryId that.
const SHORT_NAME: Record<string, string> = {
  'Điện dân dụng': 'Điện dân\ndụng',
  'Điện lạnh': 'Điện lạnh',
  'Điện công nghiệp quy mô nhỏ': 'Điện công\nnghiệp',
  'Cấp thoát nước': 'Cấp thoát\nnước',
  'Lắp đặt và bảo trì thiết bị nước': 'Thiết bị\nnước',
}

interface CategoryLauncherProps {
  categories: ServiceCategoryResponse[]
  onPick: (categoryId: string) => void
}

/** Luoi "dich vu" kieu man chinh Grab: 5 nhom dich vu dien-nuoc that (tu listServiceCategories) nam tren 1 hang, nhan 2 dong tu thu nho chu neu khong vua, bam 1 nhom = mo man Dang viec da chon san nhom do. */
export function CategoryLauncher({ categories, onPick }: CategoryLauncherProps) {
  return (
    <View style={styles.grid}>
      {categories.map((c) => (
        <Pressable key={c.id} onPress={() => onPick(c.id)} accessibilityRole="button" accessibilityLabel={`Đăng việc ${c.name}`} style={styles.item}>
          {({ pressed }) => (
            <>
              <View style={[styles.icon, pressed && styles.iconPressed]}>
                <Feather name={(CATEGORY_ICON_BY_NAME[c.name] ?? 'tool') as IconName} size={24} color={colors.brandStrong} />
              </View>
              <Text style={styles.label} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} allowFontScaling={false}>{SHORT_NAME[c.name] ?? c.name}</Text>
            </>
          )}
        </Pressable>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', paddingVertical: spacing.sp4, paddingHorizontal: spacing.sp1, borderRadius: radius.xl, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle },
  item: { flex: 1, alignItems: 'center', gap: spacing.sp2 },
  icon: { width: 52, height: 52, borderRadius: radius.lg, backgroundColor: colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  iconPressed: { backgroundColor: colors.brandTintStrong },
  label: { alignSelf: 'stretch', fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textBody, textAlign: 'center' },
})
