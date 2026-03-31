import React from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, StatusBar, ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import API from '../services/api';
import { COLORS } from '../theme/colors';
import { useLanguage } from '../context/LanguageContext';

export default function NotifDetailScreen({ route, navigation }) {
  const { reminder: initialReminder, notification, preloadedContext } = route.params || {};

  const [reminder, setReminder] = React.useState(initialReminder || null);
  const [aiContext, setAiContext] = React.useState(preloadedContext || null);
  const [loadingReminder, setLoadingReminder] = React.useState(false);
  const [loadingContext, setLoadingContext] = React.useState(false);
  const insets = useSafeAreaInsets();
  const { lang } = useLanguage();

  useFocusEffect(
    React.useCallback(() => {
      StatusBar.setBarStyle('light-content');
      if (StatusBar.setBackgroundColor) StatusBar.setBackgroundColor(COLORS.primary);
      return () => {
        StatusBar.setBarStyle('light-content');
        if (StatusBar.setBackgroundColor) StatusBar.setBackgroundColor(COLORS.bg);
      };
    }, [])
  );

  React.useEffect(() => {
    const id = reminder?.id || notification?.reminder_id;
    if (!id || reminder?.message) return;
    setLoadingReminder(true);
    API.get(`/reminder/${id}`)
      .then(res => setReminder(res.data))
      .catch(err => console.warn('Reminder fetch error:', err))
      .finally(() => setLoadingReminder(false));
  }, []);

  React.useEffect(() => {
    const id = reminder?.id || notification?.reminder_id;
    if (!id || preloadedContext || reminder?.ai_insight) return;
    setLoadingContext(true);
    API.get(`/reminder/${id}/context`, { params: { language: lang } })
      .then(res => setAiContext(res.data?.context || null))
      .catch(err => console.warn('AI context fetch error:', err))
      .finally(() => setLoadingContext(false));
  }, [reminder?.id]);

  const formatDate = (d) => {
    if (!d) return 'No date';
    try {
      const iso = d.includes('T') ? d.split('T')[0] : d;
      return new Date(iso + 'T00:00:00').toLocaleDateString('en-US', {
        day: 'numeric', month: 'long', year: 'numeric',
      });
    } catch { return d; }
  };

  const formatTime = (t) => {
    if (!t) return '—';
    try {
      const parts = t.split(':');
      const hNum = parseInt(parts[0], 10);
      const min = parts[1] || '00';
      const ampm = hNum >= 12 ? 'PM' : 'AM';
      const h12 = hNum === 0 ? 12 : hNum > 12 ? hNum - 12 : hNum;
      return `${String(h12).padStart(2, '0')}:${min} ${ampm}`;
    } catch { return t; }
  };

  const displayMessage = reminder?.message || notification?.message || 'No message available';
  const isCompleted = reminder?.closed;
  const reminderType = reminder?.reminder_type || 'ONCE';

  if (loadingReminder) {
    return (
      <View style={[styles.container, { paddingBottom: insets.bottom }]}>
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 20) }]}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtnWrap}>
            <Text style={styles.backBtn}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Reminder Detail</Text>
          <View style={{ width: 70 }} />
        </View>
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={COLORS.primary} size="large" />
          <Text style={styles.loadingTxt}>Loading reminder…</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingBottom: insets.bottom }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 20) }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtnWrap}>
          <Text style={styles.backBtn}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Reminder Detail</Text>
        <View style={{ width: 70 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* Notification label */}
        {!!notification?.notify_label && (
          <View style={styles.notifBanner}>
            <Text style={styles.notifBannerIcon}>🔔</Text>
            <Text style={styles.notifBannerTxt}>{notification.notify_label}</Text>
          </View>
        )}

        {/* Main card */}
        <View style={styles.mainCard}>
          {/* Card top strip */}
          <View style={[styles.cardStrip, { backgroundColor: reminderType === 'DAILY' ? COLORS.success : COLORS.primary }]} />

          <View style={styles.cardBody}>
            <View style={styles.cardMeta}>
              <View style={[
                styles.typeBadge,
                { backgroundColor: reminderType === 'DAILY' ? COLORS.successLight : COLORS.primaryLight },
              ]}>
                <Text style={[
                  styles.typeBadgeTxt,
                  { color: reminderType === 'DAILY' ? COLORS.success : COLORS.primary },
                ]}>
                  {reminderType === 'DAILY' ? '🔁 Daily' : '🔂 Once'}
                </Text>
              </View>
              <Text style={styles.timeChip}>⏰ {formatTime(reminder?.reminder_time)}</Text>
            </View>

            <Text style={styles.msgText}>{displayMessage}</Text>

            <View style={styles.detailRow}>
              <View style={styles.detailItem}>
                <Text style={styles.detailIcon}>📅</Text>
                <Text style={styles.detailTxt}>{formatDate(reminder?.reminder_date)}</Text>
              </View>
              {!!reminder?.location && (
                <View style={styles.detailItem}>
                  <Text style={styles.detailIcon}>📍</Text>
                  <Text style={styles.detailTxt}>{reminder.location}</Text>
                </View>
              )}
            </View>

            {!!isCompleted && (
              <View style={styles.completedBadge}>
                <Text style={styles.completedTxt}>✓ Completed</Text>
              </View>
            )}
          </View>
        </View>

        {/* AI Insight */}
        {!!reminder?.ai_insight && (
          <View style={styles.aiCard}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionHeaderIcon}>🤖</Text>
              <Text style={[styles.sectionHeaderTxt, { color: COLORS.warning }]}>AI Insight</Text>
            </View>
            <Text style={styles.sectionBody}>{reminder.ai_insight}</Text>
          </View>
        )}

        {/* Smart context */}
        {(!reminder?.ai_insight || aiContext) && (
          <View style={styles.contextCard}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionHeaderIcon}>☁️</Text>
              <Text style={[styles.sectionHeaderTxt, { color: COLORS.primary }]}>Smart Context</Text>
            </View>
            {loadingContext ? (
              <ActivityIndicator color={COLORS.primary} size="small" style={{ marginTop: 8 }} />
            ) : (
              <Text style={styles.sectionBody}>{aiContext || 'No additional context available.'}</Text>
            )}
          </View>
        )}

        {/* Notification schedule */}
        {!!notification && (
          <View style={styles.scheduleCard}>
            <Text style={styles.scheduleTitle}>📬 Notification Scheduled</Text>
            {!!notification.notification_date && (
              <Text style={styles.scheduleTxt}>Date: {formatDate(notification.notification_date)}</Text>
            )}
            {!!notification.notification_time && (
              <Text style={styles.scheduleTxt}>Time: {formatTime(notification.notification_time)}</Text>
            )}
          </View>
        )}

        {/* Back button */}
        <TouchableOpacity style={styles.backCta} onPress={() => navigation.goBack()}>
          <Text style={styles.backCtaTxt}>← Go Back</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },

  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16, paddingVertical: 16, paddingTop: 20,
  },
  backBtnWrap: { width: 70 },
  backBtn: { color: 'rgba(255,255,255,0.9)', fontSize: 15, fontWeight: '700' },
  headerTitle: { fontSize: 17, fontWeight: '900', color: '#fff' },

  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 14 },
  loadingTxt: { fontSize: 14, color: COLORS.textMuted, fontWeight: '600' },

  content: { padding: 20, paddingBottom: 40, gap: 14 },

  notifBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: COLORS.primaryLight, borderRadius: 16,
    padding: 14,
  },
  notifBannerIcon: { fontSize: 24 },
  notifBannerTxt: { flex: 1, fontSize: 15, fontWeight: '700', color: COLORS.primary },

  mainCard: {
    backgroundColor: COLORS.bgCard, borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1, borderColor: COLORS.border,
    elevation: 3, shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 8,
  },
  cardStrip: { height: 5 },
  cardBody: { padding: 20 },
  cardMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  typeBadge: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 },
  typeBadgeTxt: { fontSize: 12, fontWeight: '800' },
  timeChip: { fontSize: 14, color: COLORS.textSecond, fontWeight: '700' },
  msgText: { fontSize: 19, fontWeight: '800', color: COLORS.textPrimary, lineHeight: 28, marginBottom: 16 },
  detailRow: { flexDirection: 'row', gap: 20, flexWrap: 'wrap' },
  detailItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  detailIcon: { fontSize: 14 },
  detailTxt: { fontSize: 13, color: COLORS.textSecond, fontWeight: '600' },
  completedBadge: {
    marginTop: 14, backgroundColor: COLORS.successLight,
    borderRadius: 10, paddingVertical: 8, paddingHorizontal: 14, alignSelf: 'flex-start',
  },
  completedTxt: { fontSize: 13, fontWeight: '800', color: COLORS.success },

  aiCard: {
    backgroundColor: COLORS.warningLight, borderRadius: 20, padding: 18,
    borderWidth: 1.5, borderColor: COLORS.warning + '50',
  },
  contextCard: {
    backgroundColor: COLORS.bgElevated, borderRadius: 20, padding: 18,
    borderWidth: 1, borderColor: COLORS.border,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  sectionHeaderIcon: { fontSize: 20 },
  sectionHeaderTxt: { fontSize: 15, fontWeight: '900' },
  sectionBody: { fontSize: 14, color: COLORS.textPrimary, lineHeight: 22 },

  scheduleCard: {
    backgroundColor: COLORS.bgCard, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: COLORS.border,
  },
  scheduleTitle: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 8 },
  scheduleTxt: { fontSize: 13, color: COLORS.textSecond, marginBottom: 4, fontWeight: '500' },

  backCta: {
    backgroundColor: COLORS.primary, borderRadius: 16,
    paddingVertical: 16, alignItems: 'center',
    elevation: 4, shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8,
  },
  backCtaTxt: { color: '#fff', fontSize: 16, fontWeight: '800' },
});