import React, { useState, useRef, useContext, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, StatusBar, ActivityIndicator, Modal, Alert,
  KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../theme/colors';
import { verifyOtp, sendOtp } from '../services/authService';
import { AuthContext } from '../context/AuthContext';

const OTP_LENGTH = 6;

export default function OTPScreen({ route, navigation }) {
  const { mobile, name } = route.params;
  const { login } = useContext(AuthContext);

  const [otp, setOtp] = useState(Array(OTP_LENGTH).fill(''));
  const [loading, setLoading] = useState(false);
  const [resendSec, setResendSec] = useState(30);
  const [errorModal, setErrorModal] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const inputs = useRef([]);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (resendSec === 0) return;
    const timer = setTimeout(() => setResendSec(s => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendSec]);

  const handleChange = (text, idx) => {
    const digit = text.replace(/\D/g, '').slice(-1);
    const next = [...otp];
    next[idx] = digit;
    setOtp(next);
    if (digit && idx < OTP_LENGTH - 1) inputs.current[idx + 1]?.focus();
  };

  const handleKeyPress = (e, idx) => {
    if (e.nativeEvent.key === 'Backspace' && !otp[idx] && idx > 0) {
      inputs.current[idx - 1]?.focus();
    }
  };

  const handleVerify = async () => {
    const code = otp.join('');
    if (code.length < OTP_LENGTH) {
      Alert.alert('Error', 'Please enter the complete 6-digit OTP');
      return;
    }
    setLoading(true);
    try {
      const res = await verifyOtp({ mobile, otp: code });
      login(res.data.user, res.data.token);
    } catch (e) {
      setErrorMsg(e?.response?.data?.message || 'OTP verification failed. Please try again.');
      setErrorModal(true);
      setOtp(Array(OTP_LENGTH).fill(''));
      inputs.current[0]?.focus();
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendSec > 0) return;
    try {
      await sendOtp({ name, mobile });
      setResendSec(30);
      setOtp(Array(OTP_LENGTH).fill(''));
      inputs.current[0]?.focus();
      Alert.alert('OTP Resent', 'Check your push notifications for the OTP.');
    } catch {
      Alert.alert('Error', 'Could not resend OTP. Please try again.');
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Text style={styles.backIcon}>←</Text>
          </TouchableOpacity>

          <View style={styles.header}>
            <View style={styles.iconBox}>
              <Text style={styles.iconText}>🔐</Text>
            </View>
            <Text style={styles.title}>Verification</Text>
            <Text style={styles.subtitle}>
              We've sent a 6-digit code to{'\n'}
              <Text style={styles.mobileTxt}>+91 {mobile}</Text>
            </Text>
          </View>

          <View style={styles.otpRow}>
            {otp.map((digit, idx) => {
              const isCurrent = idx === otp.findIndex(d => !d) || (otp.every(d => d) && idx === OTP_LENGTH - 1);
              return (
                <TextInput
                  key={idx}
                  ref={r => (inputs.current[idx] = r)}
                  style={[
                    styles.otpBox,
                    digit && styles.otpBoxFilled,
                    isCurrent && !loading && styles.otpBoxActive,
                  ]}
                  value={digit}
                  onChangeText={t => handleChange(t, idx)}
                  onKeyPress={e => handleKeyPress(e, idx)}
                  keyboardType="number-pad"
                  maxLength={1}
                  textAlign="center"
                  selectionColor={COLORS.primary}
                  editable={!loading}
                />
              );
            })}
          </View>

          <TouchableOpacity
            style={[styles.verifyBtn, loading && { opacity: 0.8 }]}
            onPress={handleVerify}
            disabled={loading}
          >
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.verifyBtnTxt}>Verify Account</Text>}
          </TouchableOpacity>

          <TouchableOpacity onPress={handleResend} disabled={resendSec > 0} style={styles.resendArea}>
            <Text style={styles.resendText}>
              Didn't receive code?{' '}
              <Text style={[styles.resendLink, resendSec > 0 && { color: COLORS.textMuted }]}>
                {resendSec > 0 ? `Resend in ${resendSec}s` : 'Resend Now'}
              </Text>
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={errorModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalIcon}>❌</Text>
            <Text style={styles.modalTitle}>Invalid Code</Text>
            <Text style={styles.modalSub}>{errorMsg}</Text>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setErrorModal(false)}>
              <Text style={styles.modalBtnTxt}>Try Again</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { paddingHorizontal: 28, paddingTop: 20 },
  backBtn: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: COLORS.bgSoft,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 40,
  },
  backIcon: { fontSize: 20, color: COLORS.textPrimary, fontWeight: '700' },
  header: { alignItems: 'center', marginBottom: 48 },
  iconBox: {
    width: 72, height: 72, borderRadius: 24,
    backgroundColor: COLORS.primaryLight,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 20,
  },
  iconText: { fontSize: 32 },
  title: { fontSize: 28, fontWeight: '900', color: COLORS.textPrimary, marginBottom: 8 },
  subtitle: { fontSize: 15, color: COLORS.textSecond, textAlign: 'center', lineHeight: 22 },
  mobileTxt: { color: COLORS.primary, fontWeight: '800' },

  otpRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 48 },
  otpBox: {
    flex: 1, height: 62, borderRadius: 16,
    backgroundColor: COLORS.bgSoft,
    fontSize: 24, fontWeight: '800',
    color: COLORS.textPrimary, textAlign: 'center',
    borderWidth: 2, borderColor: 'transparent',
  },
  otpBoxFilled: { backgroundColor: COLORS.primaryLight, borderColor: COLORS.primaryLight },
  otpBoxActive: { borderColor: COLORS.primary, backgroundColor: COLORS.bg },

  verifyBtn: {
    backgroundColor: COLORS.primary, borderRadius: 18,
    paddingVertical: 18, alignItems: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2, shadowRadius: 16,
    elevation: 6,
  },
  verifyBtnTxt: { color: '#fff', fontSize: 17, fontWeight: '800' },

  resendArea: { marginTop: 32, alignItems: 'center' },
  resendText: { fontSize: 14, color: COLORS.textSecond, fontWeight: '500' },
  resendLink: { color: COLORS.primary, fontWeight: '800' },

  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(15,23,42,0.6)',
    justifyContent: 'center', padding: 24,
  },
  modalContent: {
    backgroundColor: COLORS.bg, borderRadius: 28,
    padding: 32, alignItems: 'center',
  },
  modalIcon: { fontSize: 40, marginBottom: 16 },
  modalTitle: { fontSize: 22, fontWeight: '900', color: COLORS.textPrimary, marginBottom: 8 },
  modalSub: { fontSize: 14, color: COLORS.textSecond, textAlign: 'center', marginBottom: 24 },
  modalBtn: {
    backgroundColor: COLORS.primary, borderRadius: 16,
    paddingVertical: 14, width: '100%', alignItems: 'center',
  },
  modalBtnTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
});