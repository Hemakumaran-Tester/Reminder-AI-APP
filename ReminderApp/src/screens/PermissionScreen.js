import React, { useState, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  StatusBar, Animated, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../theme/colors';
import { request, PERMISSIONS, check, RESULTS } from 'react-native-permissions';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

const PERMISSION_ITEMS = [
  {
    id: 'loc',
    title: 'Location Access',
    desc: 'Smart reminders based on where you are — get notified at the right place, at the right time.',
    icon: 'map-marker-radius',
    emoji: '📍',
    permission: Platform.select({
      android: PERMISSIONS.ANDROID.ACCESS_FINE_LOCATION,
      ios: PERMISSIONS.IOS.LOCATION_WHEN_IN_USE,
    }),
  },
  {
    id: 'notif',
    title: 'Notifications',
    desc: 'Essential for delivering your reminders on time. Without this, we can\'t reach you.',
    icon: 'bell-ring',
    emoji: '🔔',
    permission: Platform.select({
      android: PERMISSIONS.ANDROID.POST_NOTIFICATIONS,
      ios: PERMISSIONS.IOS.NOTIFICATIONS,
    }),
  },
];

export default function PermissionScreen({ navigation }) {
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;

  const current = PERMISSION_ITEMS[step];
  const isLast = step === PERMISSION_ITEMS.length - 1;
  const insets = useSafeAreaInsets();

  React.useEffect(() => {
    (async () => {
      let allGranted = true;
      for (const item of PERMISSION_ITEMS) {
        if (item.permission) {
          const status = await check(item.permission);
          if (status !== RESULTS.GRANTED) { allGranted = false; break; }
        }
      }
      if (allGranted) navigation.replace('Login');
    })();
  }, []);

  const animateTransition = (callback) => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: -24, duration: 200, useNativeDriver: true }),
    ]).start(() => {
      callback();
      slideAnim.setValue(24);
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 250, useNativeDriver: true }),
        Animated.timing(slideAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
      ]).start();
    });
  };

  const goNext = () => {
    if (isLast) navigation.replace('Login');
    else animateTransition(() => setStep(s => s + 1));
  };

  const handleAllow = async () => {
    setLoading(true);
    try {
      if (current.permission) await request(current.permission);
    } catch (err) {
      console.warn('Permission Error:', err);
    } finally {
      setLoading(false);
      goNext();
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }]}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />

      {/* Top branding */}
      <View style={styles.topBar}>
        <Text style={styles.appName}>🔔 AI Reminder</Text>
        <View style={styles.stepBadge}>
          <Text style={styles.stepBadgeTxt}>{step + 1} / {PERMISSION_ITEMS.length}</Text>
        </View>
      </View>

      {/* Progress */}
      <View style={styles.progressRow}>
        {PERMISSION_ITEMS.map((_, i) => (
          <View
            key={i}
            style={[
              styles.progressSeg,
              i < step && styles.progressDone,
              i === step && styles.progressActive,
            ]}
          />
        ))}
      </View>

      {/* Content */}
      <Animated.View
        style={[styles.body, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}
      >
        <View style={styles.iconWrap}>
          <Text style={styles.iconEmoji}>{current.emoji}</Text>
          <View style={styles.iconGlow} />
        </View>

        <Text style={styles.title}>{current.title}</Text>
        <Text style={styles.desc}>{current.desc}</Text>

        {/* Feature pill */}
        <View style={styles.featurePill}>
          <Icon name={current.icon} size={14} color={COLORS.primary} />
          <Text style={styles.featurePillTxt}>
            {current.id === 'loc' ? 'Location-aware reminders' : 'Real-time notifications'}
          </Text>
        </View>
      </Animated.View>

      {/* Buttons */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={styles.allowBtn}
          onPress={handleAllow}
          disabled={loading}
          activeOpacity={0.85}
        >
          <Text style={styles.allowTxt}>
            {loading ? 'Requesting…' : isLast ? 'Allow & Get Started' : 'Allow Access'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.skipBtn} onPress={goNext} disabled={loading}>
          <Text style={styles.skipTxt}>{isLast ? 'Continue without this' : 'Skip for now'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1, backgroundColor: COLORS.bg,
    paddingHorizontal: 24, paddingTop: 16, paddingBottom: 32,
  },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 24,
  },
  appName: { fontSize: 16, fontWeight: '900', color: COLORS.primary },
  stepBadge: {
    backgroundColor: COLORS.primaryLight, borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 5,
  },
  stepBadgeTxt: { fontSize: 12, fontWeight: '800', color: COLORS.primary },

  progressRow: { flexDirection: 'row', gap: 6, marginBottom: 56 },
  progressSeg: {
    flex: 1, height: 4, borderRadius: 2,
    backgroundColor: COLORS.border,
  },
  progressDone: { backgroundColor: COLORS.primary, opacity: 0.4 },
  progressActive: { backgroundColor: COLORS.primary },

  body: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  iconWrap: {
    width: 120, height: 120, borderRadius: 38,
    backgroundColor: COLORS.primaryLight,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 36, position: 'relative',
    elevation: 8,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25, shadowRadius: 16,
  },
  iconEmoji: { fontSize: 52, zIndex: 2 },
  iconGlow: {
    position: 'absolute', inset: 0,
    borderRadius: 38, backgroundColor: COLORS.primary, opacity: 0.06,
  },

  title: {
    fontSize: 30, fontWeight: '900', color: COLORS.textPrimary,
    textAlign: 'center', marginBottom: 14,
  },
  desc: {
    fontSize: 15, color: COLORS.textSecond, textAlign: 'center',
    lineHeight: 24, paddingHorizontal: 8, marginBottom: 24,
  },
  featurePill: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: COLORS.primaryLight, borderRadius: 20,
    paddingHorizontal: 16, paddingVertical: 8,
  },
  featurePillTxt: { fontSize: 13, fontWeight: '700', color: COLORS.primary },

  footer: { gap: 10 },
  allowBtn: {
    backgroundColor: COLORS.primary, paddingVertical: 19,
    borderRadius: 20, alignItems: 'center',
    elevation: 8, shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3, shadowRadius: 12,
  },
  allowTxt: { color: '#fff', fontSize: 17, fontWeight: '900' },
  skipBtn: { paddingVertical: 14, alignItems: 'center' },
  skipTxt: { color: COLORS.textMuted, fontSize: 14, fontWeight: '600' },
});