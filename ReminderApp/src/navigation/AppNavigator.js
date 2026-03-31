import React, { useContext, useRef, useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { View, ActivityIndicator } from 'react-native';
import { COLORS } from '../theme/colors';

import LoginScreen          from '../screens/LoginScreen';
import OTPScreen            from '../screens/OTPScreen';
import CreateReminderScreen from '../screens/CreateReminderScreen';
import NotifDetailScreen    from '../screens/NotifDetailScreen';
import PermissionScreen     from '../screens/PermissionScreen';
import MainTabs             from './MainTabs';

import { AuthContext } from '../context/AuthContext';

const Stack = createNativeStackNavigator();

export default function AppNavigator() {
  const { user, loading } = useContext(AuthContext);
  const navigationRef     = useRef(null);
  const wakeStarted       = useRef(false);

  // Removed background continuous mic polling to respect privacy & save battery
  useEffect(() => {}, [user]);

  // Handle notification deep-link press
  useEffect(() => {
    const interval = setInterval(() => {
      if (global.pendingNotifPress && navigationRef.current && user) {
        const data = global.pendingNotifPress;
        global.pendingNotifPress = null;
        
        try {
          if (data.type === 'REMINDER_ALERT' || data.reminderId) {
            const rid = data.reminderId || data.id;
            navigationRef.current.navigate('NotifDetail', { 
              reminder: { id: parseInt(rid) }, 
              preloadedContext: data.aiContext || null 
            });
          } else {
            // Enhanced parsing with fallbacks
            let reminder = null;
            let notification = null;

            try {
              if (data.reminder) {
                reminder = typeof data.reminder === 'string' ? JSON.parse(data.reminder) : data.reminder;
              }
              if (data.notification) {
                notification = typeof data.notification === 'string' ? JSON.parse(data.notification) : data.notification;
              }
            } catch (e) { console.log('Parsing error:', e); }

            if (reminder || notification) {
              navigationRef.current.navigate('NotifDetail', { reminder, notification });
            }
          }
        } catch (err) {
          console.log('Notif Navigation Error:', err);
        }
      }
    }, 600);
    return () => clearInterval(interval);
  }, [user]);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg }}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      >
        {!user ? (
          <Stack.Group screenOptions={{ animation: 'fade' }}>
            <Stack.Screen name="Permission"  component={PermissionScreen} />
            <Stack.Screen name="Login"       component={LoginScreen}      />
            <Stack.Screen name="OTP"         component={OTPScreen}        />
          </Stack.Group>
        ) : (
          <Stack.Group>
            {/* Bottom tab container */}
            <Stack.Screen name="Home"        component={MainTabs} />
            {/* Full-screen overlays pushed above tabs */}
            <Stack.Screen
              name="Create"
              component={CreateReminderScreen}
              options={{ animation: 'slide_from_bottom' }}
            />
            <Stack.Screen 
              name="NotifDetail" 
              component={NotifDetailScreen} 
              options={{ animation: 'slide_from_right' }}
            />
          </Stack.Group>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}