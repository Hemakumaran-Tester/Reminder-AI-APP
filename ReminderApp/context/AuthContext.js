import React, { createContext, useState, useEffect, useContext } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { verifyToken } from '../src/services/api';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user,    setUser]    = useState(null);
  const [token,   setToken]   = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkToken();
  }, []);

  const checkToken = async () => {
    try {
      const storedToken = await AsyncStorage.getItem('token');
      if (storedToken) {
        const res = await verifyToken();
        if (res.data.valid) {
          setUser(res.data.user);
          setToken(storedToken);
        } else {
          await logout();
        }
      }
    } catch {
      await logout();
    } finally {
      setLoading(false);
    }
  };

  const login = async (userData, authToken) => {
    await AsyncStorage.setItem('token',   authToken);
    await AsyncStorage.setItem('user_id', String(userData.id));
    await AsyncStorage.setItem('user',    JSON.stringify(userData));
    setUser(userData);
    setToken(authToken);
  };

  const logout = async () => {
    await AsyncStorage.multiRemove(['token', 'user_id', 'user']);
    setUser(null);
    setToken(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);