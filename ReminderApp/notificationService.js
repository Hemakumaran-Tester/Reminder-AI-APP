import { NativeModules, Platform } from 'react-native';
import BackgroundFetch from 'react-native-background-fetch';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getNotifications } from './api';

export const configurePushNotifications = () => {
  console.log('Notifications configured');
};

export const showLocalNotification = (title, message) => {
  console.log(`NOTIFY: ${title} - ${message}`);
};

export const startBackgroundNotificationPoll = () => {
  BackgroundFetch.configure(
    {
      minimumFetchInterval: 1,
      stopOnTerminate: false,
      startOnBoot: true,
      enableHeadless: true,
    },
    async (taskId) => {
      try {
        const user_id = await AsyncStorage.getItem('user_id');
        if (!user_id) { BackgroundFetch.finish(taskId); return; }

        const now   = new Date();
        const today = now.toISOString().split('T')[0];

        const res     = await getNotifications(user_id, { is_notified: false, date: today });
        const pending = res.data.notifications || [];

        for (const n of pending) {
          const notifTime = new Date(`${n.notification_date}T${n.notification_time}`);
          const diffMs    = notifTime.getTime() - now.getTime();
          if (diffMs >= -60000 && diffMs <= 60000) {
            showLocalNotification(n.notify_label || 'Reminder', n.message);
          }
        }
      } catch (err) {
        console.log('Background poll error:', err.message);
      }
      BackgroundFetch.finish(taskId);
    },
    (taskId) => {
      BackgroundFetch.finish(taskId);
    }
  );
};
