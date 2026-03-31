import React, { useState, useEffect } from 'react';
import { View, StyleSheet, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import CalendarScreen  from '../screens/CalendarScreen';
import SummaryScreen   from '../screens/SummaryScreen';
import VoiceChatScreen from '../screens/VoiceChatScreen';
import AppHeader       from '../components/AppHeader';
import { COLORS }      from '../theme/colors';

export default function MainTabs({ navigation }) {
  const [activeTab, setActiveTab] = useState('Calendar');
  const insets = useSafeAreaInsets();

  // Create fake tabs object structurally matching React Navigation,
  // so AppHeader's <TopMenu> component renders perfectly seamlessly.
  const fakeTabs = {
    state: {
      index: activeTab === 'Calendar' ? 0 : activeTab === 'Summary' ? 1 : 2,
      routes: [
        { key: 'Calendar', name: 'Calendar' },
        { key: 'Summary',  name: 'Summary' },
        { key: 'Voice',    name: 'Voice' }
      ]
    },
    descriptors: {
      Calendar: { options: { tabBarLabel: 'Calendar' } },
      Summary:  { options: { tabBarLabel: 'Summary' } },
      Voice:    { options: { tabBarLabel: 'Voice AI' } }
    },
    navigation: {
      emit: () => ({ defaultPrevented: false }),
      navigate: (name) => setActiveTab(name)
    }
  };

  return (
    <View style={[styles.container, { paddingBottom: insets.bottom }]}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />
      
      {/* AppHeader sits perfectly at the physical top of the screen */}
      <AppHeader tabs={fakeTabs} />
      
      <View style={styles.content}>
        {/* Fake 'Screens' rendered dynamically preserves their specific state */}
        <View style={[styles.screen, { display: activeTab === 'Calendar' ? 'flex' : 'none' }]}>
          <CalendarScreen navigation={navigation} isActive={activeTab === 'Calendar'} />
        </View>
        <View style={[styles.screen, { display: activeTab === 'Summary' ? 'flex' : 'none' }]}>
          <SummaryScreen navigation={navigation} isActive={activeTab === 'Summary'} />
        </View>
        <View style={[styles.screen, { display: activeTab === 'Voice' ? 'flex' : 'none' }]}>
          <VoiceChatScreen navigation={navigation} isActive={activeTab === 'Voice'} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content:   { flex: 1, backgroundColor: COLORS.bg, overflow: 'hidden' },
  screen:    { flex: 1 }
});
