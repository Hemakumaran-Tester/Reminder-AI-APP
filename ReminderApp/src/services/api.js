import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASE_URL } from '../config/constants';

const API = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
});

API.interceptors.request.use(async (config) => {
  try {
    const token = await AsyncStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch (e) {
    console.log('Token error:', e);
  }
  return config;
});

// Named exports used by voiceService and other modules
export const parseReminderText = (text, localDateStr, localTimeStr, language = 'en') => API.post('/reminder/parse', { text, localDateStr, localTimeStr, language });
export const parseFilterText = (text, localDateStr) => API.post('/reminder/parse-filter', { text, localDateStr });
export const semanticSearchText = (userId, searchQuery) => API.post('/reminder/semantic-search', { user_id: userId, search_query: searchQuery });
export const getNotifications = (userId, params) => API.get(`/notification/all/${userId}`, { params });

// Reminder CRUD
export const createReminder = (data) => API.post('/reminder/create', data);
export const updateReminder = (id, data) => API.put(`/reminder/${id}`, data);
export const deleteReminder = (id) => API.delete(`/reminder/${id}`);
export const checkConflict = (data) => API.post('/reminder/check-conflict', data);
export const getSuggestedTime = (userId) => API.get(`/reminder/suggested-time/${userId}`);

// AI endpoints
export const getSuggestion = (text, date, time, location, language = 'en') => API.post('/reminder/suggest', { text, date, time, location, language });
export const aiChat = (userId, message, localDateStr, localTimeStr, language = 'en') => API.post('/reminder/chat', { user_id: userId, message, localDateStr, localTimeStr, language });

export default API;