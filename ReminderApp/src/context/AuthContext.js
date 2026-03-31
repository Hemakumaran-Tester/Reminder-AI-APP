import React, { createContext, useState, useEffect, useContext } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import BackgroundFetch from 'react-native-background-fetch';
import { getMessaging, requestPermission, getToken } from '@react-native-firebase/messaging';
import { PermissionsAndroid, Platform, Alert } from 'react-native';
import { verifyToken, updateFcmToken, clearFcmToken } from '../services/authService';

export const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user,    setUser]    = useState(null);
  const [loading, setLoading] = useState(true);

  const configureBackgroundFetch = () => {
    BackgroundFetch.configure(
      {
        minimumFetchInterval: 15,   // minutes
        stopOnTerminate:      false,
        startOnBoot:          true,
        enableHeadless:       true,
        forceAlarmManager:    false,
        requiredNetworkType:  BackgroundFetch.NETWORK_TYPE_ANY,
      },
      async (taskId) => { BackgroundFetch.finish(taskId); },
      (taskId) => { BackgroundFetch.finish(taskId); }
    );
  };

  const syncFcmToken = async () => {
    try {
      const messaging = getMessaging();
      await requestPermission(messaging);
      const token = await getToken(messaging);
      
      if (token) {
        console.log('FCM Token Syncing...');
        await updateFcmToken(token);
        console.log('FCM Token Synced successfully');
      }
    } catch (e) {
      console.log('FCM token error:', e.message);
    }
  };

  // Permissions moved strictly to Login and VoiceChat components

  const load = async () => {
    try {
      const token = await AsyncStorage.getItem('token');
      if (token) {
        const res = await verifyToken();
        setUser(res.data.user);
        // Store user_id for background fetch headless task
        if (res.data.user?.id) {
          await AsyncStorage.setItem('user_id', String(res.data.user.id));
        }
        await syncFcmToken();
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    configureBackgroundFetch();
  }, []);

  const login = async (userData, token) => {
    try {
      await AsyncStorage.setItem('token',   token);
      await AsyncStorage.setItem('user_id', String(userData.id));
      setUser(userData);
      
      // FIRE AND FORGET: Don't block the UI transition for FCM sync
      // This prevents the "blank screen" if getToken() hangs
      syncFcmToken().catch(err => console.log('Background Sync Error:', err));
    } catch (err) {
      console.error('Login storage error:', err);
    }
  };

  const logout = async () => {
    try {
      await clearFcmToken();
    } catch (err) {
      console.log('Failed to clear FCM token on logout');
    }
    await AsyncStorage.multiRemove(['token', 'user_id']);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};