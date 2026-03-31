import React, { useState, useEffect, useContext, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, StatusBar,
  ScrollView, Modal, ActivityIndicator, FlatList,
  LayoutAnimation, UIManager, Platform, Animated,
  Dimensions, SafeAreaView,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { getAllReminders } from '../services/reminderService';
import { AuthContext } from '../context/AuthContext';
import { formatTime12, toLocalISO } from '../utils/dateUtils';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useIsFocused } from '@react-navigation/native';
import AnimatedButton from '../components/AnimatedButton';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const getDays = (y, m) => new Date(y, m + 1, 0).getDate();
const getFirst = (y, m) => new Date(y, m, 1).getDay();

const TYPE_META = {
  DAILY: { label: 'Daily', color: COLORS.primary, bg: COLORS.primaryLight },
  WEEKLY: { label: 'Weekly', color: COLORS.warning, bg: COLORS.warningLight },
  ONCE: { label: 'Once', color: COLORS.success, bg: COLORS.successLight },
  DEFAULT: { label: 'Remind', color: COLORS.textSecond, bg: COLORS.bgSoft },
};
const getMeta = (type) => TYPE_META[type] || TYPE_META.DEFAULT;

export default function CalendarScreen({ navigation }) {
  const isFocused = useIsFocused();
  const { user } = useContext(AuthContext);
  const now = new Date();

  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [reminders, setReminders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(toLocalISO(now.getFullYear(), now.getMonth(), now.getDate()));
  const [dayModal, setDayModal] = useState(false);
  const [selectedReminder, setSelectedReminder] = useState(null);
  const [detailModal, setDetailModal] = useState(false);
  const sheetAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => { loadReminders(); }, []);
  useEffect(() => {
    if (isFocused) loadReminders();
  }, [isFocused]);

  const loadReminders = async () => {
    if (!user) return;
    try {
      const res = await getAllReminders(user.id);
      const g = res.data.reminders || {};
      const all = [
        ...(g.today || []),
        ...(g.upcoming || []),
        ...(g.past || []),
        ...(g.closed || []),
      ];
      setReminders(all);
    } catch (e) { console.log('Load Error:', e.message); }
    finally { setLoading(false); }
  };

  const dateMap = {};
  reminders.forEach(r => {
    if (!r.reminder_date) return;
    const startIso = r.reminder_date.split('T')[0];
    if (r.reminder_type === 'DAILY' && r.end_date) {
      const endIso = r.end_date.split('T')[0];
      let curr = new Date(startIso + 'T00:00:00');
      const end = new Date(endIso + 'T00:00:00');
      let count = 0;
      while (curr <= end && count < 365) {
        const iso = toLocalISO(curr.getFullYear(), curr.getMonth(), curr.getDate());
        if (!dateMap[iso]) dateMap[iso] = [];
        dateMap[iso].push(r);
        curr.setDate(curr.getDate() + 1);
        count++;
      }
    } else {
      if (!dateMap[startIso]) dateMap[startIso] = [];
      dateMap[startIso].push(r);
    }
  });

  const getRemindersForDate = (iso) => dateMap[iso] || [];
  const dayReminders = selected ? getRemindersForDate(selected) : [];

  const firstDay = getFirst(year, month);
  const daysCount = getDays(year, month);
  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysCount; d++) cells.push(d);

  const transition = () => LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

  const prevMonth = () => {
    transition();
    if (month === 0) { setYear(year - 1); setMonth(11); }
    else setMonth(month - 1);
  };
  const nextMonth = () => {
    transition();
    if (month === 11) { setYear(year + 1); setMonth(0); }
    else setMonth(month + 1);
  };

  const openSheet = () => {
    setDayModal(true);
    Animated.spring(sheetAnim, { toValue: 1, useNativeDriver: true, tension: 65, friction: 11 }).start();
  };
  const closeSheet = () => {
    Animated.timing(sheetAnim, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => setDayModal(false));
  };

  const onDayPress = (d) => {
    if (!d) return;
    const iso = toLocalISO(year, month, d);
    setSelected(iso);
    openSheet();
  };

  const sheetTranslate = sheetAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [SCREEN_WIDTH, 0],
  });

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />
      
      {/* ── Header ── */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>{MONTHS[month]} {year}</Text>
          <Text style={styles.headerSubtitle}>Manage your timeline</Text>
        </View>
        <TouchableOpacity style={styles.todayButton} onPress={() => {
          setYear(now.getFullYear());
          setMonth(now.getMonth());
          setSelected(toLocalISO(now.getFullYear(), now.getMonth(), now.getDate()));
        }}>
          <Text style={styles.todayButtonText}>Today</Text>
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* ── Calendar Grid ── */}
        <View style={styles.calendarCard}>
          <View style={styles.monthNav}>
            <TouchableOpacity onPress={prevMonth} style={styles.navIcon}>
              <Icon name="chevron-left" size={24} color={COLORS.textPrimary} />
            </TouchableOpacity>
            <View style={styles.dayNamesRow}>
              {DAY_NAMES.map(d => (
                <Text key={d} style={styles.dayNameText}>{d[0]}</Text>
              ))}
            </View>
            <TouchableOpacity onPress={nextMonth} style={styles.navIcon}>
              <Icon name="chevron-right" size={24} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>

          <View style={styles.grid}>
            {cells.map((d, i) => {
              const iso = d ? toLocalISO(year, month, d) : null;
              const isSelected = selected === iso;
              const hasRems = d && getRemindersForDate(iso).length > 0;
              const isToday = d && iso === toLocalISO(now.getFullYear(), now.getMonth(), now.getDate());

              return (
                <TouchableOpacity
                  key={i}
                  onPress={() => onDayPress(d)}
                  style={[
                    styles.cell,
                    isSelected && styles.cellSelected,
                    !d && { opacity: 0 }
                  ]}
                  disabled={!d}
                >
                  <Text style={[
                    styles.cellText,
                    isSelected && styles.cellTextSelected,
                    isToday && !isSelected && { color: COLORS.primary, fontWeight: '900' }
                  ]}>
                    {d || ''}
                  </Text>
                  {!!hasRems && (
                    <View style={[styles.dot, isSelected && { backgroundColor: '#fff' }]} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* ── Selection Overview ── */}
        <View style={styles.selectionSection}>
          <Text style={styles.sectionTitle}>
            {selected === toLocalISO(now.getFullYear(), now.getMonth(), now.getDate()) ? 'Today' : 'Reminders'}
          </Text>
          
          {dayReminders.length === 0 ? (
            <View style={styles.emptyCard}>
              <Icon name="calendar-blank" size={32} color={COLORS.textMuted} />
              <Text style={styles.emptyText}>No reminders for this day</Text>
            </View>
          ) : (
            dayReminders.map(r => (
              <TouchableOpacity
                key={r.id}
                style={styles.reminderCard}
                onPress={() => { setSelectedReminder(r); setDetailModal(true); }}
              >
                <View style={[styles.typeIndicator, { backgroundColor: getMeta(r.reminder_type).color }]} />
                <View style={styles.reminderBody}>
                  <Text style={styles.reminderMsg} numberOfLines={1}>{r.message}</Text>
                  <Text style={styles.reminderTime}>{formatTime12(r.reminder_time)}</Text>
                </View>
                <Icon name="chevron-right" size={20} color={COLORS.textMuted} />
              </TouchableOpacity>
            ))
          )}
        </View>
      </ScrollView>

      {/* ── Action FAB ── */}
      <TouchableOpacity style={styles.fab} onPress={() => navigation.navigate('Create')}>
        <Icon name="plus" size={30} color="#fff" />
      </TouchableOpacity>

      {/* ── Detail Modal ── */}
      <Modal visible={detailModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            {selectedReminder && (
              <>
                <View style={styles.modalHeader}>
                  <View style={[styles.pill, { backgroundColor: getMeta(selectedReminder.reminder_type).bg }]}>
                    <Text style={[styles.pillText, { color: getMeta(selectedReminder.reminder_type).color }]}>
                      {getMeta(selectedReminder.reminder_type).label}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setDetailModal(false)}>
                    <Icon name="close" size={24} color={COLORS.textPrimary} />
                  </TouchableOpacity>
                </View>

                <Text style={styles.modalTitle}>{selectedReminder.message}</Text>
                
                <View style={styles.modalMetaRow}>
                  <View style={styles.metaItem}>
                    <Icon name="clock-outline" size={18} color={COLORS.textMuted} />
                    <Text style={styles.metaText}>{formatTime12(selectedReminder.reminder_time)}</Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Icon name="calendar-outline" size={18} color={COLORS.textMuted} />
                    <Text style={styles.metaText}>{selectedReminder.reminder_date?.split('T')[0]}</Text>
                  </View>
                </View>

                {!!selectedReminder.ai_insight && (
                  <View style={styles.aiBox}>
                    <Text style={styles.aiLabel}>AI INSIGHT</Text>
                    <Text style={styles.aiText}>{selectedReminder.ai_insight}</Text>
                  </View>
                )}

                <TouchableOpacity 
                  style={styles.detailButton}
                  onPress={() => {
                    setDetailModal(false);
                    navigation.navigate('NotifDetail', { reminder: selectedReminder });
                  }}
                >
                  <Text style={styles.detailButtonText}>View Full Details</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    paddingHorizontal: 24, paddingVertical: 20,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  headerTitle: { fontSize: 28, fontWeight: '900', color: COLORS.textPrimary, letterSpacing: -0.5 },
  headerSubtitle: { fontSize: 14, color: COLORS.textSecond, fontWeight: '500' },
  todayButton: {
    paddingHorizontal: 16, paddingVertical: 8,
    borderRadius: 12, backgroundColor: COLORS.primaryLight,
  },
  todayButtonText: { color: COLORS.primary, fontWeight: '700', fontSize: 13 },

  scroll: { paddingBottom: 100 },
  calendarCard: {
    marginHorizontal: 20, padding: 20,
    backgroundColor: COLORS.bgSoft, borderRadius: 32,
  },
  monthNav: {
    flexDirection: 'row', alignItems: 'center', marginBottom: 24,
  },
  navIcon: { padding: 4 },
  dayNamesRow: { flex: 1, flexDirection: 'row', justifyContent: 'space-around' },
  dayNameText: { fontSize: 11, fontWeight: '800', color: COLORS.textMuted, textTransform: 'uppercase' },

  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: '14.28%', height: 48,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 4, borderRadius: 12,
  },
  cellSelected: {
    backgroundColor: COLORS.primary,
    shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 4,
  },
  cellText: { fontSize: 16, fontWeight: '600', color: COLORS.textPrimary },
  cellTextSelected: { color: '#fff', fontWeight: '800' },
  dot: {
    width: 4, height: 4, borderRadius: 2,
    backgroundColor: COLORS.primary, marginTop: 4,
  },

  selectionSection: { paddingHorizontal: 24, marginTop: 32 },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 16 },
  emptyCard: {
    padding: 32, alignItems: 'center',
    backgroundColor: COLORS.bgSoft, borderRadius: 24,
  },
  emptyText: { marginTop: 12, color: COLORS.textMuted, fontWeight: '600' },

  reminderCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.bgSoft, borderRadius: 20,
    padding: 16, marginBottom: 12,
  },
  typeIndicator: { width: 4, height: 32, borderRadius: 2, marginRight: 16 },
  reminderBody: { flex: 1 },
  reminderMsg: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 2 },
  reminderTime: { fontSize: 12, color: COLORS.textSecond, fontWeight: '500' },

  fab: {
    position: 'absolute', right: 24, bottom: 24,
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: COLORS.primary,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3, shadowRadius: 12, elevation: 8,
  },

  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(15,23,42,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: COLORS.bgElevated, borderTopLeftRadius: 32, borderTopRightRadius: 32,
    padding: 24, paddingBottom: 40,
  },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 20,
  },
  pill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  pillText: { fontSize: 12, fontWeight: '800' },
  modalTitle: { fontSize: 24, fontWeight: '900', color: COLORS.textPrimary, marginBottom: 20 },
  modalMetaRow: { flexDirection: 'row', gap: 20, marginBottom: 24 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontSize: 14, color: COLORS.textPrimary, fontWeight: '600' },
  aiBox: {
    backgroundColor: COLORS.bgSoft, padding: 16,
    borderRadius: 20, marginBottom: 28,
  },
  aiLabel: { fontSize: 11, fontWeight: '800', color: COLORS.primary, marginBottom: 6, letterSpacing: 1 },
  aiText: { fontSize: 14, color: COLORS.textPrimary, lineHeight: 20, fontWeight: '500' },
  detailButton: {
    backgroundColor: COLORS.primary, paddingVertical: 16,
    borderRadius: 16, alignItems: 'center',
  },
  detailButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  detailActions: { flexDirection: 'row', gap: 10, padding: 20, paddingTop: 16, borderTopWidth: 1, borderColor: COLORS.border },
  detailActionSecondary: { flex: 1, backgroundColor: COLORS.bgSoft, padding: 14, borderRadius: 16, alignItems: 'center' },
  detailActionSecondaryTxt: { fontWeight: '800', color: COLORS.textSecond, fontSize: 14 },
  detailActionPrimary: { flex: 1.5, backgroundColor: COLORS.primary, padding: 14, borderRadius: 16, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', elevation: 6, shadowColor: COLORS.primary, shadowOpacity: 0.4, shadowRadius: 10 },
  detailActionPrimaryTxt: { fontWeight: '900', color: '#fff', fontSize: 14 },
});