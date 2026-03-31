import React, { useEffect, useContext } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LogBox } from 'react-native';

LogBox.ignoreLogs(['`new NativeEventEmitter()`']);
LogBox.ignoreAllLogs();
import { AuthProvider } from './src/context/AuthContext';
import { LanguageProvider } from './src/context/LanguageContext';
import AppNavigator from './src/navigation/AppNavigator';
import { initNotifications } from './src/services/notificationService';
import { requestLocationPermission } from './src/services/voiceService';
import notifee, { AndroidImportance, EventType, AndroidStyle } from '@notifee/react-native';
import { getMessaging, onMessage } from '@react-native-firebase/messaging';
import { AlarmProvider, AlarmContext } from './src/context/AlarmContext';
import AlarmScreen from './src/screens/AlarmScreen';
import { startWakeWord } from './src/services/wakewordService';

// Handle notification press while app is in foreground
notifee.onForegroundEvent(({ type, detail }) => {
  if (type === EventType.PRESS) {
    global.pendingNotifPress = detail.notification?.data || null;
  }
});

export default function App() {
  return (
    <AlarmProvider>
      <MainApp />
    </AlarmProvider>
  );
}

function MainApp() {
  const { startAlarm } = useContext(AlarmContext);

  useEffect(() => {
    // ── Pre-Login Permission Sequence ────────────────────────────────────────
    const requestPermissions = async () => {
      if (Platform.OS === 'android') {
        await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        ]);
        
        // Start background wake-word listener
        startWakeWord((text) => {
          console.log('Background Wake detected:', text);
          // The wake word service itself handles the full-screen app launch
        }).catch(err => console.log('WakeWord Init Error:', err));
      }
    };
    requestPermissions();

    const unsubscribe = onMessage(getMessaging(), async remoteMessage => {
      try {
        await notifee.createChannel({ id: 'reminders', name: 'Reminders', importance: AndroidImportance.HIGH });
        
        const data = remoteMessage.data || {};
        const isAlert = data.type === 'REMINDER_ALERT' || remoteMessage.notification?.title?.includes('⏰') || remoteMessage.notification?.title?.includes('🔔');
        
        if (isAlert) {
          startAlarm({
            message: remoteMessage.notification?.body || data.message || 'Time for your reminder!',
            location: data.location || '',
            aiContext: data.aiContext || '',
            id: data.reminderId || null
          });
        }

        const t = remoteMessage.notification?.title || data.title || '🔔 Reminder';
        const b = remoteMessage.notification?.body  || data.message || data.body || 'Check your AI Reminder app for updates.';

        await notifee.displayNotification({
          id: `push-${Date.now()}`,
          title: `<span style="color: #6366F1; font-weight: bold;">${t}</span>`,
          body: b,
          data: data,
          android: {
            channelId: 'reminders',
            importance: AndroidImportance.HIGH,
            color: '#6366F1',
            smallIcon: 'ic_launcher',
            fullScreenAction: { id: 'default' }, // Intrusive alert (Feature 5 Persistent)
            timeoutAfter: 3600000, // 1 hour auto-dismiss
            style: {
              type: AndroidStyle.BIGTEXT,
              text: b,
              title: t,
            },
            pressAction: { id: 'default', launchActivity: 'default' },
          },
        });
      } catch (e) {
        console.warn('Foreground Messaging Error:', e);
      }
    });

    return unsubscribe;
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <LanguageProvider>
          <AuthProvider>
            <AppNavigator />
            <AlarmScreen />
          </AuthProvider>
        </LanguageProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}