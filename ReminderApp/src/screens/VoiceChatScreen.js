import React, { useState, useEffect, useRef, useContext, useCallback } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  StatusBar, FlatList, ActivityIndicator, Alert,
  KeyboardAvoidingView, Platform, Animated, Easing, Dimensions, ScrollView, Pressable, AppState,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS } from '../theme/colors';
import { AuthContext } from '../context/AuthContext';
import {
  setupVoice, startListening, stopListening, cancelListening,
  parseVoiceToReminder, parseVoiceToFilters,
  requestMicPermission, WAKE_WORDS, CREATE_WORDS, SHOW_WORDS, destroyVoice, getVoiceLocale,
} from '../services/voiceService';
import { startWakeWord, stopWakeWord, isWakeWordActive } from '../services/wakewordService';
import { Switch } from 'react-native';
import { createReminder, getAllReminders, aiChat, deleteReminder, updateReminder, semanticSearch } from '../services/reminderService';
import { formatTime12, formatDisplayDate, getTodayISO, getCurrentTime24 } from '../utils/dateUtils';
import { useLanguage } from '../context/LanguageContext';

let Tts = null;
try { Tts = require('react-native-tts').default; } catch { Tts = null; }

const { width: SW } = Dimensions.get('window');

const MSG_TYPES = { USER: 'user', AI: 'ai', SYSTEM: 'system' };

/**
 * Voice listener modes:
 *  IDLE        – mic off, waiting for manual tap or wake word
 *  WAKE        – always-on background mic listening for wake words
 *  ACTIVE      – mic actively processing a command after wake word / manual tap
 */
const VOICE_MODE = { IDLE: 'IDLE', WAKE: 'WAKE', ACTIVE: 'ACTIVE', TEXT_INPUT: 'TEXT_INPUT' };

const createMsg = (type, text, data = null) => ({
  id: Date.now() + Math.random(),
  type, text, data,
  time: new Date(),
});

const FIELD_QUESTIONS = {
  message: 'What would you like to be reminded about?',
  date: 'On what date? (e.g. tomorrow, March 28, next Monday)',
  time: 'At what time? (e.g. 3 PM, morning, 14:00)',
  location: 'Where? (e.g. Office, Home) — or say "skip"',
  type: 'One-time or daily reminder? Say "once" or "daily"',
};
const FIELD_ORDER = ['message', 'date', 'time', 'location', 'type'];

// ─── Animated pulse ring ──────────────────────────────────────────────────────
function PulseRing({ active, color = COLORS.accent }) {
  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (active) {
      const pulse = (val, delay) =>
        Animated.loop(
          Animated.sequence([
            Animated.delay(delay),
            Animated.timing(val, { toValue: 1, duration: 1400, easing: Easing.out(Easing.ease), useNativeDriver: true }),
            Animated.timing(val, { toValue: 0, duration: 0, useNativeDriver: true }),
          ])
        );
      pulse(ring1, 0).start();
      pulse(ring2, 700).start();
    } else {
      ring1.stopAnimation(); ring1.setValue(0);
      ring2.stopAnimation(); ring2.setValue(0);
    }
  }, [active]);

  const ringStyle = (val) => ({
    position: 'absolute',
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2,
    borderColor: color,
    opacity: val.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.7, 0.3, 0] }),
    transform: [{ scale: val.interpolate({ inputRange: [0, 1], outputRange: [1, 2.2] }) }],
  });

  return (
    <>
      <Animated.View style={ringStyle(ring1)} />
      <Animated.View style={ringStyle(ring2)} />
    </>
  );
}

