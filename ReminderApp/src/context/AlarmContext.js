import React, { createContext, useState, useEffect, useCallback, useRef } from 'react';
import Tts from 'react-native-tts';
import { AppState, Platform } from 'react-native';

export const AlarmContext = createContext();

export const AlarmProvider = ({ children }) => {
  const [activeAlarm, setActiveAlarm] = useState(null);
  const intervalRef = useRef(null);

  const stopAlarm = useCallback(() => {
    setActiveAlarm(null);
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    Tts.stop();
  }, []);

  const startAlarm = useCallback((reminder) => {
    setActiveAlarm(reminder);
  }, []);

  useEffect(() => {
    if (!activeAlarm) return;

    const playAlert = () => {
      Tts.stop();
      // Increase volume or repeat for prominence
      Tts.speak(`Attention! Reminder: ${activeAlarm.message}. Please acknowledge.`);
    };

    // Initial play
    playAlert();
    
    // Set interval to repeat every 8 seconds for persistence
    intervalRef.current = setInterval(playAlert, 8000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [activeAlarm]);

  return (
    <AlarmContext.Provider value={{ activeAlarm, setActiveAlarm, startAlarm, stopAlarm }}>
      {children}
    </AlarmContext.Provider>
  );
};
