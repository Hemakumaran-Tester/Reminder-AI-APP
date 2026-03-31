import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, Alert, ActivityIndicator, StatusBar, Animated,
  Platform, Pressable, AppState,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { createReminder, updateReminder, checkConflict, parseReminderText, getSuggestion } from '../services/api';
import { DatePicker, TimePicker } from '../components/DateTimePicker';
import { safeDate, formatTime12, getDayName, getTodayISO, toLocalISO } from '../utils/dateUtils';
import { COLORS } from '../theme/colors';
import { getCurrentLocation, requestLocationPermission, startListening } from '../services/voiceService';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Voice from '@react-native-voice/voice';
import { useLanguage } from '../context/LanguageContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ── Categories ──────────────────────────────────────────────────────────────
const CATEGORIES = [
  { key: 'Health', emoji: '🏥' },
  { key: 'Finance', emoji: '💰' },
  { key: 'Work', emoji: '💼' },
  { key: 'Personal', emoji: '👤' },
  { key: 'Family', emoji: '👨‍👩‍👧' },
  { key: 'Shopping', emoji: '🛒' },
  { key: 'Travel', emoji: '✈️' },
  { key: 'Education', emoji: '📚' },
  { key: 'Fitness', emoji: '💪' },
  { key: 'Other', emoji: '📌' },
];

// ── Quick Templates ─────────────────────────────────────────────────────────
const QUICK_TEMPLATES = [
  { label: '💊 Take Medicine', message: 'Take medicine' },
  { label: '📞 Call Someone', message: 'Call' },
  { label: '🛒 Buy Groceries', message: 'Buy groceries' },
  { label: '🏋️ Exercise', message: 'Exercise workout' },
  { label: '📧 Send Email', message: 'Send email to' },
  { label: '💧 Drink Water', message: 'Drink water', type: 'DAILY' },
  { label: '📖 Study', message: 'Study session' },
  { label: '🧹 Clean House', message: 'Clean the house' },
];

const EMPTY = {
  message: '', date: null, endDate: null, time: null,
  location: '', type: 'ONCE', category: null,
};

// ── Date helpers ────────────────────────────────────────────────────────────
const getDateStr = (daysFromNow) => {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return toLocalISO(d.getFullYear(), d.getMonth(), d.getDate());
};

