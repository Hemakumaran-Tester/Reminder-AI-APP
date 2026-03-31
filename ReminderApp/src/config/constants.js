import { BASE_URL as ENV_BASE_URL } from '@env';

// ─── Shared App Constants ───────────────────────────────────────────────────
// Change BASE_URL in the .env file at the root of the React Native project.
// In production replace this with your actual server URL or domain.
export const BASE_URL = ENV_BASE_URL || 'http://192.168.1.67:5000/api';
