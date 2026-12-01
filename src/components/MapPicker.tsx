import { useState } from 'react'
import { Modal, StyleSheet, Text, View } from 'react-native'
import { Pressable } from './Pressable'
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps'
import { Feather } from '@expo/vector-icons'
import { Button } from './Button'
import { colors, spacing, typography } from '../theme/tokens'

interface MapPickerProps {
  visible: boolean
  initialLat?: number | null
  initialLng?: number | null
  onClose: () => void
  onConfirm: (lat: number, lng: number) => void
}

/**
 * Component chon vi tri tren ban do - dung react-native-maps.
 * Nguoi dung keo ban do de chon vi tri, marker nam o giua man hinh.
 */
export function MapPicker({ visible, initialLat, initialLng, onClose, onConfirm }: MapPickerProps) {
  const [region, setRegion] = useState({
    latitude: initialLat ?? 10.762622, // Ha Noi mac dinh
    longitude: initialLng ?? 106.660172,
    latitudeDelta: 0.01,
    longitudeDelta: 0.01,
  })

  function handleConfirm() {
    onConfirm(region.latitude, region.longitude)
    onClose()
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={12}>
            <Feather name="x" size={24} color={colors.textTitle} />
          </Pressable>
          <Text style={styles.headerTitle}>Chọn vị trí trên bản đồ</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.mapContainer}>
          <MapView
            style={styles.map}
            provider={PROVIDER_GOOGLE}
            region={region}
            onRegionChangeComplete={setRegion}
          />
          {/* Marker nam giua man hinh - ko di chuyen duoc, chi keo ban do */}
          <View style={styles.centerMarker}>
            <Feather name="map-pin" size={40} color={colors.danger} />
          </View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.coordsText}>
            Vĩ độ: {region.latitude.toFixed(6)}, Kinh độ: {region.longitude.toFixed(6)}
          </Text>
          <View style={styles.actions}>
            <Button onPress={handleConfirm}>Xác nhận vị trí này</Button>
            <Button variant="ghost" onPress={onClose}>
              Huỷ
            </Button>
          </View>
        </View>
      </View>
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
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    fontFamily: typography.fontBold,
    fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing,
    color: colors.textTitle,
  },
  mapContainer: {
    flex: 1,
    position: 'relative',
  },
  map: {
    flex: 1,
  },
  centerMarker: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginTop: -40,
    marginLeft: -20,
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
