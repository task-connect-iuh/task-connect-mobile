import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { forgotPassword } from '../../../api/auth'
import { ApiError } from '../../../api/client'
import type { AuthStackParamList } from '../../../app/navigation/types'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { ScreenContainer } from '../../../components/ScreenContainer'
import { TextField } from '../../../components/TextField'
import { colors, spacing, typography } from '../../../theme/tokens'

type Props = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>

export function ForgotPasswordScreen({ navigation }: Props) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    setError(null)
    setSubmitting(true)
    try {
      await forgotPassword({ email })
      navigation.navigate('ResetPassword', { email })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gửi yêu cầu thất bại.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ScreenContainer>
      <Text style={styles.title}>Quên mật khẩu</Text>

      <Card>
        <View style={styles.form}>
          <TextField
            label="Email"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Button onPress={handleSubmit} loading={submitting}>Gửi mã đặt lại</Button>
        </View>
      </Card>

      <Pressable onPress={() => navigation.navigate('Login')}>
        <Text style={styles.link}>Quay lại đăng nhập</Text>
      </Pressable>
    </ScreenContainer>
  )
}

const styles = StyleSheet.create({
  title: {
    fontFamily: typography.fontBlack,
    fontSize: typography.h1.fontSize,
    lineHeight: typography.h1.lineHeight,
    color: colors.textTitle,
    textAlign: 'center',
    marginBottom: spacing.sp4,
  },
  form: { gap: spacing.sp4 },
  error: { fontFamily: typography.fontMedium, color: colors.danger, fontSize: typography.sm.fontSize },
  link: {
    fontFamily: typography.fontMedium,
    color: colors.textLink,
    textAlign: 'center',
    marginTop: spacing.sp2,
  },
})