// ─── Sound bars ───────────────────────────────────────────────────────────────
function SoundBars({ active, color = COLORS.accent }) {
  const bars = useRef([...Array(9)].map(() => new Animated.Value(0.15))).current;

  useEffect(() => {
    if (active) {
      bars.forEach((b, i) => {
        Animated.loop(
          Animated.sequence([
            Animated.delay(i * 70),
            Animated.timing(b, { toValue: 1, duration: 280 + i * 50, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(b, { toValue: 0.15, duration: 280 + i * 50, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          ])
        ).start();
      });
    } else {
      bars.forEach(b => { b.stopAnimation(); b.setValue(0.15); });
    }
  }, [active]);

  return (
    <View style={styles.barsRow}>
      {bars.map((b, i) => (
        <Animated.View
          key={i}
          style={[styles.bar, { backgroundColor: color, transform: [{ scaleY: b }] }]}
        />
      ))}
    </View>
  );
}

// ─── Wake word indicator dot ───────────────────────────────────────────────────
function WakeDot({ active }) {
  const anim = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    if (active) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(anim, { toValue: 1, duration: 800, useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0.4, duration: 800, useNativeDriver: true }),
        ])
      ).start();
    } else {
      anim.stopAnimation();
      anim.setValue(0.4);
    }
  }, [active]);

  return (
    <Animated.View style={[styles.wakeDot, { opacity: anim, backgroundColor: active ? COLORS.accent : COLORS.border }]} />
  );
}

