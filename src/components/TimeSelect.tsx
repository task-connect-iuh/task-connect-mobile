import { View, StyleSheet, Text } from 'react-native'
import { colors, spacing, typography } from '../theme/tokens'
import { SelectField } from './SelectField'

const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'))
const BASE_MINUTES = ['00', '15', '30', '45']

interface TimeSelectProps {
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}

/**
 * Chon gio dang HH:MM bang hai SelectField (gio + phut theo moc 15 phut) - port logic tu
 * task-connect-fe/src/components/TimeSelect.tsx (2 <Select> web), thay bang 2 SelectField
 * (Modal-based) vi RN khong co <select>. Gia tri hien tai co phut le (khong roi vao moc 15)
 * van tu them vao danh sach de khong lam mat du lieu cu.
 */
export function TimeSelect({ value, onChange, disabled }: TimeSelectProps) {
  const [hour, minute] = value.split(':')
  const minuteOptions = BASE_MINUTES.includes(minute) ? BASE_MINUTES : [minute, ...BASE_MINUTES].sort()

  return (
    <View style={styles.row}>
      <SelectField
        style={styles.hourBox}
        value={hour}
        disabled={disabled}
        onChange={(h) => onChange(`${h}:${minute}`)}
        options={HOURS.map((h) => ({ value: h, label: h }))}
      />
      <Text style={styles.colon}>:</Text>
      <SelectField
        style={styles.hourBox}
        value={minute}
        disabled={disabled}
        onChange={(m) => onChange(`${hour}:${m}`)}
        options={minuteOptions.map((m) => ({ value: m, label: m }))}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp1 },
  hourBox: { width: 88 },
  colon: { fontFamily: typography.fontBold, color: colors.textMuted },
})
