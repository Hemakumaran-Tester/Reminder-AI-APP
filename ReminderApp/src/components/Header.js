import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  TextInput, Modal, ScrollView, Alert,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { toLocalISO, formatDisplayDate, time12to24, formatTime12 } from '../utils/dateUtils';

const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
];

const getDaysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();
const getFirstDay    = (y, m) => new Date(y, m, 1).getDay();

export function DatePicker({ value, onChange, placeholder = 'Select date' }) {
  const now   = new Date();
  const [show,    setShow]    = useState(false);
  const [year,    setYear]    = useState(now.getFullYear());
  const [month,   setMonth]   = useState(now.getMonth());
  const [manMode, setManMode] = useState(false);
  const [manual,  setManual]  = useState('');

  const todayY = now.getFullYear();
  const todayM = now.getMonth();
  const todayD = now.getDate();

  // Build calendar grid
  const firstDay  = getFirstDay(year, month);
  const daysCount = getDaysInMonth(year, month);
  const cells     = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysCount; d++) cells.push(d);

  const selectDay = (d) => {
    if (!d) return;
    // Build ISO string from parts — NO new Date() to avoid timezone issues
    const iso = toLocalISO(year, month, d);
    onChange(iso);
    setShow(false);
  };

  const isSelected = (d) => {
    if (!value || !d) return false;
    const raw  = value.includes('T') ? value.split('T')[0] : value;
    const [vy, vm, vd] = raw.split('-').map(Number);
    return vy === year && vm === month + 1 && vd === d;
  };

  const isToday = (d) =>
    d && d === todayD && month === todayM && year === todayY;

  const prevMonth = () => {
    if (month === 0) { setMonth(11); setYear(y => y - 1); }
    else setMonth(m => m - 1);
  };

  const nextMonth = () => {
    if (month === 11) { setMonth(0); setYear(y => y + 1); }
    else setMonth(m => m + 1);
  };

  const applyManual = () => {
    const parts = manual.replace(/\s/g, '').split('-');
    if (
      parts.length === 3 &&
      parts[0].length === 2 &&
      parts[1].length === 2 &&
      parts[2].length === 4
    ) {
      const d   = parseInt(parts[0]);
      const m   = parseInt(parts[1]) - 1;
      const y   = parseInt(parts[2]);
      const max = getDaysInMonth(y, m);
      if (d < 1 || d > max || m < 0 || m > 11) {
        Alert.alert('Invalid', 'Please enter a valid date');
        return;
      }
      const iso = toLocalISO(y, m, d);
      onChange(iso);
      setShow(false);
      setManual('');
    } else {
      Alert.alert('Format Error', 'Enter date as DD-MM-YYYY\nExample: 25-12-2025');
    }
  };

  return (
    <>
      <TouchableOpacity style={styles.trigger} onPress={() => setShow(true)}>
        <Text style={styles.triggerIcon}>📅</Text>
        <Text style={[styles.triggerText, !value && styles.placeholder]}>
          {value ? formatDisplayDate(value) : placeholder}
        </Text>
        {value && (
          <TouchableOpacity onPress={() => onChange(null)}>
            <Text style={styles.clearBtn}>✕</Text>
          </TouchableOpacity>
        )}
      </TouchableOpacity>

      <Modal visible={show} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            {/* Header */}
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Date</Text>
              <TouchableOpacity onPress={() => setShow(false)}>
                <Text style={styles.closeX}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Mode toggle */}
            <View style={styles.modeRow}>
              <TouchableOpacity
                style={[styles.modeBtn, !manMode && styles.modeBtnOn]}
                onPress={() => setManMode(false)}
              >
                <Text style={[styles.modeBtnTxt, !manMode && styles.modeBtnTxtOn]}>
                  📅 Calendar
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modeBtn, manMode && styles.modeBtnOn]}
                onPress={() => setManMode(true)}
              >
                <Text style={[styles.modeBtnTxt, manMode && styles.modeBtnTxtOn]}>
                  ⌨️ Manual
                </Text>
              </TouchableOpacity>
            </View>

            {manMode ? (
              <View style={styles.manualArea}>
                <Text style={styles.manualHint}>
                  Enter date in format: DD-MM-YYYY
                </Text>
                <TextInput
                  style={styles.manualInput}
                  placeholder="e.g. 25-12-2025"
                  placeholderTextColor={COLORS.textMuted}
                  value={manual}
                  onChangeText={setManual}
                  keyboardType="numeric"
                  maxLength={10}
                />
                <TouchableOpacity style={styles.applyBtn} onPress={applyManual}>
                  <Text style={styles.applyBtnTxt}>Apply Date</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                {/* Month/Year navigation */}
                <View style={styles.monthNav}>
                  <TouchableOpacity style={styles.navBtn} onPress={prevMonth}>
                    <Text style={styles.navArrow}>‹</Text>
                  </TouchableOpacity>
                  <Text style={styles.monthYearTxt}>
                    {MONTHS[month]} {year}
                  </Text>
                  <TouchableOpacity style={styles.navBtn} onPress={nextMonth}>
                    <Text style={styles.navArrow}>›</Text>
                  </TouchableOpacity>
                </View>

                {/* Day headers */}
                <View style={styles.dayHeaders}>
                  {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => (
                    <Text key={d} style={styles.dayHeader}>{d}</Text>
                  ))}
                </View>

                {/* Grid */}
                <View style={styles.grid}>
                  {cells.map((d, i) => (
                    <TouchableOpacity
                      key={i}
                      style={[
                        styles.cell,
                        isSelected(d) && styles.cellSelected,
                        isToday(d) && !isSelected(d) && styles.cellToday,
                        !d && styles.cellEmpty,
                      ]}
                      onPress={() => selectDay(d)}
                      disabled={!d}
                      activeOpacity={0.7}
                    >
                      <Text style={[
                        styles.cellTxt,
                        isSelected(d) && styles.cellTxtSelected,
                        isToday(d) && !isSelected(d) && styles.cellTxtToday,
                        !d && { opacity: 0 },
                      ]}>
                        {d || ' '}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}

export function TimePicker({ value, onChange, placeholder = 'Select time' }) {
  const [show,   setShow]   = useState(false);
  const [hour,   setHour]   = useState(7);
  const [minute, setMinute] = useState(0);
  const [isPM,   setIsPM]   = useState(false);

  // Parse existing value into 12h format when opening
  const openPicker = () => {
    if (value) {
      const parts = value.split(':');
      const h24   = parseInt(parts[0]);
      const m     = parseInt(parts[1]) || 0;
      const pm    = h24 >= 12;
      const h12   = h24 === 0 ? 12 : h24 > 12 ? h24 - 12 : h24;
      setHour(h12);
      setMinute(m);
      setIsPM(pm);
    }
    setShow(true);
  };

  const applyTime = () => {
    // Convert 12h to 24h properly
    const time24 = time12to24(hour, minute, isPM);
    onChange(time24);
    setShow(false);
  };

  const HOURS   = Array.from({ length: 12 }, (_, i) => i + 1);
  const MINUTES = [0,5,10,15,20,25,30,35,40,45,50,55];

  return (
    <>
      <TouchableOpacity style={styles.trigger} onPress={openPicker}>
        <Text style={styles.triggerIcon}>⏰</Text>
        <Text style={[styles.triggerText, !value && styles.placeholder]}>
          {value ? formatTime12(value) : placeholder}
        </Text>
        {value && (
          <TouchableOpacity onPress={() => onChange(null)}>
            <Text style={styles.clearBtn}>✕</Text>
          </TouchableOpacity>
        )}
      </TouchableOpacity>

      <Modal visible={show} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={[styles.sheet, { paddingBottom: 32 }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Time</Text>
              <TouchableOpacity onPress={() => setShow(false)}>
                <Text style={styles.closeX}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Live preview */}
            <View style={styles.timePreview}>
              <Text style={styles.timePreviewTxt}>
                {String(hour).padStart(2,'0')}:{String(minute).padStart(2,'0')}
              </Text>
              <View style={styles.ampmGroup}>
                <TouchableOpacity
                  style={[styles.ampmBtn, !isPM && styles.ampmBtnOn]}
                  onPress={() => setIsPM(false)}
                >
                  <Text style={[styles.ampmTxt, !isPM && styles.ampmTxtOn]}>AM</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.ampmBtn, isPM && styles.ampmBtnOn]}
                  onPress={() => setIsPM(true)}
                >
                  <Text style={[styles.ampmTxt, isPM && styles.ampmTxtOn]}>PM</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Converted time display */}
            <Text style={styles.time24Preview}>
              24h: {time12to24(hour, minute, isPM).slice(0, 5)}
            </Text>

            <View style={styles.timeSelRow}>
              {/* Hours */}
              <View style={styles.timeSelCol}>
                <Text style={styles.timeSelLabel}>HOUR</Text>
                <ScrollView
                  style={styles.timeScroll}
                  showsVerticalScrollIndicator={false}
                  nestedScrollEnabled
                >
                  {HOURS.map(h => (
                    <TouchableOpacity
                      key={h}
                      style={[styles.timeItem, hour === h && styles.timeItemOn]}
                      onPress={() => setHour(h)}
                    >
                      <Text style={[styles.timeItemTxt, hour === h && styles.timeItemTxtOn]}>
                        {String(h).padStart(2,'0')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              <Text style={styles.timeSep}>:</Text>

              {/* Minutes */}
              <View style={styles.timeSelCol}>
                <Text style={styles.timeSelLabel}>MIN</Text>
                <ScrollView
                  style={styles.timeScroll}
                  showsVerticalScrollIndicator={false}
                  nestedScrollEnabled
                >
                  {MINUTES.map(m => (
                    <TouchableOpacity
                      key={m}
                      style={[styles.timeItem, minute === m && styles.timeItemOn]}
                      onPress={() => setMinute(m)}
                    >
                      <Text style={[styles.timeItemTxt, minute === m && styles.timeItemTxtOn]}>
                        {String(m).padStart(2,'0')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            </View>

            <TouchableOpacity style={styles.applyBtn} onPress={applyTime}>
              <Text style={styles.applyBtnTxt}>
                Set {String(hour).padStart(2,'0')}:{String(minute).padStart(2,'0')} {isPM ? 'PM' : 'AM'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger:        { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.bgElevated, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.border, paddingHorizontal: 14, paddingVertical: 13 },
  triggerIcon:    { fontSize: 16, marginRight: 10 },
  triggerText:    { flex: 1, fontSize: 14, color: COLORS.textPrimary, fontWeight: '500' },
  placeholder:    { color: COLORS.textMuted },
  clearBtn:       { color: COLORS.textMuted, fontSize: 16, paddingLeft: 8 },
  overlay:        { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet:          { backgroundColor: COLORS.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, borderWidth: 1, borderBottomWidth: 0, borderColor: COLORS.border },
  sheetHeader:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  sheetTitle:     { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  closeX:         { fontSize: 20, color: COLORS.textSecond, padding: 4 },
  modeRow:        { flexDirection: 'row', gap: 8, marginBottom: 16 },
  modeBtn:        { flex: 1, paddingVertical: 9, borderRadius: 10, backgroundColor: COLORS.bgElevated, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  modeBtnOn:      { backgroundColor: COLORS.primaryLight, borderColor: COLORS.primary },
  modeBtnTxt:     { color: COLORS.textSecond, fontWeight: '600', fontSize: 13 },
  modeBtnTxtOn:   { color: COLORS.primary, fontWeight: '700' },
  manualArea:     { paddingVertical: 8 },
  manualHint:     { color: COLORS.textSecond, fontSize: 13, marginBottom: 12, textAlign: 'center' },
  manualInput:    { backgroundColor: COLORS.bgElevated, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.border, padding: 14, fontSize: 22, color: COLORS.textPrimary, textAlign: 'center', letterSpacing: 6, marginBottom: 16, fontWeight: '700' },
  monthNav:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  navBtn:         { padding: 8 },
  navArrow:       { fontSize: 30, color: COLORS.primary, fontWeight: '700' },
  monthYearTxt:   { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary },
  dayHeaders:     { flexDirection: 'row', marginBottom: 6 },
  dayHeader:      { flex: 1, textAlign: 'center', fontSize: 11, color: COLORS.textSecond, fontWeight: '700' },
  grid:           { flexDirection: 'row', flexWrap: 'wrap' },
  cell:           { width: '14.28%', aspectRatio: 1, justifyContent: 'center', alignItems: 'center', borderRadius: 8 },
  cellSelected:   { backgroundColor: COLORS.primary },
  cellToday:      { borderWidth: 1.5, borderColor: COLORS.primary },
  cellEmpty:      {},
  cellTxt:        { fontSize: 14, color: COLORS.textPrimary, fontWeight: '500' },
  cellTxtSelected:{ color: '#fff', fontWeight: '800' },
  cellTxtToday:   { color: COLORS.primary, fontWeight: '700' },
  applyBtn:       { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 16 },
  applyBtnTxt:    { color: '#fff', fontSize: 15, fontWeight: '800' },
  timePreview:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, marginBottom: 4 },
  timePreviewTxt: { fontSize: 48, fontWeight: '800', color: COLORS.primary, letterSpacing: 2 },
  ampmGroup:      { gap: 8 },
  ampmBtn:        { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: COLORS.bgElevated, borderWidth: 1.5, borderColor: COLORS.border },
  ampmBtnOn:      { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  ampmTxt:        { color: COLORS.textSecond, fontWeight: '700', fontSize: 15 },
  ampmTxtOn:      { color: '#fff' },
  time24Preview:  { textAlign: 'center', color: COLORS.textMuted, fontSize: 12, marginBottom: 16, fontWeight: '600' },
  timeSelRow:     { flexDirection: 'row', justifyContent: 'center', gap: 16, alignItems: 'flex-start' },
  timeSelCol:     { alignItems: 'center', width: 80 },
  timeSelLabel:   { color: COLORS.textSecond, fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 8 },
  timeScroll:     { height: 160 },
  timeItem:       { paddingVertical: 9, paddingHorizontal: 16, borderRadius: 10, marginBottom: 3, minWidth: 60, alignItems: 'center' },
  timeItemOn:     { backgroundColor: COLORS.primaryLight },
  timeItemTxt:    { fontSize: 20, color: COLORS.textSecond, fontWeight: '600', textAlign: 'center' },
  timeItemTxtOn:  { color: COLORS.primary, fontWeight: '800' },
  timeSep:        { fontSize: 36, color: COLORS.primary, fontWeight: '800', marginTop: 36 },
});
