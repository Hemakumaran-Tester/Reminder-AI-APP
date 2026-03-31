import notifee, { AndroidImportance } from '@notifee/react-native';
import { Platform } from 'react-native';

/**
 * Starts a persistent Foreground Service to keep the wake-word engine alive.
 */
export const startVoiceForegroundService = async () => {
  if (Platform.OS !== 'android') return;

  try {
    const channelId = await notifee.createChannel({
      id: 'voice-assistant-active',
      name: 'Assistant Active',
      importance: AndroidImportance.HIGH,
    });

    await notifee.displayNotification({
      id: 'background-listener',
      title: '🔊 AI Assistant is Ready',
      body: 'Listening for "Hey Reminder"...',
      android: {
        channelId,
        asForegroundService: true,
        color: '#E07B4C',
        smallIcon: 'ic_launcher',
        // This ensures the notification is permanent and the service stays alive
        ongoing: true,
        pressAction: { id: 'default', launchActivity: 'default' },
      },
    });
    console.log('✅ Foreground service started.');
  } catch (err) {
    console.error('Failed to start foreground service:', err.message);
  }
};

/**
 * Stops the foreground service.
 */
export const stopVoiceForegroundService = async () => {
  if (Platform.OS !== 'android') return;
  try {
    await notifee.stopForegroundService();
    console.log('🛑 Foreground service stopped.');
  } catch (err) {
    console.error('Failed to stop foreground service:', err.message);
  }
};