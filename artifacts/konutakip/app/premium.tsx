import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export default function PremiumScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.icon}>👑</Text>
      <Text style={styles.title}>Premium Kulüp</Text>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>YAKINDA GELİYOR</Text>
      </View>
      <Text style={styles.description}>
        Premium Kulüp ayrıcalıkları ve özel içerikler yeni güncelleme ile çok yakında aktif olacaktır.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#F9FAFB' },
  icon: { fontSize: 64, marginBottom: 16 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#1F2937', marginBottom: 12 },
  badge: { backgroundColor: '#FEF3C7', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, marginBottom: 16 },
  badgeText: { color: '#D97706', fontWeight: 'bold', fontSize: 13 },
  description: { textAlign: 'center', color: '#6B7280', fontSize: 15, lineHeight: 22, maxWidth: 300 }
});
