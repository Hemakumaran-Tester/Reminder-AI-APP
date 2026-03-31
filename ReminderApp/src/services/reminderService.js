import API from './api';

export const getAllReminders = (userId) =>
  API.get(`/reminder/all/${userId}`);

export const createReminder = (data) =>
  API.post('/reminder/create', data);

export const updateReminder = (id, data) =>
  API.put(`/reminder/${id}`, data);

export const deleteReminder = (id) =>
  API.delete(`/reminder/${id}`);

export const parseReminder = (text) =>
  API.post('/reminder/parse', { text });

export const parseFilter = (text, localDateStr) =>
  API.post('/reminder/parse-filter', { text, localDateStr });

export const semanticSearch = (userId, searchQuery) =>
  API.post('/reminder/semantic-search', { user_id: userId, search_query: searchQuery });

export const aiChat = (userId, message, language = 'en') =>
  API.post('/reminder/chat', { user_id: userId, message, language });