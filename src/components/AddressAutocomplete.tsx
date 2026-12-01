import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { Pressable } from './Pressable'
import { autocompleteApi, resolveSuggestion } from '../api/map'
import type { AddressSuggestionApi, ResolvedAddress } from '../api/map'
import { colors, radius, spacing, typography } from '../theme/tokens'
import { TextField } from './TextField'

const MIN_QUERY_LENGTH = 3
const DEBOUNCE_MS = 350

interface AddressAutocompleteProps {
  label: string
  /** Dia chi da chon/luu that su - o chi hien gia tri nay khi khong dang go. */
  value: string
  /** Bao ra khi da phan giai xong toa do that cua goi y vua chon. */
  onSelectSuggestion: (resolved: ResolvedAddress) => void
  /** Bao ra khi van ban dang go khong the luu (tim khong ra goi y / chua chon dong nao) -
   *  cha dung de chan nut Luu, giong task-connect-fe/components/AddressAutocomplete.tsx. */
  onValidityChange: (invalid: boolean) => void
  disabled?: boolean
  error?: string
}

/**
 * O "Dia chi" kem dropdown goi y - CHI cho phep chon tu goi y, khong luu van ban go tay: van
 * ban dang go chi dung de TIM KIEM, gia tri that (value) chi doi khi chon 1 goi y. Port tu
 * task-connect-fe/src/components/AddressAutocomplete.tsx.
 * - Tim khong ra goi y nao: bao invalid (chan Luu) + giu van ban de nguoi dung thay loi.
 * - Go chua du dai de tim, hoac co goi y nhung roi o ma khong chon: cung la invalid, vi van ban
 *   chua duoc server xac nhan (web im lang tra ve gia tri cu, mobile bao loi ro de khong bao
 *   "da luu" nham khi dia chi that khong doi).
 */
export function AddressAutocomplete({ label, value, onSelectSuggestion, onValidityChange, disabled, error }: AddressAutocompleteProps) {
  const [query, setQuery] = useState(value)
  const [suggestions, setSuggestions] = useState<AddressSuggestionApi[]>([])
  const [loading, setLoading] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [editing, setEditing] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const onValidityChangeRef = useRef(onValidityChange)
  useEffect(() => {
    onValidityChangeRef.current = onValidityChange
  })
  useEffect(() => {
    onValidityChangeRef.current(invalid)
  }, [invalid])

  // Dong bo o theo "value" that (sau khi tai ho so / chon tu ban do / vi tri hien tai) - chi khi
  // khong dang go, tranh ghi de ky tu nguoi dung dang nhap.
  useEffect(() => {
    if (!editing) setQuery(value)
  }, [value, editing])

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
      abortRef.current?.abort()
    }
  }, [])

  function runSearch(text: string) {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setLoading(true)
    setSearchError('')
    autocompleteApi(text, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        setSuggestions(result)
        setInvalid(result.length === 0)
      })
      .catch((err) => {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) return
        setSearchError('Không tìm được địa chỉ. Kiểm tra mạng rồi thử lại.')
        setSuggestions([])
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
  }

  function handleChange(text: string) {
    setQuery(text)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    abortRef.current?.abort()
    setLoading(false)

    const trimmed = text.trim()
    if (trimmed.length < MIN_QUERY_LENGTH) {
      setSuggestions([])
      setSearchError('')
      // Rong la invalid (dia chi bat buoc o mobile); ngan nhung khong rong cung chua duoc xac nhan.
      setInvalid(true)
      return
    }
    setInvalid(false)
    debounceRef.current = setTimeout(() => runSearch(trimmed), DEBOUNCE_MS)
  }

  function handleSelect(suggestion: AddressSuggestionApi) {
    setSuggestions([])
    setResolving(true)
    setSearchError('')
    resolveSuggestion(suggestion)
      .then((resolved) => {
        onSelectSuggestion(resolved)
        setQuery(resolved.addressText)
        setEditing(false)
        setInvalid(false)
      })
      .catch(() => setSearchError('Không lấy được toạ độ của địa chỉ này, thử lại.'))
      .finally(() => setResolving(false))
  }

  function handleBlur() {
    setEditing(false)
    if (resolving) return
    // Roi o khi van ban khac gia tri da luu (chua chon goi y nao): giu van ban + bao invalid,
    // khong am tham coi la hop le. Khop gia tri da luu thi hop le.
    setInvalid(query.trim() !== value.trim())
  }

  const showMismatchHint = invalid && !loading && !searchError && suggestions.length === 0 && query.trim().length >= MIN_QUERY_LENGTH
  const showPickHint = invalid && suggestions.length > 0 && !editing

  return (
    <View style={styles.wrapper}>
      <TextField
        label={label}
        value={query}
        onChangeText={handleChange}
        onFocus={() => setEditing(true)}
        onBlur={handleBlur}
        placeholder="Gõ để tìm địa chỉ…"
        multiline
        editable={!disabled && !resolving}
        error={error}
        style={styles.input}
      />
      {loading ? <View style={styles.statusRow}><ActivityIndicator size="small" color={colors.brand} /><Text style={styles.mutedText}>Đang tìm địa chỉ…</Text></View> : null}
      {resolving ? <View style={styles.statusRow}><ActivityIndicator size="small" color={colors.brand} /><Text style={styles.mutedText}>Đang xác nhận toạ độ…</Text></View> : null}
      {showMismatchHint ? <Text style={styles.errorText}>Không tìm thấy địa chỉ này. Nhập địa chỉ khác hoặc chọn vị trí trên bản đồ.</Text> : null}
      {showPickHint ? <Text style={styles.errorText}>Hãy chọn một địa chỉ trong danh sách gợi ý.</Text> : null}
      {!loading && !resolving && searchError ? <Text style={styles.errorText}>{searchError}</Text> : null}
      {suggestions.length > 0 && (
        <View style={styles.dropdown}>
          {suggestions.map((suggestion, index) => (
            <Pressable
              key={suggestion.refId}
              onPress={() => handleSelect(suggestion)}
              style={[styles.item, index < suggestions.length - 1 && styles.itemBorder]}
            >
              <Text style={styles.itemText}>{suggestion.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.sp1 },
  // O nhieu dong khong tu can giua chu theo chieu doc - dem tren/duoi de dia chi dai khong sat vien.
  input: { paddingTop: spacing.sp3, paddingBottom: spacing.sp3, textAlignVertical: 'top' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  mutedText: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  errorText: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.danger },
  dropdown: {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  item: { paddingVertical: spacing.sp3, paddingHorizontal: spacing.sp4 },
  itemBorder: { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  itemText: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
})
