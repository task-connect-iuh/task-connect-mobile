import { useRef, useState } from 'react'
import { FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { Pressable } from '../../components/Pressable'
import type { NativeSyntheticEvent, NativeScrollEvent } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { Feather } from '@expo/vector-icons'
import { markOnboardingSeen } from '../../api/secureStorage'
import type { AuthStackParamList } from '../../app/navigation/types'
import { Button } from '../../components/Button'
import { LogoMark } from '../../components/LogoMark'
import { borderWidth, colors, radius, spacing, typography } from '../../theme/tokens'

type Props = NativeStackScreenProps<AuthStackParamList, 'Onboarding'>

interface Slide {
  icon: keyof typeof Feather.glyphMap
  /** Trang noi ve tien thi icon mau amber (DS: amber chi danh cho tien). */
  money?: boolean
  title: string
  body: string
  facts: string[]
}

// Noi dung doi chieu voi he thong that ngay 2026-11-12 (giong trang chu web LandingPage.tsx): duyet CCCD boi quan tri vien,
// chung chi nghe bat buoc theo nhom, ngan hang dung ten KYC, giu tien qua PayOS, phi 8% Tasker chiu khi hoan tat, huy truoc
// khi Tasker bat dau di chuyen thi hoan du 100% vao vi, mot tai khoan hai vai tro, chot gia/doi gio trong chat.
const SLIDES: Slide[] = [
  {
    icon: 'shield',
    title: 'Thợ điện, nước đã xác minh',
    body: 'Tasker được quản trị viên duyệt CCCD và phải có chứng chỉ nghề của nhóm dịch vụ trước khi được nhận việc.',
    facts: ['CCCD được duyệt', 'Chứng chỉ nghề', 'Ngân hàng đúng tên'],
  },
  {
    icon: 'lock',
    money: true,
    title: 'Tiền giữ đến khi việc xong',
    body: 'Chọn thanh toán qua PayOS thì tiền công được giữ trên hệ thống và chỉ chuyển cho Tasker khi bạn xác nhận hoàn tất. Huỷ trước khi Tasker bắt đầu di chuyển, bạn được hoàn đủ vào ví.',
    facts: ['Giữ qua PayOS', 'Phí 8% do Tasker chịu', 'Huỷ sớm hoàn đủ'],
  },
  {
    icon: 'repeat',
    title: 'Một tài khoản, hai vai trò',
    body: 'Đăng việc khi cần sửa chữa, hoặc nhận việc nếu bạn là thợ. Trao đổi, chốt giá và đổi giờ hẹn ngay trong khung chat.',
    facts: ['Đăng việc', 'Nhận việc', 'Chốt giá trong chat'],
  },
]

/**
 * Man gioi thieu vuot ngang (2026-11-12, yeu cau nguoi dung) - chi hien LAN DAU mo app tren thiet bi (co hasSeenOnboarding
 * trong SecureStore), truoc man Dang nhap. 3 trang, vuot ngang (FlatList pagingEnabled) hoac bam "Tiep tuc"; "Bo qua" o moi
 * trang tru trang cuoi. Trang cuoi: "Bat dau" -> Dang nhap, "Xem viec dang mo" -> che do khach (lich su: Dang nhap -> Viec dang
 * mo, de nut quay lai ve Dang nhap chu khong ve man gioi thieu). Nen teal dam, chu on-deep (khong dao theo theme), khong anh/
 * minh hoa (DS cam) - dung icon lon. Chuyen trang la thao tac truc tiep cua nguoi dung, khong co animation lap.
 */
export function OnboardingScreen({ navigation }: Props) {
  const { width } = useWindowDimensions()
  const listRef = useRef<FlatList<Slide>>(null)
  const [index, setIndex] = useState(0)
  const isLast = index === SLIDES.length - 1

  /** Ket thuc gioi thieu: danh dau da xem roi thay man nay bang dich (khong de quay lai duoc man gioi thieu). */
  function finish(target: 'Login' | 'GuestJobs') {
    markOnboardingSeen()
    if (target === 'Login') {
      navigation.replace('Login')
    } else {
      navigation.reset({ index: 1, routes: [{ name: 'Login' }, { name: 'GuestJobs' }] })
    }
  }

  function goNext() {
    listRef.current?.scrollToIndex({ index: Math.min(index + 1, SLIDES.length - 1), animated: true })
  }

  function onScrollEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    setIndex(Math.round(event.nativeEvent.contentOffset.x / width))
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.topRow}>
        <LogoMark size={36} tone="inverse" />
        {!isLast ? (
          <Pressable onPress={() => finish('Login')} hitSlop={12} style={({ pressed }) => [styles.skip, pressed && styles.skipPressed]} accessibilityRole="button">
            <Text style={styles.skipText}>Bỏ qua</Text>
          </Pressable>
        ) : <View style={styles.skipPlaceholder} />}
      </View>

      <FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(slide) => slide.title}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScrollEnd}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item, index: i }) => (
          <View style={[styles.slide, { width }]}>
            <View style={[styles.iconRing, item.money && styles.iconRingMoney]}>
              <Feather name={item.icon} size={56} color={item.money ? colors.amber300 : colors.teal200} />
            </View>
            <Text style={styles.step}>{`${i + 1} / ${SLIDES.length}`}</Text>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.body}>{item.body}</Text>
            <View style={styles.facts}>
              {item.facts.map((fact) => (
                <View key={fact} style={styles.fact}>
                  <Feather name="check" size={14} color={item.money ? colors.amber300 : colors.teal300} />
                  <Text style={styles.factText}>{fact}</Text>
                </View>
              ))}
            </View>
          </View>
        )}
      />

      <View style={styles.bottom}>
        <View style={styles.dots} accessibilityLabel={`Trang ${index + 1} trên ${SLIDES.length}`}>
          {SLIDES.map((slide, i) => <View key={slide.title} style={[styles.dot, i === index && styles.dotActive]} />)}
        </View>
        {isLast ? (
          <View style={styles.actions}>
            <Button onPress={() => finish('Login')} icon={<Feather name="arrow-right" size={18} color={colors.textOnBrand} />}>Bắt đầu</Button>
            <Pressable onPress={() => finish('GuestJobs')} style={({ pressed }) => [styles.outline, pressed && styles.outlinePressed]} accessibilityRole="button">
              <Feather name="search" size={18} color={colors.onDeep} />
              <Text style={styles.outlineText}>Xem việc đang mở, không cần tài khoản</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.actions}>
            <Button onPress={goNext} icon={<Feather name="arrow-right" size={18} color={colors.textOnBrand} />}>Tiếp tục</Button>
          </View>
        )}
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.teal900 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.gutterMobile, paddingTop: spacing.sp2, minHeight: spacing.tapMin },
  skip: { minHeight: spacing.tapMin, justifyContent: 'center', paddingHorizontal: spacing.sp3, borderRadius: radius.pill },
  skipPressed: { backgroundColor: colors.teal800 },
  skipPlaceholder: { minHeight: spacing.tapMin },
  skipText: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.onDeepMuted },
  slide: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sp6, gap: spacing.sp4 },
  iconRing: {
    width: spacing.sp20 + spacing.sp10, height: spacing.sp20 + spacing.sp10, borderRadius: radius.pill,
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sp4,
    backgroundColor: colors.teal800, borderWidth: borderWidth.base, borderColor: colors.teal700,
  },
  iconRingMoney: { borderColor: colors.amber500 },
  step: { fontFamily: typography.fontBold, fontSize: typography.label.fontSize, letterSpacing: typography.label.letterSpacing, color: colors.onDeepMuted },
  title: { fontFamily: typography.fontBlack, fontSize: typography.h1.fontSize, lineHeight: typography.h1.lineHeight, letterSpacing: typography.h1.letterSpacing, color: colors.onDeep, textAlign: 'center' },
  body: { fontFamily: typography.fontCore, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.onDeepMuted, textAlign: 'center' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sp2, marginTop: spacing.sp2 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp1, paddingHorizontal: spacing.sp3, paddingVertical: spacing.sp1, borderRadius: radius.pill, borderWidth: borderWidth.hair, borderColor: colors.teal700 },
  factText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.onDeep },
  bottom: { paddingHorizontal: spacing.gutterMobile, paddingBottom: spacing.sp4, gap: spacing.sp5 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sp2 },
  dot: { width: spacing.sp2, height: spacing.sp2, borderRadius: radius.pill, backgroundColor: colors.teal700 },
  dotActive: { width: spacing.sp6, backgroundColor: colors.teal300 },
  actions: { gap: spacing.sp3 },
  outline: {
    minHeight: spacing.controlHLg, borderRadius: radius.pill, borderWidth: borderWidth.base, borderColor: colors.onDeepMuted,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sp2, paddingHorizontal: spacing.sp4,
  },
  outlinePressed: { backgroundColor: colors.teal800, transform: [{ translateY: 1 }] },
  outlineText: { flexShrink: 1, fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.onDeep },
})
