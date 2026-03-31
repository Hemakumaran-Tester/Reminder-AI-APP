import Voice from '@react-native-voice/voice';
import { PermissionsAndroid, Platform } from 'react-native';

// Supported wake words across languages
export const WAKE_WORDS = [
  'hey reminder',
  'hey remind',
  'hello reminder',
  'ஹே ரிமைண்டர்',     // Tamil
  'हे रिमाइंडर',      // Hindi
  'హే రిమైండర్',      // Telugu
];

export const CREATE_WORDS = [
  'remind me', 'reminder', 'create', 'add', 'set',
  'schedule', 'book', 'alert me',
  'ரிமைண்ட்', 'याद दिलाओ', 'గుర్తు',
  'நினைவூட்டு', 'सेट करो',
];

export const SHOW_WORDS = [
  'show', 'list', 'filter', 'find', 'get',
  'what', 'display', 'fetch', 'upcoming',
  'காட்டு', 'दिखाओ', 'చూపించు',
  'எனது', 'मेरे', 'నా',
];

export const requestMicPermission = async () => {
  if (Platform.OS !== 'android') return true;
  try {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      {
        title: 'Microphone Permission',
        message: 'AI Reminder needs microphone access for voice commands.',
        buttonPositiveText: 'Allow',
      }
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch { return false; }
};

export const requestLocationPermission = async () => {
  if (Platform.OS !== 'android') return true;
  try {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      {
        title: 'Location Permission',
        message: 'AI Reminder uses your location for smart alerts.',
        buttonPositiveText: 'Allow',
      }
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch { return false; }
};

export const getCurrentLocation = () => new Promise((resolve) => {
  if (!global.navigator?.geolocation) { resolve(null); return; }
  global.navigator.geolocation.getCurrentPosition(
    (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
    () => resolve(null),
    { timeout: 10000, maximumAge: 60000 }
  );
});

// Map app language codes to speech recognition locales
const LANG_LOCALE_MAP = {
  en: 'en-IN',
  ta: 'ta-IN',
  tanglish: 'en-IN',
  hi: 'hi-IN',
  hinglish: 'en-IN',
};

export const getVoiceLocale = (langCode) => LANG_LOCALE_MAP[langCode] || 'en-IN';

export const parseVoiceToReminder = async (text, localDateStr, localTimeStr, language = 'en') => {
  const API = require('./api').default;
  const res = await API.post('/reminder/parse', { text, localDateStr, localTimeStr, language });
  return res.data;
};

export const parseVoiceToFilters = async (text, localDateStr) => {
  const API = require('./api').default;
  const res = await API.post('/reminder/parse-filter', { text, localDateStr });
  return res.data;
};

export const setupVoice = (onResult, onError, onPartial) => {
  Voice.onSpeechResults = (e) => {
    const text = e.value?.[0] || '';
    if (text) onResult(text);
  };
  Voice.onSpeechError = (e) => {
    const msg = String(e.error?.message || e.error || '');
    // Suppress all common non-critical errors — they are normal voice engine lifecycle events
    const ignorable = [
      'No match', '7/', 'Recognition', 'Busy', 'Cancelled',
      'Client side error', 'Network', 'Timeout', 'Insufficient',
      'not available', 'ERROR_AUDIO', 'ERROR_CLIENT',
      'ERROR_RECOGNIZER', 'ERROR_NETWORK', 'ERROR_SERVER',
    ];
    const isIgnorable = ignorable.some(pat => msg.includes(pat));
    if (!isIgnorable && msg.length > 0) {
      onError(msg);
    }
  };
  Voice.onSpeechPartialResults = (e) => {
    if (onPartial) onPartial(e.value?.[0] || '');
  };
};

export const startListening = async (langCode = 'en') => {
  try {
    const ok = await requestMicPermission();
    if (!ok) return false;
    
    // Check if already recognizing to prevent engine crash
    const isRec = await Voice.isRecognizing();
    if (isRec) {
      await Voice.stop();
      // Brief delay for the native engine tear-down
      await new Promise(r => setTimeout(r, 250));
    }

    const locale = getVoiceLocale(langCode);
    console.log(`🎙 Voice starting with locale: ${locale} (lang: ${langCode})`);
    await Voice.start(locale);
    return true;
  } catch (err) {
    console.log('startListening error:', err.message);
    return false;
  }
};

export const stopListening = async () => {
  try { await Voice.stop(); } catch { }
};

export const cancelListening = async () => {
  try { await Voice.cancel(); } catch { }
};

export const destroyVoice = () => {
  try { Voice.destroy().then(() => Voice.removeAllListeners()); } catch { }
};
