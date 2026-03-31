import React, { useState, useEffect, useContext, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, StatusBar, TouchableOpacity,
  FlatList, Alert, Modal, ActivityIndicator, TextInput,
  RefreshControl, ScrollView, Animated,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS } from '../theme/colors';
import { getAllReminders, deleteReminder } from '../services/reminderService';
import { AuthContext } from '../context/AuthContext';
import AppHeader from '../components/AppHeader';
import AnimatedButton from '../components/AnimatedButton';
import { ReminderSkeleton } from '../components/SkeletonLoader';
import { formatTime12, formatDisplayDate, safeDate, getTodayISO } from '../utils/dateUtils';
import { semanticSearch } from '../services/reminderService';

const normDate = (d) => safeDate(d) || '';

const TABS = ['Upcoming', 'Closed'];

const ReminderCard = React.memo(({ item, index, onEdit, onDelete, onView, isDeleting }) => {
  const anim = useRef(new Animated.Value(0)).current;
  
  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 400 + index * 50,
      delay: index * 40,
      useNativeDriver: true,
    }).start();
  }, []);

  const opacity = anim;
  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [20, 0],
  });

  const isClosed = !!item.closed;
  const cardColor = isClosed ? 'rgba(107, 143, 113, 0.12)' : 'rgba(224, 123, 76, 0.10)';
  const cardBorder = isClosed ? '#6B8F71' : COLORS.primary;

  return (
    <TouchableOpacity activeOpacity={0.8} onPress={() => onView(item)}>
      <Animated.View style={[styles.card, { opacity, transform: [{ translateY }], backgroundColor: cardColor, borderColor: cardBorder }]}>
        <View style={styles.cardTop}>
        <View style={styles.cardLeft}>
          <View style={[
            styles.typeBadge,
            { backgroundColor: item.reminder_type === 'DAILY' ? COLORS.primaryLight : COLORS.bgSoft }
          ]}>
            <Text style={[
              styles.typeTxt,
              { color: item.reminder_type === 'DAILY' ? COLORS.primary : COLORS.textPrimary }
            ]}>
              {item.reminder_type === 'DAILY' ? '🔁 Daily' : '1️⃣ Once'}
            </Text>
          </View>
          {!!(item.category && item.category !== 'Personal') && (
            <View style={styles.catBadge}>
              <Text style={styles.catTxt}>{item.category}</Text>
            </View>
          )}
          {!!item.ai_insight && (
            <View style={styles.aiBadge}>
              <Text style={styles.aiTxt}>🤖 AI</Text>
            </View>
          )}
        </View>
        {!isClosed && (
          <View style={styles.cardActions}>
            <AnimatedButton style={styles.editBtn} onPress={() => onEdit(item)} disabled={isDeleting}>
              <Text style={styles.editTxt}>✏️</Text>
            </AnimatedButton>
            <AnimatedButton style={styles.deleteBtn} onPress={() => onDelete(item.id)} disabled={isDeleting}>
              {isDeleting ? <ActivityIndicator size="small" color={COLORS.error} /> : <Text style={styles.deleteTxt}>🗑️</Text>}
            </AnimatedButton>
          </View>
        )}
      </View>

      <Text style={[styles.message, isClosed && { color: COLORS.textSecond }]} numberOfLines={2}>{item.message}</Text>

      <View style={styles.metaRow}>
        <Text style={styles.metaBadge}>📅 {formatDisplayDate(item.reminder_date)}</Text>
        <Text style={styles.metaBadge}>⏰ {formatTime12(item.reminder_time)}</Text>
        {item.location && <Text style={styles.metaBadge}>📍 {item.location}</Text>}
      </View>

      {item.ai_insight && (
        <Text style={styles.insight} numberOfLines={2}>💡 {item.ai_insight}</Text>
      )}
      </Animated.View>
    </TouchableOpacity>
  );
});

