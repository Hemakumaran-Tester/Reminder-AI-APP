import React, { useState, useEffect } from 'react';
import { View, TextInput, StyleSheet, TouchableOpacity, Text, Modal } from 'react-native';
import { Calendar } from 'react-native-calendars';
import { COLORS } from '../theme/colors';

export const DatePicker = ({ value, onChange, placeholder }) => {
  const [showModal, setShowModal] = useState(false);
  const [text, setText] = useState('');

  // Sync parent YYYY-MM-DD to DD-MM-YYYY in the text input
  useEffect(() => {
    if (value && value.includes('-')) {
      const parts = value.split('-');
      if (parts.length === 3 && parts[0].length === 4) { // YYYY-MM-DD
        setText(`${parts[2]}-${parts[1]}-${parts[0]}`);
      } else {
        setText(value); 
      }
    } else {
      setText(value || '');
    }
  }, [value]);

  const handleTextChange = (txt) => {
    let clean = txt.replace(/[^0-9-]/g, '');
    // Format mask DD-MM-YYYY
    if (clean.length === 2 && text.length === 1 && !clean.includes('-')) clean += '-';
    else if (clean.length === 5 && text.length === 4 && clean.split('-').length === 2) clean += '-';
    if (clean.length > 10) clean = clean.substring(0, 10);
    
    setText(clean);

    // If fully formed DD-MM-YYYY, convert and broadcast YYYY-MM-DD to parent
    if (clean.length === 10) {
      const p = clean.split('-');
      if (p.length === 3) {
        onChange(`${p[2]}-${p[1]}-${p[0]}`);
      } else {
        onChange(clean);
      }
    } else {
      onChange(clean);
    }
  };

  return (
    <View style={styles.containerRow}>
      <TextInput
        style={styles.inputFlex}
        placeholder={placeholder || 'DD-MM-YYYY'}
        placeholderTextColor={COLORS.textMuted}
        value={text}
        onChangeText={handleTextChange}
        keyboardType="numeric"
        maxLength={10}
      />
      <TouchableOpacity style={styles.iconBtn} onPress={() => setShowModal(true)}>
        <Text style={styles.iconTxt}>📅</Text>
      </TouchableOpacity>

      <Modal visible={showModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Calendar
              current={value && value.length === 10 && value.startsWith('20') ? value : undefined}
              onDayPress={(day) => {
                onChange(day.dateString);
                setShowModal(false);
              }}
              theme={{
                todayTextColor: COLORS.primary,
                selectedDayBackgroundColor: COLORS.primary,
                arrowColor: COLORS.primary,
              }}
            />
            <TouchableOpacity style={styles.closeBtn} onPress={() => setShowModal(false)}>
              <Text style={styles.closeBtnTxt}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

export const TimePicker = ({ value, onChange, placeholder }) => {
  const [text, setText] = useState('');

  // Sync parent HH:MM:00 -> HH:MM in the text field
  useEffect(() => {
    if (value) {
      const parts = String(value).split(':');
      if (parts.length >= 2) {
        setText(`${parts[0]}:${parts[1]}`);
      } else {
        setText(value);
      }
    } else {
      setText('');
    }
  }, [value]);

  const handleTextChange = (txt) => {
    let clean = txt.replace(/[^0-9:]/g, '');
    if (clean.length === 2 && text.length === 1 && !clean.includes(':')) clean += ':';
    if (clean.length > 5) clean = clean.substring(0, 5);

    setText(clean);
    // When time is full HH:MM format, send valid time to parent
    if (clean.length === 5) {
      onChange(`${clean}:00`); 
    } else {
      onChange(clean);
    }
  };

  return (
    <View style={styles.containerRow}>
      <TextInput
        style={styles.inputFlex}
        placeholder={placeholder || 'HH:MM (24-hour)'}
        placeholderTextColor={COLORS.textMuted}
        value={text}
        onChangeText={handleTextChange}
        keyboardType="numeric"
        maxLength={5}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  containerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgElevated,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  inputFlex: {
    flex: 1,
    padding: 16,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  iconBtn: {
    padding: 14,
    borderLeftWidth: 1.5,
    borderLeftColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconTxt: {
    fontSize: 18,
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    backgroundColor: COLORS.bgElevated,
    borderRadius: 16,
    overflow: 'hidden',
    paddingBottom: 10,
  },
  closeBtn: {
    marginTop: 10,
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
    backgroundColor: COLORS.bgElevated,
    borderRadius: 10,
  },
  closeBtnTxt: {
    fontSize: 14,
    color: COLORS.primary,
    fontWeight: '700',
  }
});
