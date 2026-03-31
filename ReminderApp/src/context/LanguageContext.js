import React, { createContext, useState, useContext, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TRANSLATIONS } from '../utils/translations';

export const LanguageContext = createContext();

// Supported languages
export const LANGUAGES = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்' },
  { code: 'tanglish', label: 'Tanglish', nativeLabel: 'Tanglish' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'hinglish', label: 'Hinglish', nativeLabel: 'Hinglish' },
];

// Map language code to display name for AI prompts
export const LANG_PROMPT_MAP = {
  en: 'English',
  ta: 'Tamil',
  tanglish: 'Tanglish (Tamil written in English script)',
  hi: 'Hindi',
  hinglish: 'Hinglish (Hindi written in English script)',
};

export const LanguageProvider = ({ children }) => {
  const [lang, setLangState] = useState('en');

  useEffect(() => {
    AsyncStorage.getItem('app_lang').then(saved => {
      if (saved) setLangState(saved);
    });
  }, []);

  const setLanguage = async (code) => {
    setLangState(code);
    await AsyncStorage.setItem('app_lang', code);
  };

  const toggleLanguage = async () => {
    const codes = LANGUAGES.map(l => l.code);
    const idx = codes.indexOf(lang);
    const next = codes[(idx + 1) % codes.length];
    await setLanguage(next);
  };

  const t = (key) => {
    // Fall back to 'en' translations if current language doesn't have the key
    const langTranslations = TRANSLATIONS[lang] || TRANSLATIONS['en'];
    return langTranslations[key] || TRANSLATIONS['en'][key] || key;
  };

  return (
    <LanguageContext.Provider value={{ lang, setLanguage, toggleLanguage, t, LANGUAGES }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);
