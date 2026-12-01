import { useState, useRef, useEffect, useMemo } from 'react'
import { Keyboard, Modal, ScrollView, StyleSheet, Text, TextInput, View, ActivityIndicator } from 'react-native'
import { Pressable } from './Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import { WebView } from 'react-native-webview'
import { Feather } from '@expo/vector-icons'
import { autocompleteApi, resolveSuggestion } from '../api/map'
import type { AddressSuggestionApi } from '../api/map'
import { Button } from './Button'
import { Alert } from './Alert'
import { borderWidth, colors, radius, spacing, typography } from '../theme/tokens'
import { VIETMAP_TILEMAP_KEY } from '../utils/vietmapTiles'

const DEFAULT_LAT = 10.762622
const DEFAULT_LNG = 106.660172
// Giong AddressAutocomplete: du 3 ky tu moi tim, cho 350 ms sau lan go cuoi de khong goi API moi phim.
const MIN_QUERY_LENGTH = 3
const DEBOUNCE_MS = 350

interface VietmapPickerProps {
  visible: boolean
  initialLat?: number | null
  initialLng?: number | null
  onClose: () => void
  onConfirm: (lat: number, lng: number) => void
}

/**
 * Component chon vi tri tren ban do Vietmap - dung WebView load MapLibre GL JS voi raster tile cua VietMap
 * (vector tile cua VietMap bi ma hoa, chi SDK native doc duoc).
 * Nguoi dung keo ban do hoac tim dia chi de dua ban do toi noi can chon, marker nam o giua man hinh.
 * Ket qua tim kiem chi di chuyen ban do; dia chi that van do man cha tra tu toa do khi xac nhan.
 */