export default function SummaryScreen({ navigation, isActive }) {
  const { user }   = useContext(AuthContext);
  const [tab,      setTab]      = useState(0);
  const [upcoming, setUpcoming] = useState([]);
  const [closed,   setClosed]   = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterModal, setFilterModal] = useState(false);
  const [filterText,  setFilterText]  = useState('');
  const [filtering,   setFiltering]   = useState(false);
  const [filteredData, setFilteredData] = useState(null);
  const [activeChip,  setActiveChip]   = useState(null);
  const [deletingId,  setDeletingId]  = useState(null); // Buffer for deletion


  const QUICK_FILTERS = [
    { key: 'Today',     emoji: '📅', label: 'Today' },
    { key: 'ThisWeek',  emoji: '🗓️', label: 'This Week' },
    { key: 'Daily',     emoji: '🔁', label: 'Daily' },
    { key: 'Once',      emoji: '🔂', label: 'Once' },
    { key: 'Health',    emoji: '🏥', label: 'Health' },
    { key: 'Work',      emoji: '💼', label: 'Work' },
    { key: 'Personal',  emoji: '👤', label: 'Personal' },
    { key: 'Finance',   emoji: '💰', label: 'Finance' },
    { key: 'Overdue',   emoji: '⏰', label: 'Overdue' },
  ];

  const applyQuickFilter = (type) => {
    if (activeChip === type) {
      // Toggle off
      setActiveChip(null);
      setFilteredData(null);
      setFilterText('');
      return;
    }
    setActiveChip(type);
    const all = [...upcoming, ...closed];
    const todayStr = new Date().toISOString().split('T')[0];
    
    // Calculate week boundaries
    const now = new Date();
    const weekEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const weekEndStr = weekEnd.toISOString().split('T')[0];

    const result = all.filter(r => {
      switch (type) {
        case 'Today':
          return (r.reminder_date && normDate(r.reminder_date).startsWith(todayStr)) || r.reminder_type === 'DAILY';
        case 'ThisWeek':
          const rDate = normDate(r.reminder_date);
          return (rDate && rDate >= todayStr && rDate <= weekEndStr) || r.reminder_type === 'DAILY';
        case 'Daily':
          return r.reminder_type === 'DAILY';
        case 'Once':
          return r.reminder_type === 'ONCE';
        case 'Health':
          return (r.category || '').toLowerCase() === 'health';
        case 'Work':
          return (r.category || '').toLowerCase() === 'work';
        case 'Personal':
          return (r.category || '').toLowerCase() === 'personal';
        case 'Finance':
          return (r.category || '').toLowerCase() === 'finance';
        case 'Overdue':
          const odDate = normDate(r.reminder_date);
          return odDate && odDate < todayStr && !r.closed && !r.deleted;
        default:
          return true;
      }
    });
    setFilteredData(result);
  };

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await getAllReminders(user.id);
      const g = res.data.reminders || {};
      // Combine all active and upcoming reminders into the Upcoming tab
      const allUpcoming = [
        ...(g.today    || []),   // today's reminders
        ...(g.upcoming || []),   // future reminders
        ...(g.past     || []),   // past-dated reminders
        ...(g.no_date  || []),   // reminders without a date
      ];
      setUpcoming(allUpcoming);
      setClosed(g.closed || []);
      setFilteredData(null);
      setActiveChip(null);
    } catch { /* silent */ }
    finally { setLoading(false); setRefreshing(false); }
  }, [user.id]);

  useFocusEffect(
    useCallback(() => {
      load(true);
    }, [load])
  );

  const handleDelete = (id) => {
    Alert.alert('Delete Reminder', 'Are you sure you want to delete this reminder?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          setDeletingId(id); // Set local buffer
          try {
            await deleteReminder(id);
            await load(true);
          } catch(e) {
            console.error(e);
          } finally {
            setDeletingId(null);
          }
        },
      },
    ]);
  };

  const handleEdit = (item) => {
    navigation.navigate('Create', { reminder: item });
  };

  const handleView = (item) => {
    navigation.navigate('NotifDetail', { reminder: item });
  };

  const handleFilter = async () => {
    if (!filterText.trim()) { setFilteredData(null); setFilterModal(false); return; }
    setFiltering(true);
    try {
      const res = await semanticSearch(user.id, filterText);
      const matchingIds = res.data?.matching_ids || [];
      const all = [...upcoming, ...closed];
      const result = all.filter(r => matchingIds.includes(r.id));
      setFilteredData(result);
      setActiveChip(null);
    } catch {
      Alert.alert('Filter Error', 'Could not apply filter. Please try again.');
    } finally {
      setFiltering(false);
      setFilterModal(false);
    }
  };

  const activeList = filteredData !== null
    ? filteredData
    : (tab === 0 ? upcoming : closed);

  const renderEmpty = () => (
    <View style={styles.empty}>
      <Text style={styles.emptyEmoji}>{tab === 0 ? '📭' : '✅'}</Text>
      <Text style={styles.emptyTitle}>
        {filteredData !== null ? 'No matching reminders' : tab === 0 ? 'No upcoming reminders' : 'No closed reminders'}
      </Text>
      {tab === 0 && filteredData === null && (
        <AnimatedButton style={styles.emptyBtn} onPress={() => navigation.navigate('Create')}>
          <Text style={styles.emptyBtnTxt}>+ Create Reminder</Text>
        </AnimatedButton>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />

      {/* Tabs */}
      <View style={styles.tabBar}>
        {TABS.map((t, i) => (
          <TouchableOpacity
            key={t}
            style={[styles.tab, tab === i && styles.tabActive]}
            onPress={() => { setTab(i); setFilteredData(null); setActiveChip(null); }}
          >
            <Text style={[styles.tabTxt, tab === i && styles.tabTxtActive]}>{t}</Text>
            <View style={[styles.tabCount, { backgroundColor: tab === i ? COLORS.primary : COLORS.border }]}>
              <Text style={[styles.tabCountTxt, { color: tab === i ? '#fff' : COLORS.textSecond }]}>
                {i === 0 ? upcoming.length : closed.length}
              </Text>
            </View>
          </TouchableOpacity>
        ))}

        {/* Filter button */}
        <TouchableOpacity
          style={[styles.filterBtn, filteredData !== null && { backgroundColor: COLORS.primaryLight, borderColor: COLORS.primary }]}
          onPress={() => {
            if (filteredData !== null) { setFilteredData(null); setFilterText(''); setActiveChip(null); }
            else setFilterModal(true);
          }}
        >
          <Text style={styles.filterTxt}>{filteredData !== null ? '✕ Clear' : '⚡ Filter'}</Text>
        </TouchableOpacity>
      </View>

      {/* Smart Filter Chips */}
      <View style={styles.quickFiltersContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickFiltersScroll}>
          {QUICK_FILTERS.map(f => (
            <TouchableOpacity
              key={f.key}
              style={[styles.quickChip, activeChip === f.key && styles.quickChipActive]}
              onPress={() => applyQuickFilter(f.key)}
            >
              <Text style={[styles.quickChipTxt, activeChip === f.key && styles.quickChipTxtActive]}>
                {f.emoji} {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Active filter banner */}
      {filteredData !== null && (
        <View style={styles.filterBanner}>
          <Text style={styles.filterBannerTxt}>🔍 Showing filtered results ({filteredData.length})</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.list}>
          <ReminderSkeleton />
          <ReminderSkeleton />
          <ReminderSkeleton />
        </View>
      ) : (
        <FlatList
          data={activeList}
          keyExtractor={r => String(r.id)}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          removeClippedSubviews={true}
          renderItem={({ item, index }) => (
            <ReminderCard
              item={item}
              index={index}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onView={handleView}
              isDeleting={deletingId === item.id}
            />
          )}
          ListEmptyComponent={renderEmpty}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); load(true); }}
              colors={[COLORS.primary]}
            />
          }
        />
      )}

      {/* FAB */}
      <AnimatedButton
        style={styles.fab}
        onPress={() => navigation.navigate('Create')}
      >
        <Text style={styles.fabTxt}>+</Text>
      </AnimatedButton>

      {/* Filter Modal */}
      <Modal visible={filterModal} transparent animationType="slide" onRequestClose={() => setFilterModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.filterSheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>⚡ Smart Filter</Text>
            <Text style={styles.sheetHint}>Type what you want to find (AI-powered)</Text>
            <TextInput
              style={styles.filterInput}
              value={filterText}
              onChangeText={setFilterText}
              placeholder='e.g. "show daily reminders" or "health reminders this week"'
              placeholderTextColor={COLORS.textMuted}
              multiline
              autoFocus
            />
            <View style={styles.filterActions}>
              <AnimatedButton
                style={styles.cancelBtn}
                onPress={() => setFilterModal(false)}
              >
                <Text style={styles.cancelBtnTxt}>Cancel</Text>
              </AnimatedButton>
              <AnimatedButton
                style={[styles.applyBtn, filtering && { opacity: 0.7 }]}
                onPress={handleFilter}
              >
                {filtering
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={styles.applyBtnTxt}>Apply Filter</Text>
                }
              </AnimatedButton>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: COLORS.bg },
  tabBar:      { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, borderColor: COLORS.border, gap: 12 },
  tab:         { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 14, gap: 8 },
  tabActive:   { backgroundColor: COLORS.primaryLight },
  tabTxt:      { fontSize: 14, fontWeight: '700', color: COLORS.textMuted },
  tabTxtActive:{ color: COLORS.primary, fontWeight: '800' },
  tabCount:    { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, minWidth: 26, alignItems: 'center', justifyContent: 'center' },
  tabCountTxt: { fontSize: 11, fontWeight: '800' },
  filterBtn:   { marginLeft: 'auto', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 14, backgroundColor: COLORS.bgSoft, borderWidth: 1, borderColor: COLORS.border },
  filterTxt:   { fontSize: 13, fontWeight: '800', color: COLORS.textPrimary },
  filterBanner:{ backgroundColor: COLORS.primaryLight, paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: 1, borderColor: COLORS.border },
  filterBannerTxt: { fontSize: 13, color: COLORS.primary, fontWeight: '700' },
  quickFiltersContainer: { borderBottomWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg },
  quickFiltersScroll: { paddingHorizontal: 16, paddingVertical: 12, gap: 10 },
  quickChip: { backgroundColor: COLORS.bgSoft, borderWidth: 1, borderColor: COLORS.border, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10 },
  quickChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  quickChipTxt: { fontSize: 13, fontWeight: '700', color: COLORS.textSecond },
  quickChipTxtActive: { color: '#fff', fontWeight: '800' },
  list:        { padding: 20, paddingBottom: 120 },
  card:        { backgroundColor: COLORS.bgCard, borderRadius: 24, padding: 20, marginBottom: 16, borderWidth: 1, borderColor: COLORS.border, shadowColor: COLORS.shadow, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.5, shadowRadius: 8, elevation: 3 },
  cardTop:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  cardLeft:    { flexDirection: 'row', gap: 8, flexWrap: 'wrap', flex: 1 },
  cardActions: { flexDirection: 'row', gap: 8 },
  typeBadge:   { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: COLORS.bgSoft },
  typeTxt:     { fontSize: 11, fontWeight: '800', color: COLORS.textPrimary },
  catBadge:    { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: 'rgba(168, 130, 214, 0.15)' },
  catTxt:      { fontSize: 11, fontWeight: '800', color: '#A882D6' },
  priBadge:    { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: COLORS.errorLight },
  priTxt:      { fontSize: 11, fontWeight: '800', color: COLORS.error },
  aiBadge:     { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: COLORS.successLight },
  aiTxt:       { fontSize: 11, fontWeight: '800', color: COLORS.success },
  editBtn:     { width: 38, height: 38, borderRadius: 12, backgroundColor: COLORS.bgSoft, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  editTxt:     { fontSize: 16 },
  deleteBtn:   { width: 38, height: 38, borderRadius: 12, backgroundColor: COLORS.errorLight, justifyContent: 'center', alignItems: 'center' },
  deleteTxt:   { fontSize: 16 },
  message:     { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 12, lineHeight: 24, letterSpacing: -0.3 },
  metaRow:     { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metaBadge:   { fontSize: 12, color: COLORS.textSecond, fontWeight: '600', backgroundColor: COLORS.bgSoft, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  insight:     { marginTop: 14, fontSize: 12, color: COLORS.textSecond, fontStyle: 'italic', backgroundColor: COLORS.primaryLight, borderRadius: 12, padding: 12, lineHeight: 18, fontWeight: '500' },
  empty:       { alignItems: 'center', paddingTop: 80 },
  emptyEmoji:  { fontSize: 64, marginBottom: 20 },
  emptyTitle:  { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 8 },
  emptyBtn:    { backgroundColor: COLORS.primary, borderRadius: 18, paddingHorizontal: 32, paddingVertical: 16, marginTop: 24, shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 6 },
  emptyBtnTxt: { color: '#fff', fontWeight: '900', fontSize: 16 },
  fab:         { position: 'absolute', right: 24, bottom: 32, width: 64, height: 64, borderRadius: 32, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', elevation: 8, shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.4, shadowRadius: 12 },
  fabTxt:      { fontSize: 32, color: '#fff', fontWeight: '800', lineHeight: 36 },
  // Filter modal
  modalOverlay:  { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  filterSheet:   { backgroundColor: COLORS.bg, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 28, paddingBottom: 44 },
  sheetHandle:   { width: 44, height: 5, borderRadius: 3, backgroundColor: COLORS.border, alignSelf: 'center', marginBottom: 24 },
  sheetTitle:    { fontSize: 24, fontWeight: '900', color: COLORS.textPrimary, marginBottom: 6, letterSpacing: -0.5 },
  sheetHint:     { fontSize: 14, color: COLORS.textSecond, marginBottom: 20, fontWeight: '500' },
  filterInput:   { borderWidth: 2, borderColor: COLORS.border, borderRadius: 18, padding: 18, fontSize: 16, color: COLORS.textPrimary, minHeight: 100, backgroundColor: COLORS.bgSoft, textAlignVertical: 'top', marginBottom: 24, fontWeight: '500' },
  filterActions: { flexDirection: 'row', gap: 14 },
  cancelBtn:     { flex: 1, paddingVertical: 16, borderRadius: 18, borderWidth: 2, borderColor: COLORS.border, alignItems: 'center' },
  cancelBtnTxt:  { fontSize: 16, fontWeight: '700', color: COLORS.textSecond },
  applyBtn:      { flex: 2, paddingVertical: 16, borderRadius: 18, backgroundColor: COLORS.primary, alignItems: 'center', shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 4 },
  applyBtnTxt:   { fontSize: 16, fontWeight: '900', color: '#fff' },
});