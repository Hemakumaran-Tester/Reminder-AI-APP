import React, { useContext } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Dimensions, StatusBar, Animated } from 'react-native';
import { AlarmContext } from '../context/AlarmContext';
import { COLORS } from '../theme/colors';

const { width, height } = Dimensions.get('window');

const AlarmScreen = () => {
  const { activeAlarm, stopAlarm } = useContext(AlarmContext);
  const scale = new Animated.Value(1);

  // Pulse animation for the button
  React.useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.15, duration: 600, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 600, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  if (!activeAlarm) return null;

  return (
    <View style={styles.overlay}>
      <StatusBar barStyle="light-content" backgroundColor="#C95B5B" />
      <View style={styles.card}>
        <Text style={styles.alertTitle}>🔔 REMINDER ALERT</Text>
        
        <View style={styles.content}>
          <Text style={styles.message}>{activeAlarm.message}</Text>
          {activeAlarm.location && (
            <Text style={styles.location}>📍 {activeAlarm.location}</Text>
          )}
          {activeAlarm.aiContext && (
            <View style={styles.aiBox}>
              <Text style={styles.aiTitle}>🤖 AI Note</Text>
              <Text style={styles.aiTxt}>{activeAlarm.aiContext}</Text>
            </View>
          )}
        </View>

        <Animated.View style={{ transform: [{ scale }] }}>
          <TouchableOpacity 
            style={styles.stopBtn} 
            onPress={stopAlarm}
            activeOpacity={0.8}
          >
            <Text style={styles.stopBtnTxt}>🛑 STOP & ACKNOWLEDGE</Text>
          </TouchableOpacity>
        </Animated.View>
        
        <Text style={styles.subtext}>Reminder will repeat until stopped</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(28, 28, 30, 0.98)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
  },
  card: {
    width: width * 0.9,
    backgroundColor: COLORS.bgCard,
    borderRadius: 30,
    padding: 30,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#C95B5B',
    elevation: 20,
    shadowColor: '#C95B5B',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
  },
  alertTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: '#F5F0EB',
    marginBottom: 20,
    letterSpacing: 2,
  },
  content: {
    width: '100%',
    marginBottom: 40,
    alignItems: 'center',
  },
  message: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.primary,
    textAlign: 'center',
    marginBottom: 10,
  },
  location: {
    fontSize: 16,
    color: COLORS.textSecond,
    marginBottom: 20,
  },
  aiBox: {
    backgroundColor: COLORS.primaryLight,
    padding: 15,
    borderRadius: 15,
    width: '100%',
    borderWidth: 1,
    borderColor: COLORS.primary + '30',
  },
  aiTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
    marginBottom: 5,
    textTransform: 'uppercase',
  },
  aiTxt: {
    fontSize: 14,
    color: COLORS.textPrimary,
    lineHeight: 20,
  },
  stopBtn: {
    backgroundColor: '#C95B5B',
    paddingVertical: 20,
    paddingHorizontal: 30,
    borderRadius: 20,
    width: width * 0.7,
    alignItems: 'center',
  },
  stopBtnTxt: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1,
  },
  subtext: {
    marginTop: 20,
    fontSize: 12,
    color: COLORS.textMuted,
    fontStyle: 'italic',
  },
});

export default AlarmScreen;
