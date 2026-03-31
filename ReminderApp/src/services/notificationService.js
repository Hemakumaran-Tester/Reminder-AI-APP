import notifee, { AndroidImportance, AndroidStyle } from '@notifee/react-native';

export const initNotifications = async () => {
  try {
    const permission = await notifee.requestPermission();
    if (permission.authorizationStatus < 1) {
      console.log('User denied notification permissions');
    }

    // Reminders channel
    await notifee.createChannel({
      id:         'reminders',
      name:       'Reminders',
      importance: AndroidImportance.HIGH,
      sound:      'default',
      vibration:  true,
    });

    // OTP channel
    await notifee.createChannel({
      id:         'otp',
      name:       'OTP Verification',
      importance: AndroidImportance.HIGH,
      sound:      'default',
    });
  } catch (err) {
    console.error('initNotifications Error:', err);
  }
};

export const showReminder = async (title, body, data = {}) => {
  const t = title || '🔔 Reminder';
  const b = body || 'Check your AI Reminder app.';

  await notifee.displayNotification({
    id:    `reminder-${Date.now()}`,
    title: `<span style="color: #6366F1; font-weight: bold;">${t}</span>`,
    body:  b,
    data,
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
};

export const showOTPNotification = async (otp) => {
  const title = '🔐 Secure Login OTP';
  const body = `Your AI Reminder verification code is <b>${otp}</b>. Please use this to complete your login.`;

  await notifee.displayNotification({
    id:    'otp-notification',
    title: `<span style="color: #10B981; font-weight: bold;">${title}</span>`,
    body:  body,
    android: {
      channelId:   'otp',
      importance:  AndroidImportance.HIGH,
      color:       '#10B981',
      smallIcon:   'ic_launcher',
      style: {
        type: 0, // BIGTEXT
        text: body,
        title: title,
      },
      pressAction: { id: 'default' },
    },
  });
};