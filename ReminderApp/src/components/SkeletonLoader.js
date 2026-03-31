import React, { useEffect, useRef } from 'react';
import { Animated, View, StyleSheet, Dimensions } from 'react-native';
import { COLORS } from '../theme/colors';

const { width: SW } = Dimensions.get('window');

/**
 * An animated "shimmer" effect component for loading states.
 */
export default function SkeletonLoader({ style, children }) {
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.7,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.3,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  return (
    <Animated.View style={[style, { opacity, backgroundColor: COLORS.border }]} />
  );
}

export function ReminderSkeleton() {
  return (
    <View style={styles.cardSkeleton}>
      <View style={styles.row}>
        <SkeletonLoader style={styles.badge} />
        <SkeletonLoader style={styles.badge} />
      </View>
      <SkeletonLoader style={styles.line} />
      <SkeletonLoader style={[styles.line, { width: '70%', marginTop: 8 }]} />
      <View style={[styles.row, { marginTop: 16 }]}>
        <SkeletonLoader style={styles.smallLine} />
        <SkeletonLoader style={styles.smallLine} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cardSkeleton: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  row: { flexDirection: 'row', gap: 10 },
  badge: { width: 60, height: 20, borderRadius: 8 },
  line: { height: 20, width: '100%', borderRadius: 4, marginTop: 12 },
  smallLine: { height: 14, width: 80, borderRadius: 4 },
});
