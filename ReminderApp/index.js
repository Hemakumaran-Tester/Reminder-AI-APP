import { AppRegistry, NativeModules, Platform } from 'react-native';
import App               from './App';
import { name as appName } from './app.json';

// ─── NativeEventEmitter Shim ──────────────────────────────────────────────────
// Prevents WARN about "addListener" and "removeListeners" in RN 0.65+
const shimModule = (name) => {
  const m = NativeModules[name];
  if (m && !m.addListener) {
    m.addListener = () => {};
    m.removeListeners = () => {};
  }
};
if (Platform.OS === 'android') {
  shimModule('RCTVoice');
  shimModule('TextToSpeech');
}

import BackgroundFetch   from 'react-native-background-fetch';
import AsyncStorage      from '@react-native-async-storage/async-storage';
import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import notifee, { AndroidImportance, EventType, AndroidStyle } from '@notifee/react-native';
import axios             from 'axios';
import { BASE_URL }      from './src/config/constants';

// ─── Firebase Background Message Handler ───────────────────────────────────
setBackgroundMessageHandler(getMessaging(), async remoteMessage => {
  try {
    await notifee.createChannel({ id: 'reminders', name: 'Reminders', importance: AndroidImportance.HIGH });
    
    const t = remoteMessage.notification?.title || remoteMessage.data?.title || '🔔 Reminder';
    const b = remoteMessage.notification?.body  || remoteMessage.data?.message || remoteMessage.data?.body || 'Check your AI Reminder app for updates.';

    await notifee.displayNotification({
      id: `push-${Date.now()}`,
      title: `<span style="color: #6366F1; font-weight: bold;">${t}</span>`,
      body: b,
      data: remoteMessage.data || {},
      android: {
        channelId: 'reminders',
        importance: AndroidImportance.HIGH,
        color: '#6366F1',
        smallIcon: 'ic_launcher',
        // Attractive BIGTEXT style for longer bodies
        style: {
          type: AndroidStyle.BIGTEXT,
          text: b,
          title: t,
        },
        pressAction: { id: 'default', launchActivity: 'default' },
      },
    });
  } catch (err) {
    console.warn('Silent Background Notif Error:', err);
  }
});

// ─── Notifee background event (notification press when app is killed/bg) ───
notifee.onBackgroundEvent(async ({ type, detail }) => {
  if (type === EventType.PRESS) {
    global.pendingNotifPress = detail.notification?.data || null;
  }
  if (type === EventType.ACTION_PRESS && detail.pressAction?.id === 'dismiss') {
    await notifee.cancelNotification(detail.notification.id);
  }
});

// ─── Background Fetch headless task (checks due notifications) ─────────────
const BackgroundFetchTask = async (event) => {
  const taskId = event.taskId;
  try {
    const user_id = await AsyncStorage.getItem('user_id');
    const token   = await AsyncStorage.getItem('token');
    if (user_id && token) {
      const res = await axios.get(
        `${BASE_URL}/notification/due/${user_id}`,
        { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 }
      );
      const due = res.data.notifications || [];

      await notifee.createChannel({ id: 'reminders', name: 'Reminders', importance: AndroidImportance.HIGH });
      await notifee.createChannel({ id: 'otp',       name: 'OTP',       importance: AndroidImportance.HIGH });

      for (const n of due) {
        const t = `🔔 ${n.notify_label || 'Reminder'}`;
        const b = n.message || '';
        await notifee.displayNotification({
          id:    `reminder-${n.id}`,
          title: `<span style="color: #6366F1; font-weight: bold;">${t}</span>`,
          body:  b,
          data: {
            reminder:     JSON.stringify(n),
            notification: JSON.stringify(n),
          },
          android: {
            channelId:   'reminders',
            importance:  AndroidImportance.HIGH,
            color:       '#6366F1',
            smallIcon:   'ic_launcher',
            style: {
              type: AndroidStyle.BIGTEXT,
              text: b,
              title: t,
            },
            pressAction: { id: 'default', launchActivity: 'default' },
            actions: [
              { title: '📋 View Details',    pressAction: { id: 'view',    launchActivity: 'default' } },
              { title: '🔕 Dismiss', pressAction: { id: 'dismiss' } },
            ],
          },
        });
      }

      if (due.length > 0) {
        await axios.post(
          `${BASE_URL}/notification/mark-notified`,
          { ids: due.map(n => n.id) },
          { headers: { Authorization: `Bearer ${token}` } }
        );
      }
    }
  } catch (err) {
    console.log('Headless task error:', err.message);
  }
  BackgroundFetch.finish(taskId);
};

BackgroundFetch.registerHeadlessTask(BackgroundFetchTask);
AppRegistry.registerComponent(appName, () => App);