export default function CreateReminderScreen({ navigation, route }) {
  const { user } = useAuth();
  const { lang } = useLanguage();
  const editItem = route?.params?.editItem || route?.params?.reminder || null;
  const insets = useSafeAreaInsets();

  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [parsingAI, setParsingAI] = useState(false);
  const [conflictData, setConflictData] = useState(null);
  const [conflictRes, setConflictRes] = useState(null);
  const [userLocation, setUserLocation] = useState(null);
  const [aiSuggestion, setAiSuggestion] = useState(null);
  const [loadingSuggestion, setLoadingSuggestion] = useState(false);
  const [aiParsedFields, setAiParsedFields] = useState(null);
  const [isListening, setIsListening] = useState(false);
  const [voicePartial, setVoicePartial] = useState('');

  const debounceTimer = useRef(null);
  const partialRef = useRef('');
  const isMounted = useRef(true);
  const formMessageRef = useRef('');
  const successAnim = useRef(new Animated.Value(0)).current;

  // Track latest form message securely outside closures
  useEffect(() => {
    formMessageRef.current = form.message;
  }, [form.message]);

  useEffect(() => {
    if (editItem) {
      setForm({
        message: editItem.message || '',
        date: safeDate(editItem.reminder_date),
        endDate: safeDate(editItem.end_date) || null,
        time: editItem.reminder_time ? String(editItem.reminder_time) : null,
        location: editItem.location || '',
        type: editItem.reminder_type || 'ONCE',
        category: editItem.category || null,
      });
    }
    (async () => {
      const ok = await requestLocationPermission();
      if (!ok) return;
      const loc = await getCurrentLocation();
      if (loc && isMounted.current) setUserLocation(loc);
    })();

    return () => {
      isMounted.current = false;
      clearTimeout(debounceTimer.current);
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      Voice.onSpeechStart = () => setIsListening(true);
      Voice.onSpeechEnd = () => {
        setIsListening(false);
        setVoicePartial('');
      };
      Voice.onSpeechResults = (e) => {
        const text = e.value?.[0];
        if (text) {
          handleMessageChange((formMessageRef.current ? formMessageRef.current + ' ' : '') + text);
        }
        setIsListening(false);
        setVoicePartial('');
      };
      Voice.onSpeechPartialResults = (e) => {
        const pt = e.value?.[0] || '';
        partialRef.current = pt;
        setVoicePartial(pt);
      };
      Voice.onSpeechError = () => {
        setIsListening(false);
        setVoicePartial('');
      };

      const appStateSub = AppState.addEventListener('change', async (nxt) => {
        if (nxt.match(/inactive|background/)) {
          try { await Voice.stop(); } catch { }
          setIsListening(false);
          setVoicePartial('');
          try { await Voice.destroy(); } catch { }
        }
      });

      return () => {
        appStateSub.remove();
        Voice.destroy().then(Voice.removeAllListeners);
      };
    }, [])
  );

  const startVoice = async () => {
    partialRef.current = '';
    setVoicePartial('');
    const ok = await startListening(lang);
    if (!ok) Alert.alert('Permission required', 'Microphone access is needed, or engine is busy.');
  };

  const releaseVoice = async () => {
    try { await Voice.stop(); } catch { }
    // Give a small delay for final results callback to fire
    setTimeout(() => {
      if (partialRef.current) {
        handleMessageChange((formMessageRef.current ? formMessageRef.current + ' ' : '') + partialRef.current);
        partialRef.current = '';
      }
      setIsListening(false);
      setVoicePartial('');
    }, 300);
  };

  // ── AI auto-parse on message change ───────────────────────────────────────
  const handleMessageChange = (text) => {
    setForm(f => ({ ...f, message: text }));
    if (text.length < 10) return;

    clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(async () => {
      if (!isMounted.current) return;
      setParsingAI(true);
      try {
        const res = await parseReminderText(text, getTodayISO(), form.time || '07:00:00', lang);
        const parsed = res.data;
        if (parsed && isMounted.current) {
          const updates = {};
          // NOTE: Do NOT overwrite user's message — only auto-fill other fields
          if (parsed.date) updates.date = parsed.date;
          if (parsed.time) updates.time = parsed.time;
          if (parsed.location) updates.location = parsed.location;
          if (parsed.type) updates.type = parsed.type;
          if (parsed.end_date) updates.endDate = parsed.end_date;

          setForm(f => ({ ...f, ...updates }));
          if (parsed.endDate) setForm(f => ({ ...f, endDate: safeDate(parsed.endDate) }));
          setAiParsedFields(parsed);
          if (parsed.category) setForm(f => ({ ...f, category: parsed.category }));

          // Auto-fetch AI suggestion
          try {
            const sugRes = await getSuggestion(text, updates.date || form.date, updates.time || form.time, updates.location || form.location, lang);
            if (sugRes.data?.suggestion && isMounted.current) {
              setAiSuggestion(sugRes.data.suggestion);
            }
          } catch { }
        }
      } catch { }
      finally {
        if (isMounted.current) setParsingAI(false);
      }
    }, 1500);
  };

  // ── AI suggestion ─────────────────────────────────────────────────────────
  const fetchAiSuggestion = async (text) => {
    if (!text || text.length < 10) return;
    setLoadingSuggestion(true);
    try {
      const res = await getSuggestion(text, form.date, form.time, form.location, lang);
      if (res.data?.suggestion && isMounted.current) {
        setAiSuggestion(res.data.suggestion);
      }
    } catch (err) {
      console.log('AI suggestion error:', err?.message);
    } finally {
      if (isMounted.current) setLoadingSuggestion(false);
    }
  };

  // ── Conflict check ────────────────────────────────────────────────────────
  const handleDateChange = async (val) => {
    setForm(f => ({ ...f, date: val }));
    setConflictData(null);
    setConflictRes(null);
    if (!val) return;
    try {
      const res = await checkConflict({
        user_id: user.id,
        date: val,
        time: form.time || '07:00:00',
        exclude_id: editItem?.id,
        language: lang,
      });
      if (res.data.conflict && isMounted.current) {
        setConflictData(res.data.conflicts);
        setConflictRes(res.data.suggested_resolution);
      }
    } catch { }
  };

  const handleTimeChange = async (val) => {
    setForm(f => ({ ...f, time: val }));
    setConflictData(null);
    setConflictRes(null);
    if (!form.date || !val) return;
    try {
      const res = await checkConflict({
        user_id: user.id,
        date: form.date,
        time: val,
        exclude_id: editItem?.id,
        language: lang,
      });
      if (res.data.conflict && isMounted.current) {
        setConflictData(res.data.conflicts);
        setConflictRes(res.data.suggested_resolution);
      }
    } catch { }
  };

  // ── Quick template apply ──────────────────────────────────────────────────
  const applyTemplate = (template) => {
    setForm(f => ({
      ...f,
      message: template.message,
      type: template.type || f.type,
    }));
    setAiSuggestion(null);
    setAiParsedFields(null);
    // Trigger AI parse for the template text
    if (template.message.length >= 10) {
      handleMessageChange(template.message);
    }
  };

  // ── Quick date preset ─────────────────────────────────────────────────────
  const applyDatePreset = (daysFromNow) => {
    const dateStr = getDateStr(daysFromNow);
    handleDateChange(dateStr);
  };

  // ── Success feedback ──────────────────────────────────────────────────────
  const showSuccess = (msg) => {
    // Toasts removed per user request
  };

  // ── Save handler ──────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!form.message.trim())
      return Alert.alert('Required', 'Please enter a reminder message');
    if (form.type === 'ONCE' && !form.date)
      return Alert.alert('Required', 'Date is required for a one-time reminder');

    let computedType = form.type;
    let computedEndDate = form.endDate;

    if (form.message.toLowerCase().includes('daily') && computedType !== 'DAILY') {
      computedType = 'DAILY';
    }

    if (computedType === 'DAILY' && !computedEndDate) {
      const d = form.date ? new Date(form.date) : new Date();
      d.setDate(d.getDate() + 30);
      computedEndDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    const dateVal = safeDate(form.date);
    const timeVal = form.time || '07:00:00';

    const getPayload = (overrideTime = null) => ({
      user_id: user.id,
      message: form.message.trim(),
      date: dateVal,
      reminder_date: dateVal,
      end_date: computedType === 'DAILY' ? safeDate(computedEndDate) : null,
      time: overrideTime || timeVal,
      reminder_time: overrideTime || timeVal,
      location: form.location.trim() || 'Home',
      type: computedType,
      reminder_type: computedType,
      category: form.category || null,
      user_lat: userLocation?.lat || null,
      user_lng: userLocation?.lng || null,
      language: lang,
    });

    const executeSave = async (overrideTime = null) => {
      setSaving(true);
      try {
        let res;
        const finalPayload = getPayload(overrideTime);
        if (editItem) {
          res = await updateReminder(editItem.id, finalPayload);
        } else {
          res = await createReminder(finalPayload);
        }

        if (res.data.weather_warning?.warning) {
          Alert.alert(
            '🌦️ Weather Alert',
            `${res.data.weather_warning.warning}\n\n💡 ${res.data.weather_warning.suggestion || ''}`
          );
        }

        showSuccess(editItem ? '✅ Reminder updated!' : '✅ Reminder created!');
        navigation?.goBack?.();
      } catch (err) {
        Alert.alert('Error', err.response?.data?.message || 'Save failed. Please try again.');
      } finally {
        if (isMounted.current) setSaving(false);
      }
    };

    if (conflictData && conflictData.length > 0) {
      if (conflictRes && conflictRes.new_time) {
        const suggTimeFormat = formatTime12(conflictRes.new_time);
        Alert.alert(
          'Time Conflict ⚠️',
          `${conflictRes.reason}\n\nWould you like to schedule it at ${suggTimeFormat} instead?`,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: `Keep ${formatTime12(timeVal)}`, onPress: () => executeSave(null) },
            { text: `Accept ${suggTimeFormat}`, onPress: () => {
                setForm(f => ({ ...f, time: conflictRes.new_time }));
                executeSave(conflictRes.new_time);
              } 
            }
          ]
        );
      } else {
        Alert.alert(
          'Time Conflict ⚠️',
          'You already have another reminder scheduled near this time. Do you want to save anyway?',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Save Anyway', onPress: () => executeSave(null) }
          ]
        );
      }
    } else {
      executeSave(null);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  const todayStr = getTodayISO();

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation?.goBack?.()}>
          <Text style={styles.backBtn}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {editItem ? '✏️ Edit Reminder' : '➕ New Reminder'}
        </Text>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Quick Templates (only for new reminders) ── */}
        {!editItem && (
          <>
            <Text style={styles.sectionLabel}>⚡ Quick Templates</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.templateScroll}
              contentContainerStyle={styles.templateRow}
            >
              {QUICK_TEMPLATES.map((t, i) => (
                <TouchableOpacity
                  key={i}
                  style={styles.templateChip}
                  onPress={() => applyTemplate(t)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.templateChipTxt}>{t.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </>
        )}

        {/* ── Message ── */}
        <View style={styles.msgLabelRow}>
          <Text style={[styles.label, { marginBottom: 0, marginTop: 0 }]}>Message *</Text>
          <TouchableOpacity
            onPress={() => fetchAiSuggestion(form.message)}
            disabled={loadingSuggestion || form.message.length < 5}
            style={styles.aiSuggestBtn}
          >
            {loadingSuggestion ? (
              <ActivityIndicator size="small" color={COLORS.accent} style={{ transform: [{ scale: 0.7 }] }} />
            ) : (
              <Text style={styles.aiSuggestBtnTxt}>{'🤖 AI Tip'}</Text>
            )}
          </TouchableOpacity>
        </View>
        <View style={styles.msgBox}>
          <View style={styles.inputRow}>
            <TextInput
              style={styles.msgInput}
              placeholder="Type reminder... AI will auto-fill date, time & location"
              placeholderTextColor={COLORS.textMuted}
              value={form.message}
              onChangeText={handleMessageChange}
              multiline
              numberOfLines={3}
            />
            <Pressable
              onPressIn={startVoice}
              onPressOut={releaseVoice}
              style={[styles.micBtn, isListening && styles.micBtnActive]}
            >
              <Icon
                name={isListening ? 'microphone' : 'microphone-outline'}
                size={24}
                color={isListening ? '#fff' : COLORS.primary}
              />
            </Pressable>
          </View>
          {/* Live voice partial text */}
          {isListening && (
            <View style={styles.voicePartialRow}>
              <View style={styles.voicePartialDot} />
              <Text style={styles.voicePartialTxt} numberOfLines={2}>
                {voicePartial || 'Listening...'}
              </Text>
            </View>
          )}
          {parsingAI && (
            <View style={styles.aiParseRow}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.aiParseTxt}>AI detecting details...</Text>
            </View>
          )}
        </View>

        {/* ── AI Suggestion Card ── */}
        {(loadingSuggestion || aiSuggestion) && (
          <View style={styles.aiSuggestionCard}>
            <View style={styles.aiSuggestionHeader}>
              <Text style={styles.aiSuggestionIcon}>🤖</Text>
              <Text style={styles.aiSuggestionTitle}>AI Suggestion</Text>
            </View>
            {loadingSuggestion ? (
              <View style={styles.aiSuggestionLoading}>
                <ActivityIndicator size="small" color={COLORS.accent} />
                <Text style={styles.aiSuggestionLoadTxt}>Analyzing your reminder...</Text>
              </View>
            ) : (
              <Text style={styles.aiSuggestionText}>{aiSuggestion}</Text>
            )}
          </View>
        )}

        {/* ── AI Parsed Fields Preview ── */}
        {aiParsedFields && !parsingAI && (
          <View style={styles.aiPreviewCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
              <Text style={styles.aiChip}>✨ Smart Info</Text>
            </View>
            <View style={styles.aiPreviewGrid}>
              {!!aiParsedFields.date && (
                <View style={styles.aiPreviewChip}>
                  <Text style={styles.aiChipEmoji}>📅</Text>
                  <Text style={styles.aiChipTxt}>{aiParsedFields.date}</Text>
                </View>
              )}
              {!!aiParsedFields.time && (
                <View style={styles.aiPreviewChip}>
                  <Text style={styles.aiChipEmoji}>⏰</Text>
                  <Text style={styles.aiChipTxt}>{formatTime12(aiParsedFields.time)}</Text>
                </View>
              )}
              {!!aiParsedFields.location && (
                <View style={styles.aiPreviewChip}>
                  <Text style={styles.aiChipEmoji}>📍</Text>
                  <Text style={styles.aiChipTxt}>{aiParsedFields.location}</Text>
                </View>
              )}
              {!!aiParsedFields.type && (
                <View style={styles.aiPreviewChip}>
                  <Text style={styles.aiChipEmoji}>{aiParsedFields.type === 'DAILY' ? '🔁' : '🔂'}</Text>
                  <Text style={styles.aiChipTxt}>{aiParsedFields.type}</Text>
                </View>
              )}
              {!!aiParsedFields.category && (
                <View style={styles.aiPreviewChip}>
                  <Text style={styles.aiChipEmoji}>🏷️</Text>
                  <Text style={styles.aiChipTxt}>{aiParsedFields.category}</Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* ── Conflict warning ── */}
        {conflictData?.length > 0 && (
          <View style={styles.conflictBox}>
            <Text style={styles.conflictTitle}>⚠️ Time conflict detected</Text>
            {conflictData.map(c => (
              <Text key={c.id} style={styles.conflictItem}>
                • {c.message} at {formatTime12(c.reminder_time)}
              </Text>
            ))}
          </View>
        )}

        {/* ── Type ── */}
        <Text style={styles.label}>Type *</Text>
        <View style={styles.typeRow}>
          {['ONCE', 'DAILY'].map(t => (
            <TouchableOpacity
              key={t}
              style={[styles.typeChip, form.type === t && styles.typeChipActive]}
              onPress={() => setForm(f => ({ ...f, type: t }))}
            >
              <Text style={[styles.typeChipTxt, form.type === t && styles.typeChipTxtActive]}>
                {t === 'ONCE' ? '🔂 Once' : '🔁 Daily'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* ── Date with Quick Presets ── */}
        <Text style={styles.label}>
          Date {form.type === 'ONCE' ? '(required)' : '(start date)'}
        </Text>
        <View style={styles.datePresetsRow}>
          <TouchableOpacity
            style={[styles.presetBtn, form.date === todayStr && styles.presetBtnActive]}
            onPress={() => applyDatePreset(0)}
          >
            <Text style={[styles.presetBtnTxt, form.date === todayStr && styles.presetBtnTxtActive]}>Today</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.presetBtn, form.date === getDateStr(1) && styles.presetBtnActive]}
            onPress={() => applyDatePreset(1)}
          >
            <Text style={[styles.presetBtnTxt, form.date === getDateStr(1) && styles.presetBtnTxtActive]}>Tomorrow</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.presetBtn, form.date === getDateStr(7) && styles.presetBtnActive]}
            onPress={() => applyDatePreset(7)}
          >
            <Text style={[styles.presetBtnTxt, form.date === getDateStr(7) && styles.presetBtnTxtActive]}>Next Week</Text>
          </TouchableOpacity>
        </View>
        <DatePicker
          value={form.date}
          onChange={handleDateChange}
          placeholder="Select date DD-MM-YYYY"
        />

        {form.date && (
          <View style={styles.dayBadge}>
            <Text style={styles.dayBadgeTxt}>📆 {getDayName(form.date)}</Text>
          </View>
        )}

        {/* ── End Date (DAILY only) ── */}
        {form.type === 'DAILY' && (
          <>
            <View style={{ height: 12 }} />
            <Text style={styles.label}>End Date (for daily reminders)</Text>
            <DatePicker
              value={form.endDate}
              onChange={(val) => setForm(f => ({ ...f, endDate: val }))}
              placeholder="Select end date DD-MM-YYYY"
            />
            {form.endDate ? (
              <View style={[styles.dayBadge, { backgroundColor: COLORS.errorLight }]}>
                <Text style={[styles.dayBadgeTxt, { color: COLORS.error }]}>
                  📆 Ends: {getDayName(form.endDate)}
                </Text>
              </View>
            ) : (
              <View style={[styles.dayBadge, { backgroundColor: COLORS.warningLight }]}>
                <Text style={[styles.dayBadgeTxt, { color: COLORS.warning }]}>
                  ℹ️ Defaults to 30 days from start
                </Text>
              </View>
            )}
          </>
        )}

        <View style={{ height: 12 }} />

        {/* ── Time ── */}
        <Text style={styles.label}>Time (default 07:00 AM)</Text>
        <TimePicker
          value={form.time}
          onChange={handleTimeChange}
          placeholder="Select time"
        />

        <View style={{ height: 12 }} />

        {/* ── Location ── */}
        <Text style={styles.label}>Location</Text>
        <View style={styles.locRow}>
          <TextInput
            style={[styles.textInput, { flex: 1 }]}
            placeholder="Where? (default: Home)"
            placeholderTextColor={COLORS.textMuted}
            value={form.location}
            onChangeText={t => setForm(f => ({ ...f, location: t }))}
          />
          {userLocation && (
            <TouchableOpacity
              style={styles.locBtn}
              onPress={() => setForm(f => ({ ...f, location: 'Current Location' }))}
            >
              <Text style={styles.locBtnTxt}>📍</Text>
            </TouchableOpacity>
          )}
        </View>

        {userLocation && (
          <View style={styles.locInfoBox}>
            <Text style={styles.locInfoTxt}>
              📍 Your location detected — reminders near you will send alerts
            </Text>
          </View>
        )}

        {/* ── Category Selector ── */}
        <Text style={styles.label}>Category</Text>
        <View style={styles.categoryGrid}>
          {CATEGORIES.map(cat => (
            <TouchableOpacity
              key={cat.key}
              style={[
                styles.categoryChip,
                form.category === cat.key && styles.categoryChipActive,
              ]}
              onPress={() => setForm(f => ({
                ...f,
                category: f.category === cat.key ? null : cat.key,
              }))}
              activeOpacity={0.7}
            >
              <Text style={styles.categoryEmoji}>{cat.emoji}</Text>
              <Text style={[
                styles.categoryTxt,
                form.category === cat.key && styles.categoryTxtActive,
              ]}>
                {cat.key}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* ── Save button ── */}
        <TouchableOpacity
          style={[styles.saveBtn, saving && { opacity: 0.7 }]}
          onPress={handleSave}
          disabled={saving}
          activeOpacity={0.85}
        >
          {saving
            ? <ActivityIndicator color="#fff" />
            : <Text style={styles.saveBtnTxt}>
              {editItem ? '✓ Update Reminder' : '✓ Create Reminder'}
            </Text>}
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  backBtn: { color: COLORS.primary, fontSize: 15, fontWeight: '700', width: 60 },
  headerTitle: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary },
  scroll: { flex: 1, paddingHorizontal: 16, paddingTop: 12 },

  // Section label
  sectionLabel: {
    fontSize: 13, fontWeight: '800', color: COLORS.textSecond,
    marginBottom: 8, letterSpacing: 0.3,
  },
  label: {
    fontSize: 12, color: COLORS.primary, fontWeight: '800',
    marginBottom: 8, marginTop: 4, letterSpacing: 0.5,
  },

  // Quick Templates
  templateScroll: { marginBottom: 16 },
  templateRow: { gap: 8, paddingRight: 16 },
  templateChip: {
    backgroundColor: COLORS.primaryLight, borderRadius: 20,
    paddingHorizontal: 14, paddingVertical: 10,
    borderWidth: 1.5, borderColor: COLORS.primary + '30',
  },
  templateChipTxt: { fontSize: 12, fontWeight: '700', color: COLORS.primary },

  // Message
  msgLabelRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 8, marginTop: 4,
  },
  aiSuggestBtn: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.accent + '20',
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12,
  },
  aiSuggestBtnTxt: { fontSize: 11, color: COLORS.accent, fontWeight: '700' },
  msgBox: {
    backgroundColor: COLORS.bgElevated, borderRadius: 12,
    borderWidth: 1.5, borderColor: COLORS.border, marginBottom: 14, overflow: 'hidden',
  },
  msgInput: {
    padding: 13, fontSize: 14, color: COLORS.textPrimary,
    minHeight: 80, textAlignVertical: 'top', flex: 1,
  },
  inputRow: { flexDirection: 'row', alignItems: 'flex-start' },
  micBtn: {
    padding: 12,
    marginTop: 8,
    marginRight: 8,
    backgroundColor: COLORS.primaryLight,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  micBtnActive: {
    backgroundColor: COLORS.error,
  },
  voicePartialRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 12, paddingVertical: 8,
    backgroundColor: COLORS.primaryLight, borderBottomLeftRadius: 12, borderBottomRightRadius: 12,
  },
  voicePartialDot: {
    width: 8, height: 8, borderRadius: 4,
    backgroundColor: COLORS.error,
  },
  voicePartialTxt: {
    flex: 1, fontSize: 13, color: COLORS.primary,
    fontStyle: 'italic', fontWeight: '600',
  },
  aiParseRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingBottom: 8 },
  aiParseTxt: { fontSize: 11, color: COLORS.primary, fontStyle: 'italic' },

  // AI Suggestion
  aiSuggestionCard: {
    backgroundColor: COLORS.warningLight, borderRadius: 14, padding: 14, marginBottom: 14,
    borderWidth: 1.5, borderColor: COLORS.accent + '40',
  },
  aiSuggestionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  aiSuggestionIcon: { fontSize: 18 },
  aiSuggestionTitle: { fontSize: 13, fontWeight: '800', color: COLORS.accent },
  aiSuggestionLoading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  aiSuggestionLoadTxt: { fontSize: 12, color: COLORS.accent, fontStyle: 'italic' },
  aiSuggestionText: { fontSize: 13, color: COLORS.textPrimary, lineHeight: 20 },

  // AI Preview Card
  aiPreviewCard: {
    backgroundColor: COLORS.primaryLight, borderRadius: 14, padding: 14, marginBottom: 14,
    borderWidth: 1.5, borderColor: COLORS.primary + '30',
  },
  aiPreviewHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  aiPreviewIcon: { fontSize: 16 },
  aiPreviewTitle: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  aiPreviewGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  aiPreviewChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: COLORS.bgElevated, borderRadius: 10,
    paddingHorizontal: 10, paddingVertical: 6,
    borderWidth: 1, borderColor: COLORS.primary + '20',
  },
  aiChipEmoji: { fontSize: 13 },
  aiChipTxt: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary },

  // Conflict
  conflictBox: {
    backgroundColor: COLORS.errorLight, borderRadius: 12, padding: 12, marginBottom: 14,
    borderWidth: 1, borderColor: COLORS.error + '40',
  },
  conflictTitle: { fontSize: 13, fontWeight: '700', color: COLORS.error, marginBottom: 6 },
  conflictItem: { fontSize: 12, color: COLORS.error, marginBottom: 2, opacity: 0.8 },

  // Type
  typeRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  typeChip: {
    flex: 1, borderRadius: 12, padding: 13, alignItems: 'center',
    backgroundColor: COLORS.bgElevated, borderWidth: 1.5, borderColor: COLORS.border,
  },
  typeChipActive: { backgroundColor: COLORS.primaryLight, borderColor: COLORS.primary },
  typeChipTxt: { color: COLORS.textSecond, fontWeight: '600', fontSize: 14 },
  typeChipTxtActive: { color: COLORS.primary, fontWeight: '800' },

  // Date Presets
  datePresetsRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  presetBtn: {
    flex: 1, borderRadius: 10, paddingVertical: 10, alignItems: 'center',
    backgroundColor: COLORS.bgSoft, borderWidth: 1.5, borderColor: COLORS.border,
  },
  presetBtnActive: { backgroundColor: COLORS.primaryLight, borderColor: COLORS.primary },
  presetBtnTxt: { fontSize: 13, fontWeight: '700', color: COLORS.textSecond },
  presetBtnTxtActive: { color: COLORS.primary, fontWeight: '800' },

  // Day badge
  dayBadge: {
    backgroundColor: '#EDE9FE', borderRadius: 8,
    paddingHorizontal: 12, paddingVertical: 6, marginTop: 8, alignSelf: 'flex-start',
  },
  dayBadgeTxt: { fontSize: 12, color: '#5B21B6', fontWeight: '700' },

  // Inputs
  textInput: {
    backgroundColor: COLORS.bgElevated, borderRadius: 12,
    borderWidth: 1.5, borderColor: COLORS.border,
    padding: 13, fontSize: 14, color: COLORS.textPrimary, marginBottom: 14,
  },

  // Location
  locRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  locBtn: {
    backgroundColor: COLORS.primaryLight, borderRadius: 12, width: 48,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1.5, borderColor: COLORS.primary + '40',
  },
  locBtnTxt: { fontSize: 20 },
  locInfoBox: { backgroundColor: COLORS.primaryLight, borderRadius: 10, padding: 10, marginBottom: 16 },
  locInfoTxt: { fontSize: 12, color: COLORS.primary, fontWeight: '500' },

  // Category
  categoryGrid: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20,
  },
  categoryChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20,
    backgroundColor: COLORS.bgSoft, borderWidth: 1.5, borderColor: COLORS.border,
  },
  categoryChipActive: {
    backgroundColor: COLORS.primaryLight, borderColor: COLORS.primary,
  },
  categoryEmoji: { fontSize: 14 },
  categoryTxt: { fontSize: 12, fontWeight: '600', color: COLORS.textSecond },
  categoryTxtActive: { color: COLORS.primary, fontWeight: '800' },

  // Save
  saveBtn: {
    backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16,
    alignItems: 'center', marginTop: 8,
    elevation: 4, shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8,
  },
  saveBtnTxt: { fontSize: 16, fontWeight: '800', color: '#fff' },
});