export default function VoiceChatScreen({ navigation, isActive }) {
  const { user } = useContext(AuthContext);
  const { lang } = useLanguage();

  const [messages, setMessages] = useState([
    createMsg(MSG_TYPES.SYSTEM, 'Hi there! How can I help you today?'),
  ]);
  const [input, setInput] = useState('');
  const [voiceMode, setVoiceMode] = useState(VOICE_MODE.IDLE);
  const [partial, setPartial] = useState('');
  const [thinking, setThinking] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);

  const pendingContextRef = useRef(null);
  const pendingFieldRef = useRef(null);
  const [pendingContext, _setPendingContext] = useState(null);
  const [pendingField, _setPendingField] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);
  const setPendingContext = (v) => { pendingContextRef.current = v; _setPendingContext(v); };
  const setPendingField = (v) => { pendingFieldRef.current = v; _setPendingField(v); };

  const listRef = useRef(null);
  const lastPartialRef = useRef('');
  const isMounted = useRef(true);
  const voiceModeRef = useRef(VOICE_MODE.IDLE);

  const setVoiceModeAll = (mode) => {
    voiceModeRef.current = mode;
    setVoiceMode(mode);
  };

  const [bgListening, setBgListening] = useState(false);
  const [modelError, setModelError] = useState(false);

  const toggleBgListening = async (val) => {
    try {
      if (val) {
        await startWakeWord((text) => {
          // Detection handled by service for app launch
        });
      } else {
        await stopWakeWord();
      }
      setBgListening(isWakeWordActive());
    } catch (err) {
      console.log('Toggle Error:', err.message);
      if (err.message.includes('InferenceSession')) {
        setModelError(true);
      }
      setBgListening(false);
    }
  };

  useEffect(() => {
    setBgListening(isWakeWordActive());
  }, []);
  useEffect(() => {
    if (!Tts) { setTtsEnabled(false); return; }
    try {
      Tts.setDefaultLanguage(getVoiceLocale(lang));
      Tts.setDefaultRate(0.5);
      Tts.setDefaultPitch(1.0);
    } catch { setTtsEnabled(false); }
    return () => { isMounted.current = false; };
  }, [lang]);

  // ── Focus: init only without auto-listening ───────────────────────────────
  useFocusEffect(
    useCallback(() => {
      try { Tts?.stop(); } catch { }

      setupVoice(
        // onResult: final transcript
        async (text) => {
          setPartial('');
          lastPartialRef.current = '';

          const currentMode = voiceModeRef.current;

          if (currentMode === VOICE_MODE.TEXT_INPUT) {
            setInput(prev => (prev ? prev + ' ' : '') + text);
            setVoiceModeAll(VOICE_MODE.IDLE);
            return;
          }

          if (currentMode === VOICE_MODE.ACTIVE) {
            setVoiceModeAll(VOICE_MODE.IDLE);
            handleUserMessage(text);
            return;
          }
        },

        // onError — log only, never show technical errors to the user
        (err) => {
          setPartial('');
          lastPartialRef.current = '';
          setVoiceModeAll(VOICE_MODE.IDLE);
          if (err) {
            console.log('Voice engine error (hidden from user):', err);
          }
        },

        // onPartial — simple partial capture for Push-to-Talk
        (ptext) => {
          setPartial(ptext);
          lastPartialRef.current = ptext;
        }
      );

      const appStateSub = AppState.addEventListener('change', async (nxt) => {
        if (nxt.match(/inactive|background/)) {
          stopListening().catch(() => {});
          try { await destroyVoice(); } catch {}
          setVoiceModeAll(VOICE_MODE.IDLE);
          setPartial('');
        }
      });

      return () => {
        appStateSub.remove();
        stopListening().catch(() => { });
        destroyVoice();
        try { Tts?.stop(); } catch { }
        setVoiceModeAll(VOICE_MODE.IDLE);
        setPartial('');
      };
    }, [])
  );


  // ── TTS ───────────────────────────────────────────────────────────────────
  const getLocale = (l) => {
    const low = (l || '').toLowerCase();
    if (low.includes('tamil')) return 'ta-IN';
    if (low.includes('hindi')) return 'hi-IN';
    if (low.includes('telugu')) return 'te-IN';
    if (low.includes('kannada')) return 'kn-IN';
    if (low.includes('malayalam')) return 'ml-IN';
    return 'en-US';
  };

  const speakText = (text, langHint) => {
    if (!ttsEnabled || !Tts) return;
    try {
      const clean = text.replace(/[•→←✅⚠️🔔📍]/g, '').trim();
      if (clean.length > 0 && clean.length < 1000) {
        if (langHint) Tts.setDefaultLanguage(getLocale(langHint));
        Tts.speak(clean);
      }
    } catch { }
  };

  // ── Message helpers ───────────────────────────────────────────────────────
  const addMsg = (type, text, data = null) => {
    if (!isMounted.current) return;
    setMessages(prev => [...prev, createMsg(type, text, data)]);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 150);
    if (type === MSG_TYPES.AI) speakText(text, data?.detected_language || data?.reminder?.detected_language);
  };

  const saveReminder = async (parsed) => {
    try {
      // ── Clean the time string for the backend ──
      let sendTime = parsed.time || '';
      if (sendTime && !/^\d{2}:\d{2}:\d{2}$/.test(sendTime)) {
        // Strip common natural padding like "at", "around", ":" etc.
        sendTime = sendTime.toLowerCase().replace(/\bat\s+|around\s+|by\s+/g, '').trim();
      }

      await createReminder({
        user_id: user.id,
        message: parsed.message,
        reminder_date: parsed.date || '',
        end_date: parsed.end_date || null,
        reminder_time: sendTime,
        location: parsed.location || 'Home',
        category: parsed.category || 'Personal',
        reminder_type: parsed.type?.toUpperCase() === 'DAILY' ? 'DAILY' : 'ONCE',
        language: lang,
      });
      addMsg(MSG_TYPES.AI,
        `✅ ${parsed.category || 'Personal'} reminder saved!\n\n📝 "${parsed.message}"\n📅 ${parsed.date || 'Auto-set'}  ·  ⏰ ${formatTime12(parsed.time) || '07:00 AM'}\n📍 ${parsed.location || 'Home'}  ·  ${(parsed.type || 'ONCE') === 'DAILY' ? '🔁 Daily' : '🔂 Once'}\n\n🔔 You will be notified at the scheduled time.`,
        { type: 'created', reminder: parsed }
      );
    } catch (err) {
      console.error('saveReminder error:', err?.message);
      addMsg(MSG_TYPES.AI,
        'I couldn\'t save that reminder right now. Please try again in a moment.'
      );
    }
  };

  // ── Core intent router ────────────────────────────────────────────────────
  const handleUserMessage = async (text) => {
    if (!text?.trim()) return;
    addMsg(MSG_TYPES.USER, text);
    setThinking(true);

    try {
      const lower = text.toLowerCase().trim();
      
      // ── Language Overlays for Voice ──────────────────────────────────────
      const isTamil = /^[^\w]*[\u0B80-\u0BFF]/.test(text);
      const isHindi = /^[^\w]*[\u0900-\u097F]/.test(text);
      const autoLangHint = isTamil ? 'Tamil' : isHindi ? 'Hindi' : null;
      const pCtx = pendingContextRef.current;
      const pField = pendingFieldRef.current;

      // ── Cancel flow ─────────────────────────────────────────────────────
      if (/\b(cancel|stop|nevermind|forget it)\b/.test(lower)) {
        setPendingContext(null);
        setPendingField(null);
        addMsg(MSG_TYPES.AI, 'Cancelled. What else can I help you with?');
        return;
      }

      // ── Field-by-field collection in progress ───────────────────────────
      if (pCtx && pField) {
        const updated = { ...pCtx };
        if (pField === 'message') {
          updated.message = text;
        } else if (pField === 'date') {
          const p = await parseVoiceToReminder(`remind me ${text}`, getTodayISO(), getCurrentTime24(), lang);
          updated.date = p?.date || text;
        } else if (pField === 'time') {
          const p = await parseVoiceToReminder(`remind me at ${text}`, getTodayISO(), getCurrentTime24(), lang);
          let val = p?.time || text;
          // Client-side normalization fallback: "5 PM" -> "17:00:00"
          if (val && !/^\d{2}:\d{2}:\d{2}$/.test(val)) {
            const m = val.toLowerCase().match(/\b(1[0-2]|[1-9])([:.)][0-5][0-9])?(\.)?\s*(am|pm)/);
            if (m) {
              let h = parseInt(m[1]);
              const mm = (m[2] || '00').replace(/[:.)]/g, '');
              const isPM = m[4].includes('p');
              if (isPM && h !== 12) h += 12;
              if (!isPM && h === 12) h = 0;
              val = `${String(h).padStart(2, '0')}:${mm}:00`;
            }
          }
          updated.time = val;
        } else if (pField === 'location') {
          updated.location = (lower === 'skip' || lower === 'no') ? 'Home' : text;
        } else if (pField === 'type') {
          updated.type = (lower.includes('daily') || lower.includes('every')) ? 'DAILY' : 'ONCE';
        }

        const currentIdx = FIELD_ORDER.indexOf(pField);
        let nextField = null;
        for (let i = currentIdx + 1; i < FIELD_ORDER.length; i++) {
          const field = FIELD_ORDER[i];
          if (!updated[field]) {
            // "time", "location", "type" are now optional. 
            // We only MANDATE "message" and "date".
            if (field === 'date') { nextField = field; break; }
            // If they are missing other fields, we just continue checking or save.
          }
        }

        if (nextField) {
          setPendingContext(updated);
          setPendingField(nextField);
          addMsg(MSG_TYPES.AI, FIELD_QUESTIONS[nextField]);
        } else {
          await saveReminder(updated);
          setPendingContext(null);
          setPendingField(null);
        }
        return;
      }

      // ── Clean the command text ────────────
      // No more wake word stripping needed.
      const commandText = text;
      const commandLower = commandText.toLowerCase().trim();

      // ── "Show me" / "Show my" → list/filter reminders ──────────────────
      const isShowIntent =
        /^show\s+(me|my)\b/i.test(commandLower) ||
        /\b(show|list|find|display)\b.*\b(reminder|task|schedule)\b/i.test(commandLower) ||
        SHOW_WORDS.some(w => commandLower.startsWith(w));

      if (isShowIntent) {
        const semanticRes = await semanticSearch(user.id, commandText);
        const matchingIds = semanticRes.data?.matching_ids || [];
        const res = await getAllReminders(user.id);
        const all = [
          ...(res.data.reminders?.today || []),
          ...(res.data.reminders?.upcoming || []),
          ...(res.data.reminders?.past || []),
          ...(res.data.reminders?.closed || []),
        ];

        let filtered = all.filter(r => matchingIds.includes(r.id));

        if (filtered.length === 0) {
          addMsg(MSG_TYPES.AI, "I didn't find any reminders matching that. Try a different filter.");
        } else {
          addMsg(MSG_TYPES.AI, `Found ${filtered.length} reminder${filtered.length > 1 ? 's' : ''}:`, filtered);
        }
        return;
      }

      // ── Confirmations for Delete & Reschedule ───────────────────────────
      if (pendingAction) {
        if (/\b(yes|yeah|sure|ok|do it|confirm|ஆம்|हाँ|అవును)\b/.test(lower)) {
          if (pendingAction.type === 'DELETE') {
            await deleteReminder(pendingAction.target_id);
            addMsg(MSG_TYPES.AI, 'Deleted successfully.');
          } else if (pendingAction.type === 'UPDATE') {
            await updateReminder(pendingAction.target_id, pendingAction.updates);
            addMsg(MSG_TYPES.AI, 'Rescheduled successfully.');
          }
        } else {
          addMsg(MSG_TYPES.AI, 'Action cancelled.');
        }
        setPendingAction(null);
        return;
      }

      // ── "Remind me" → create reminder ───────────────────────────────────
      const isCreateIntent =
        /^remind\s+(me|us)\b/i.test(commandLower) ||
        /\b(remind|set|create|add|schedule)\b.*\b(reminder|alarm|task|alert)\b/i.test(commandLower) ||
        CREATE_WORDS.some(w => commandLower.startsWith(w));

      if (isCreateIntent) {
        const parsed = await parseVoiceToReminder(commandText, getTodayISO(), getCurrentTime24(), lang);

        if (!parsed || parsed.is_empty || !parsed.message) {
          setPendingContext({});
          setPendingField('message');
          addMsg(MSG_TYPES.AI, FIELD_QUESTIONS.message);
          return;
        }

        const nextField = !parsed.date ? 'date' : null;
        if (nextField) {
          setPendingContext(parsed);
          setPendingField(nextField);
          addMsg(MSG_TYPES.AI, `Got it — "${parsed.message}"\n\n${FIELD_QUESTIONS[nextField]}`);
          return;
        }

        await saveReminder(parsed);
        return;
      }

      // ── General fallback → backend chat + actions ───────────────────────
      try {
        const res = await aiChat(user.id, commandText, getTodayISO(), getCurrentTime24(), lang);
        const { reply, action } = res.data;
        
        if (action && action.type && action.target_id) {
          setPendingAction({
            type: action.type,
            target_id: action.target_id,
            updates: {
              reminder_date: action.new_date,
              reminder_time: action.new_time
            }
          });
          addMsg(MSG_TYPES.AI, reply);
          return;
        }
        
        addMsg(MSG_TYPES.AI, reply || fallbackHint());
      } catch (err) {
        console.warn('aiChat fallback error:', err);
        addMsg(MSG_TYPES.AI, 'I\'m having trouble right now. You can try:\n• "Remind me to take medicine at 8 PM"\n• "Show me my upcoming reminders"');
      }

    } catch (e) {
      console.warn('handleUserMessage outer error:', e);
      addMsg(MSG_TYPES.AI, 'Something didn\'t work as expected. Please try again.');
    } finally {
      setThinking(false);
    }
  };

  const fallbackHint = () =>
    'Try:\n• "Remind me to take medicine at 8 PM"\n• "Show me my upcoming reminders"';



  const startTextInputMic = async () => {
    try { Tts?.stop(); } catch { }
    const ok = await startListening(lang);
    if (ok) {
      setVoiceModeAll(VOICE_MODE.TEXT_INPUT);
    } else {
      Alert.alert('Permission', 'Microphone permission is required.');
    }
  };

  const releaseTextInputMic = async () => {
    await stopListening();
    // Give a tiny delay for final results callback
    setTimeout(() => {
      if (lastPartialRef.current) {
        setInput(prev => (prev ? prev + ' ' : '') + lastPartialRef.current);
        lastPartialRef.current = '';
      }
      setVoiceModeAll(VOICE_MODE.IDLE);
    }, 300);
  };

  const handleSend = () => {
    const text = input.trim();
    if (!text) return;
    setInput('');
    handleUserMessage(text);
  };

  // ── Render ────────────────────────────────────────────────────────────────
  const renderMsg = ({ item }) => {
    if (item.type === MSG_TYPES.SYSTEM) {
      return (
        <View style={styles.systemMsg}>
          <Text style={styles.systemMsgTxt}>{item.text}</Text>
        </View>
      );
    }
    const isUser = item.type === MSG_TYPES.USER;
    return (
      <View style={[styles.bubbleRow, isUser && styles.bubbleRowUser]}>
        {!isUser && (
          <View style={styles.aiAvatarWrap}>
            <Text style={styles.aiAvatarIcon}>✦</Text>
          </View>
        )}
        <View style={[styles.bubbleInner, isUser ? styles.userBubble : styles.aiBubble]}>
          <Text style={[styles.bubbleTxt, isUser && styles.userBubbleTxt]}>{item.text}</Text>
          {item.data && Array.isArray(item.data) && item.data.map(r => (
            <TouchableOpacity 
              key={r.id} 
              style={styles.reminderCard}
              onPress={() => navigation.navigate('NotifDetail', { reminder: r })}
              activeOpacity={0.7}
            >
              <View style={[styles.reminderStripe, { backgroundColor: r.closed ? COLORS.success : COLORS.accent }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.reminderMsg} numberOfLines={2}>{r.message}</Text>
                <Text style={styles.reminderMeta}>
                  {formatDisplayDate(r.reminder_date)}  ·  {formatTime12(r.reminder_time)}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  };

  const isListening = voiceMode !== VOICE_MODE.IDLE;
  const fieldIdx = FIELD_ORDER.indexOf(pendingField);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.voiceBg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="light-content" backgroundColor={COLORS.voiceBg} />

      {/* ── Header ── */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 16 }}>
          <Text style={styles.title}>Voice Assistant</Text>
          <Text style={styles.subtitle}>Powered by Groq & Llama 3</Text>
        </View>
        <View style={styles.headerRight}>
          <Text style={styles.bgLabel}>Always On</Text>
          <Switch 
            value={bgListening} 
            onValueChange={toggleBgListening}
            trackColor={{ false: '#767577', true: COLORS.primary }}
            thumbColor={bgListening ? '#f4f3f4' : '#f4f3f4'}
          />
        </View>
      </View>

      {modelError && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>⚠️ AI Models Missing. Please see Walkthrough for setup.</Text>
        </View>
      )}

      {/* ── Progress bar for field collection ── */}
      {!!pendingField && (
        <View style={styles.progressBar}>
          {FIELD_ORDER.map((f, i) => (
            <View
              key={f}
              style={[
                styles.progressSegment,
                i < fieldIdx && styles.progressSegmentDone,
                i === fieldIdx && styles.progressSegmentActive,
              ]}
            />
          ))}
        </View>
      )}

      {/* ── Messages ── */}
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={m => String(m.id)}
        renderItem={renderMsg}
        contentContainerStyle={styles.msgList}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
      />

      {/* ── Thinking ── */}
      {thinking && (
        <View style={styles.thinkingRow}>
          <ActivityIndicator size="small" color={COLORS.accent} />
          <Text style={styles.thinkingTxt}>Thinking…</Text>
        </View>
      )}
      {/* ── Live Partial Text (when dictating) ── */}
      {isListening && (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 20, marginBottom: 8 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.error, marginRight: 8 }} />
          <Text style={{ fontSize: 13, color: COLORS.voiceText, flex: 1, fontWeight: '500' }}>
            {partial || 'Listening...'}
          </Text>
        </View>
      )}

      {/* ── Text input bar ── */}
      <View style={styles.inputBar}>
        <TextInput
          style={styles.textInput}
          value={input}
          onChangeText={setInput}
          placeholder='Type "Remind me…" or "Show me…"'
          placeholderTextColor={COLORS.voicePlaceholder}
          multiline
          maxLength={500}
          returnKeyType="send"
          onSubmitEditing={handleSend}
        />
        <Pressable
          onPressIn={startTextInputMic}
          onPressOut={releaseTextInputMic}
          style={styles.textMicBtn}
        >
          <Text style={{ fontSize: 20 }}>
            {voiceMode === VOICE_MODE.TEXT_INPUT ? '🔴' : '🎙'}
          </Text>
        </Pressable>
        <TouchableOpacity
          style={[styles.sendBtn, !input.trim() && { opacity: 0.35 }]}
          onPress={handleSend}
          disabled={!input.trim()}
        >
          <Text style={styles.sendIcon}>➤</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    backgroundColor: COLORS.bgCard,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bgLabel: {
    color: COLORS.textSecond,
    fontSize: 12,
    marginRight: 8,
    fontWeight: 'bold',
  },
  errorBanner: {
    backgroundColor: '#C95B5B',
    padding: 10,
    alignItems: 'center',
  },
  errorText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    color: COLORS.primary,
  },
  backBtn: {
    width: 38, height: 38, borderRadius: 12,
    backgroundColor: COLORS.voiceCard,
    justifyContent: 'center', alignItems: 'center',
  },
  backIcon: { color: COLORS.voiceMuted, fontSize: 18, fontWeight: '700' },
  headerCenter: { flex: 1 },
  headerTitle: { fontSize: 18, fontWeight: '900', color: COLORS.voiceText, letterSpacing: -0.3 },
  headerStatus: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  wakeDot: { width: 7, height: 7, borderRadius: 3.5 },
  statusTxt: { fontSize: 11, color: COLORS.voiceMuted, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  ttsBtn: {
    width: 38, height: 38, borderRadius: 12,
    backgroundColor: COLORS.voiceCard,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: COLORS.voiceBorder,
  },
  ttsBtnOn: { borderColor: COLORS.accent, backgroundColor: COLORS.accentDim },
  ttsBtnTxt: { fontSize: 16 },

  progressBar: {
    flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 8,
    gap: 4, backgroundColor: COLORS.voiceBg,
  },
  progressSegment: { flex: 1, height: 3, borderRadius: 2, backgroundColor: COLORS.voiceCard },
  progressSegmentDone: { backgroundColor: COLORS.success },
  progressSegmentActive: { backgroundColor: COLORS.accent },

  msgList: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, flexGrow: 1 },

  systemMsg: {
    backgroundColor: COLORS.voiceCard,
    borderRadius: 16, padding: 14, marginBottom: 14,
    borderLeftWidth: 3, borderLeftColor: COLORS.accent,
  },
  systemMsgTxt: { fontSize: 13, color: COLORS.voiceMuted, lineHeight: 20 },

  bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginBottom: 10 },
  bubbleRowUser: { justifyContent: 'flex-end' },

  aiAvatarWrap: {
    width: 28, height: 28, borderRadius: 9,
    backgroundColor: COLORS.accentDim,
    borderWidth: 1, borderColor: COLORS.accent,
    justifyContent: 'center', alignItems: 'center', marginBottom: 2,
  },
  aiAvatarIcon: { fontSize: 13, color: COLORS.accent },

  bubbleInner: { maxWidth: '78%', borderRadius: 18, padding: 12 },
  aiBubble: {
    backgroundColor: COLORS.voiceCard,
    borderBottomLeftRadius: 4,
    borderWidth: 1, borderColor: COLORS.voiceBorder,
  },
  userBubble: {
    backgroundColor: COLORS.accentDim,
    borderBottomRightRadius: 4,
    borderWidth: 1, borderColor: COLORS.accent + '40',
  },
  bubbleTxt: { fontSize: 14, color: COLORS.voiceSubtext, lineHeight: 21 },
  userBubbleTxt: { color: COLORS.accent },

  reminderCard: {
    flexDirection: 'row', backgroundColor: COLORS.voiceBg,
    borderRadius: 10, padding: 10, marginTop: 8,
    gap: 10, alignItems: 'center',
  },
  reminderStripe: { width: 3, height: 36, borderRadius: 2 },
  reminderMsg: { fontSize: 13, fontWeight: '700', color: COLORS.voiceText, marginBottom: 3 },
  reminderMeta: { fontSize: 11, color: COLORS.voiceMuted, fontWeight: '600' },

  thinkingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingBottom: 6 },
  thinkingTxt: { fontSize: 12, color: COLORS.voiceMuted, fontWeight: '600' },

  micHero: {
    alignItems: 'center', paddingTop: 16, paddingBottom: 12,
    backgroundColor: COLORS.voiceBg,
    borderTopWidth: 1, borderColor: COLORS.voiceBorder,
  },
  barsRow: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 28, marginBottom: 8 },
  bar: { width: 3, height: 20, borderRadius: 2 },
  partialTxt: {
    fontSize: 12, color: COLORS.accent, fontStyle: 'italic',
    textAlign: 'center', paddingHorizontal: 30,
    minHeight: 34, lineHeight: 18, marginBottom: 10,
  },
  micCenter: { justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  micBtn: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: COLORS.accent,
    justifyContent: 'center', alignItems: 'center',
    elevation: 8,
    shadowColor: COLORS.accent, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 8,
  },
  micBtnIcon: { fontSize: 28 },
  micHint: { fontSize: 11, color: COLORS.voiceMuted, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase' },

  listeningOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10, 10, 18, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
    padding: 30,
  },
  listeningTitle: { fontSize: 24, fontWeight: '800', color: COLORS.accent, marginBottom: 20, letterSpacing: 0.5 },
  listeningPartial: { fontSize: 22, color: '#fff', textAlign: 'center', minHeight: 90, lineHeight: 30, fontWeight: '500' },
  micCenterActive: { width: 120, height: 120, justifyContent: 'center', alignItems: 'center', marginVertical: 40 },
  micBtnStop: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: '#EF4444',
    justifyContent: 'center', alignItems: 'center',
    elevation: 10,
    shadowColor: '#EF4444', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.5, shadowRadius: 8,
  },
  listeningHint: { fontSize: 13, color: '#aaa', fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },

  quickActions: {
    backgroundColor: COLORS.voiceBg,
    paddingVertical: 10,
    borderTopWidth: 1, borderColor: COLORS.voiceBorder,
  },
  quickActionsRow: {
    paddingHorizontal: 14, gap: 10,
  },
  quickChip: {
    backgroundColor: COLORS.voiceCard,
    borderWidth: 1, borderColor: COLORS.voiceBorder,
    borderRadius: 16, paddingHorizontal: 16, paddingVertical: 10,
  },
  quickChipTxt: {
    fontSize: 13, color: COLORS.voiceText, fontWeight: '600',
  },

  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    paddingBottom: Platform.OS === 'ios' ? 24 : 12,
    backgroundColor: COLORS.voiceCard,
    borderTopWidth: 1,
    borderTopColor: COLORS.voiceBorder,
  },
  textInput: {
    flex: 1,
    backgroundColor: COLORS.voiceBg,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    color: COLORS.voiceText,
    maxHeight: 100,
  },
  textMicBtn: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  sendBtn: {
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: COLORS.accentDim,
    borderWidth: 1, borderColor: COLORS.accent,
    justifyContent: 'center', alignItems: 'center',
  },
  sendIcon: { fontSize: 16, color: COLORS.accent, fontWeight: '900' },
});