export function VietmapPicker({ visible, initialLat, initialLng, onClose, onConfirm }: VietmapPickerProps) {
  const webViewRef = useRef<WebView>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [coords, setCoords] = useState({
    lat: initialLat ?? DEFAULT_LAT,
    lng: initialLng ?? DEFAULT_LNG,
  })

  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<AddressSuggestionApi[]>([])
  const [searching, setSearching] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [searchMessage, setSearchMessage] = useState('')
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  // Tang moi lan huy/chon moi - ket qua resolve cua lan cu ve muon thi bo qua.
  const selectTokenRef = useRef(0)
  // O tim dang hien dia chi vua chon (khong phai chu dang go): keo ban do di thi xoa de khong hien sai vi tri.
  const showingPickedRef = useRef(false)

  const vietmapApiKey = VIETMAP_TILEMAP_KEY

  useEffect(() => {
    if (!visible) {
      setLoading(true)
      setLoadError(null)
      return
    }

    const timeout = setTimeout(() => {
      if (loading) {
        setLoading(false)
        setLoadError('Không thể tải bản đồ. Vui lòng kiểm tra kết nối mạng.')
      }
    }, 15000)

    return () => clearTimeout(timeout)
  }, [visible, loading])

  /** Huy moi lan tim/phan giai dang chay de ket qua cu khong ghi de trang thai moi. */
  function cancelPendingSearch() {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    abortRef.current?.abort()
    selectTokenRef.current += 1
  }

  // Moi lan mo: ve dung vi tri dang chon (bo vi tri keo do lan truoc da Huy) va xoa o tim. Dong man thi huy lan tim dang chay.
  useEffect(() => {
    if (visible) setCoords({ lat: initialLat ?? DEFAULT_LAT, lng: initialLng ?? DEFAULT_LNG })
    cancelPendingSearch()
    showingPickedRef.current = false
    setQuery('')
    setSuggestions([])
    setSearching(false)
    setResolving(false)
    setSearchMessage('')
  }, [visible, initialLat, initialLng])

  // Co dinh HTML theo lan mo: phu thuoc coords se doi source sau moi lan keo, lam WebView tai lai ban do.
  const webViewSource = useMemo(() => {
    const startLat = initialLat ?? DEFAULT_LAT
    const startLng = initialLng ?? DEFAULT_LNG
    return { html: `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<script src='https://unpkg.com/maplibre-gl@3.6.2/dist/maplibre-gl.js'></script>
<link href='https://unpkg.com/maplibre-gl@3.6.2/dist/maplibre-gl.css' rel='stylesheet'/>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body,html{width:100%;height:100%;overflow:hidden}
#map{position:absolute;top:0;bottom:0;left:0;right:0}
.marker{position:absolute;top:50%;left:50%;transform:translate(-50%,-100%);font-size:40px;z-index:1000;pointer-events:none}
</style>
</head>
<body>
<div id="map"></div>
<div class="marker">📍</div>
<script>
var pickerMap=null;
var pickerLoaded=false;
var pendingTarget=null;
window.goToTarget=function(lat,lng){
if(pickerMap&&pickerLoaded){pickerMap.flyTo({center:[lng,lat],zoom:17,essential:true});}
else{pendingTarget=[lng,lat];}
};
setTimeout(function(){
try{
var map=new maplibregl.Map({
container:'map',
style:{
version:8,
sources:{vm:{type:'raster',tiles:['https://maps.vietmap.vn/api/tm/{z}/{x}/{y}@2x.png?apikey=${vietmapApiKey}'],tileSize:256,maxzoom:19}},
layers:[{id:'vm',type:'raster',source:'vm'}]
},
center:[${startLng},${startLat}],
zoom:15,
attributionControl:false
});
pickerMap=map;
map.on('load',function(){
pickerLoaded=true;
if(pendingTarget){map.jumpTo({center:pendingTarget,zoom:17});pendingTarget=null;}
window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({type:'loaded'}));
});
map.on('moveend',function(){
var c=map.getCenter();
window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({type:'move',lat:c.lat,lng:c.lng}));
});
map.on('dragstart',function(){
window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({type:'drag'}));
});
map.on('error',function(e){
if(pickerLoaded)return;
var m=(e&&e.error&&e.error.message)||'Map error';
window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({type:'error',message:m}));
});
}catch(e){
window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({type:'error',message:e.message}));
}
},500);
</script>
</body>
</html>` }
  }, [initialLat, initialLng, vietmapApiKey])

  function handleMessage(event: any) {
    try {
      const data = JSON.parse(event.nativeEvent.data)
      if (data.type === 'loaded') {
        setLoading(false)
        setLoadError(null)
      } else if (data.type === 'move') {
        setCoords({ lat: data.lat, lng: data.lng })
      } else if (data.type === 'drag') {
        handleMapDrag()
      } else if (data.type === 'error') {
        console.warn('[VietmapPicker] Map error:', data.message)
        setLoading(false)
        setLoadError(data.message || 'Không thể tải bản đồ')
      }
    } catch (err) {
      console.error('[VietmapPicker] Message parse error:', err)
    }
  }

  /** Nguoi dung tu keo ban do: dong ban phim + danh sach goi y; dia chi da chon khong con dung voi vi tri moi nen xoa. */
  function handleMapDrag() {
    Keyboard.dismiss()
    setSuggestions([])
    setSearchMessage('')
    if (showingPickedRef.current) {
      showingPickedRef.current = false
      setQuery('')
    }
  }

  /** Goi API goi y dia chi cho chuoi da go, huy lan goi truoc neu con dang chay. */
  function runSearch(text: string) {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setSearching(true)
    autocompleteApi(text, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        setSuggestions(result)
        setSearchMessage(result.length === 0 ? 'Không tìm thấy địa chỉ này. Thử từ khoá khác hoặc kéo bản đồ tới nơi cần chọn.' : '')
      })
      .catch((err) => {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) return
        setSuggestions([])
        setSearchMessage('Không tìm được địa chỉ. Kiểm tra mạng rồi thử lại, hoặc kéo bản đồ tới nơi cần chọn.')
      })
      .finally(() => { if (!controller.signal.aborted) setSearching(false) })
  }

  /** Cap nhat o tim khi go va len lich tim sau khi ngung go; chua du ky tu thi xoa ket qua cu. */
  function handleQueryChange(text: string) {
    cancelPendingSearch()
    showingPickedRef.current = false
    setQuery(text)
    setSearching(false)
    setResolving(false)
    setSearchMessage('')
    const trimmed = text.trim()
    if (trimmed.length < MIN_QUERY_LENGTH) {
      setSuggestions([])
      return
    }
    debounceRef.current = setTimeout(() => runSearch(trimmed), DEBOUNCE_MS)
  }

  /** Xoa o tim va danh sach goi y, ban do giu nguyen vi tri hien tai. */
  function handleClearQuery() {
    handleQueryChange('')
  }

  /** Chon 1 goi y: lay toa do that roi dua ban do toi do, toa do cap nhat ngay de xac nhan giua luc bay van dung diem dich. */
  function handleSelectSuggestion(suggestion: AddressSuggestionApi) {
    Keyboard.dismiss()
    cancelPendingSearch()
    const token = selectTokenRef.current
    setSuggestions([])
    setSearching(false)
    setSearchMessage('')
    setQuery(suggestion.label)
    setResolving(true)
    resolveSuggestion(suggestion)
      .then((resolved) => {
        if (token !== selectTokenRef.current) return
        const lat = Number(resolved.lat)
        const lng = Number(resolved.lng)
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          setSearchMessage('Không lấy được toạ độ của địa chỉ này, thử địa chỉ khác.')
          return
        }
        showingPickedRef.current = true
        setCoords({ lat, lng })
        webViewRef.current?.injectJavaScript(`window.goToTarget(${lat},${lng});true;`)
      })
      .catch(() => {
        if (token === selectTokenRef.current) setSearchMessage('Không lấy được toạ độ của địa chỉ này, thử lại.')
      })
      .finally(() => { if (token === selectTokenRef.current) setResolving(false) })
  }

  function handleConfirm() {
    onConfirm(coords.lat, coords.lng)
    onClose()
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={12}>
            <Feather name="x" size={24} color={colors.textTitle} />
          </Pressable>
          <Text style={styles.headerTitle}>Chọn vị trí trên bản đồ</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.searchBar}>
          <View style={styles.searchBox}>
            <Feather name="search" size={18} color={colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={handleQueryChange}
              placeholder="Tìm địa chỉ để đưa bản đồ tới đó"
              placeholderTextColor={colors.textFaint}
              returnKeyType="search"
              autoCorrect={false}
              accessibilityLabel="Tìm vị trí trên bản đồ"
            />
            {searching || resolving ? <ActivityIndicator size="small" color={colors.brand} /> : null}
            {!searching && !resolving && query ? (
              <Pressable onPress={handleClearQuery} hitSlop={12} accessibilityRole="button" accessibilityLabel="Xoá nội dung tìm kiếm">
                <Feather name="x-circle" size={18} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={styles.mapContainer}>
          {loadError ? (
            <View style={styles.errorContainer}>
              <Alert tone="danger" title="Lỗi tải bản đồ">
                {loadError}
              </Alert>
              <Button onPress={() => {
                setLoadError(null)
                setLoading(true)
                webViewRef.current?.reload()
              }}>
                Thử lại
              </Button>
            </View>
          ) : null}
          {loading && !loadError && (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color={colors.brand} />
              <Text style={styles.loadingText}>Đang tải bản đồ...</Text>
            </View>
          )}
          <WebView
            ref={webViewRef}
            source={webViewSource}
            onMessage={handleMessage}
            onError={(syntheticEvent) => {
              const { nativeEvent } = syntheticEvent
              console.error('[VietmapPicker] WebView error:', nativeEvent)
              setLoading(false)
              setLoadError('Không thể tải WebView.')
            }}
            originWhitelist={['*']}
            javaScriptEnabled
            domStorageEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            mixedContentMode="always"
            style={styles.webview}
          />

          {/* Nam sau WebView trong cay de noi len tren ban do tren Android. */}
          {suggestions.length > 0 ? (
            <View style={styles.resultsPanel}>
              <ScrollView keyboardShouldPersistTaps="handled">
                {suggestions.map((s, index) => (
                  <Pressable
                    key={s.refId}
                    onPress={() => handleSelectSuggestion(s)}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.resultItem, index < suggestions.length - 1 && styles.resultDivider, pressed && styles.resultPressed]}
                  >
                    <Feather name="map-pin" size={16} color={colors.textMuted} style={styles.resultIcon} />
                    <Text style={styles.resultText} numberOfLines={2}>{s.label}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}
          {searchMessage ? (
            <View style={styles.resultsPanel}>
              <Text style={styles.searchMessage}>{searchMessage}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.footer}>
          <Text style={styles.coordsText}>
            Vĩ độ: {coords.lat.toFixed(6)}, Kinh độ: {coords.lng.toFixed(6)}
          </Text>
          <View style={styles.actions}>
            <Button onPress={handleConfirm} disabled={loadError !== null || resolving}>
              Xác nhận vị trí này
            </Button>
            <Button variant="ghost" onPress={onClose}>
              Huỷ
            </Button>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgApp,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.gutterMobile,
    backgroundColor: colors.surfaceCard,
  },
  headerTitle: {
    fontFamily: typography.fontBold,
    fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing,
    color: colors.textTitle,
  },
  searchBar: {
    paddingHorizontal: spacing.gutterMobile,
    paddingBottom: spacing.sp3,
    backgroundColor: colors.surfaceCard,
    borderBottomWidth: borderWidth.hair,
    borderBottomColor: colors.border,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sp2,
    minHeight: spacing.controlH,
    paddingHorizontal: spacing.sp4,
    borderRadius: radius.pill,
    backgroundColor: colors.bgSunken,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: spacing.sp2,
    fontFamily: typography.fontCore,
    fontSize: typography.body.fontSize,
    color: colors.textBody,
  },
  mapContainer: {
    flex: 1,
    position: 'relative',
  },
  webview: {
    flex: 1,
  },
  resultsPanel: {
    position: 'absolute',
    top: spacing.sp2,
    left: spacing.gutterMobile,
    right: spacing.gutterMobile,
    maxHeight: 256,
    overflow: 'hidden',
    zIndex: 1002,
    borderRadius: radius.lg,
    borderWidth: borderWidth.hair,
    borderColor: colors.border,
    backgroundColor: colors.surfaceCard,
  },
  resultItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sp2,
    minHeight: spacing.tapMin,
    paddingVertical: spacing.sp3,
    paddingHorizontal: spacing.sp4,
  },
  resultDivider: {
    borderBottomWidth: borderWidth.hair,
    borderBottomColor: colors.borderSubtle,
  },
  resultPressed: {
    backgroundColor: colors.bgSunken,
  },
  resultIcon: {
    marginTop: 2,
  },
  resultText: {
    flex: 1,
    fontFamily: typography.fontCore,
    fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight,
    color: colors.textBody,
  },
  searchMessage: {
    padding: spacing.sp4,
    fontFamily: typography.fontCore,
    fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight,
    color: colors.textMuted,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bgApp,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
    gap: spacing.sp3,
  },
  loadingText: {
    fontFamily: typography.fontCore,
    fontSize: typography.base.fontSize, lineHeight: typography.base.lineHeight,
    color: colors.textMuted,
  },
  errorContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bgApp,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1001,
    padding: spacing.gutterMobile,
    gap: spacing.sp4,
  },
  footer: {
    padding: spacing.gutterMobile,
    backgroundColor: colors.surfaceCard,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sp3,
  },
  coordsText: {
    fontFamily: typography.fontCore,
    fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight,
    color: colors.textMuted,
    textAlign: 'center',
  },
  actions: {
    gap: spacing.sp2,
  },
})
