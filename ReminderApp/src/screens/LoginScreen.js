import React, { useState } from 'react';
import { getMessaging, requestPermission, getToken } from '@react-native-firebase/messaging';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, StatusBar, ScrollView,
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { sendOtp } from '../services/authService';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function LoginScreen({ navigation }) {
  const [mobile, setMobile] = useState('');
  const [name, setName] = useState('');
  const [activeTab, setActiveTab] = useState('NEW');
  const [loading, setLoading] = useState(false);
  const insets = useSafeAreaInsets();

  const handleSendOtp = async () => {
    if (mobile.length < 10) {
      Alert.alert('Error', 'Please enter a valid 10-digit mobile number');
      return;
    }
    if (activeTab === 'NEW' && !name.trim()) {
      Alert.alert('Error', 'Please enter your name to register');
      return;
    }
    setLoading(true);
    try {
      let fcmToken = null;
      try {
        const messaging = getMessaging();
        await requestPermission(messaging);
        fcmToken = await getToken(messaging);
      } catch (err) {
        console.warn('Failed to retrieve FCM token', err);
      }

      const payload = {
        mobile,
        fcmToken,
        isNewUser: activeTab === 'NEW',
        ...(activeTab === 'NEW' && { name: name.trim() }),
      };

      await sendOtp(payload);
      navigation.navigate('OTP', { mobile, name: activeTab === 'NEW' ? name.trim() : '' });
    } catch (e) {
      Alert.alert('Error', e?.response?.data?.message || 'Failed to send OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.container}>
          {/* ── Brand ── */}
          <View style={styles.brandSection}>
            <View style={styles.logoBox}>
              <Text style={styles.logoIcon}>🔔</Text>
            </View>
            <Text style={styles.brandName}>AI Reminder</Text>
            <Text style={styles.brandTagline}>Your personal voice-powered assistant</Text>
          </View>

          {/* ── Tabs ── */}
          <View style={styles.tabContainer}>
            <TouchableOpacity
              onPress={() => setActiveTab('NEW')}
              style={[styles.tab, activeTab === 'NEW' && styles.tabActive]}
            >
              <Text style={[styles.tabText, activeTab === 'NEW' && styles.tabTextActive]}>Sign Up</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setActiveTab('EXISTING')}
              style={[styles.tab, activeTab === 'EXISTING' && styles.tabActive]}
            >
              <Text style={[styles.tabText, activeTab === 'EXISTING' && styles.tabTextActive]}>Log In</Text>
            </TouchableOpacity>
          </View>

          {/* ── Form ── */}
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>
              {activeTab === 'NEW' ? 'Create Account' : 'Welcome Back'}
            </Text>
            <Text style={styles.formSub}>
              {activeTab === 'NEW' ? 'Get started with your AI assistant' : 'Enter your details to continue'}
            </Text>

            {activeTab === 'NEW' && (
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Full Name</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder="Full Name"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="words"
                />
              </View>
            )}

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Mobile Number</Text>
              <View style={styles.phoneInputRow}>
                <View style={styles.countryCode}>
                  <Text style={styles.countryCodeText}>+91</Text>
                </View>
                <TextInput
                  style={styles.phoneInput}
                  value={mobile}
                  onChangeText={t => setMobile(t.replace(/\D/g, '').slice(0, 10))}
                  placeholder="Mobile Number"
                  placeholderTextColor={COLORS.textMuted}
                  keyboardType="phone-pad"
                  maxLength={10}
                />
              </View>
            </View>

            <TouchableOpacity
              style={[styles.primaryButton, loading && { opacity: 0.8 }]}
              onPress={handleSendOtp}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>Get Verification Code</Text>
              )}
            </TouchableOpacity>

            <View style={styles.infoBox}>
              <Text style={styles.infoText}>
                🛡️ Verified OTP will be sent via push notification
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Text style={styles.footerText}>Secure · Fast · Modern</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1 },
  container: {
    paddingHorizontal: 28,
    paddingTop: 80,
    paddingBottom: 40,
  },
  brandSection: {
    alignItems: 'center',
    marginBottom: 48,
  },
  logoBox: {
    width: 72, height: 72,
    borderRadius: 24,
    backgroundColor: COLORS.primaryLight,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 16,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 4,
  },
  logoIcon: { fontSize: 32 },
  brandName: {
    fontSize: 28, fontWeight: '900',
    color: COLORS.textPrimary,
    letterSpacing: -0.5,
  },
  brandTagline: {
    fontSize: 14, color: COLORS.textSecond,
    marginTop: 4, fontWeight: '500',
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: COLORS.bgSoft,
    borderRadius: 16,
    padding: 6,
    marginBottom: 32,
  },
  tab: {
    flex: 1, paddingVertical: 12,
    alignItems: 'center', borderRadius: 12,
  },
  tabActive: {
    backgroundColor: COLORS.bg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  tabText: {
    fontSize: 15, fontWeight: '700',
    color: COLORS.textMuted,
  },
  tabTextActive: { color: COLORS.primary, fontWeight: '800' },
  formCard: {
    backgroundColor: COLORS.bg,
  },
  formTitle: {
    fontSize: 22, fontWeight: '800',
    color: COLORS.textPrimary, marginBottom: 6,
  },
  formSub: {
    fontSize: 14, color: COLORS.textSecond,
    marginBottom: 32,
  },
  inputGroup: { marginBottom: 24 },
  label: {
    fontSize: 13, fontWeight: '700',
    color: COLORS.textPrimary, marginBottom: 10,
    marginLeft: 4,
  },
  input: {
    backgroundColor: COLORS.bgSoft,
    borderRadius: 16, paddingHorizontal: 20,
    paddingVertical: 16, fontSize: 16,
    color: COLORS.textPrimary, fontWeight: '600',
  },
  phoneInputRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.bgSoft,
    borderRadius: 16, overflow: 'hidden',
  },
  countryCode: {
    paddingHorizontal: 16, justifyContent: 'center',
    borderRightWidth: 1, borderRightColor: COLORS.border,
  },
  countryCodeText: {
    fontSize: 16, fontWeight: '700',
    color: COLORS.textPrimary,
  },
  phoneInput: {
    flex: 1, paddingHorizontal: 16,
    paddingVertical: 16, fontSize: 17,
    color: COLORS.textPrimary, fontWeight: '700',
    letterSpacing: 1,
  },
  primaryButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 18, paddingVertical: 18,
    alignItems: 'center', marginTop: 12,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 8,
  },
  buttonText: {
    color: '#fff', fontSize: 16,
    fontWeight: '800', letterSpacing: 0.3,
  },
  infoBox: {
    marginTop: 24, paddingVertical: 12,
    alignItems: 'center',
  },
  infoText: {
    fontSize: 12, color: COLORS.textMuted,
    fontWeight: '600',
  },
  footer: {
    paddingBottom: 20, alignItems: 'center',
  },
  footerText: {
    fontSize: 13, color: COLORS.textMuted,
    fontWeight: '700', letterSpacing: 0.5,
  },
});