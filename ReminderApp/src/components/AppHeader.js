import React, { useContext, useState, useEffect } from 'react';
import {
  View, Text, StyleSheet,
  StatusBar, Alert, Platform, Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../theme/colors';
import { AuthContext } from '../context/AuthContext';
import AnimatedButton from './AnimatedButton';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

const { width: SW } = Dimensions.get('window');
const scale = (size) => Math.round(size * (SW / 375)); // base on iPhone SE width

const getGreeting = (hour) => {
  if (hour >= 5 && hour < 12) return 'Good Morning,';
  if (hour >= 12 && hour < 17) return 'Good Afternoon,';
  if (hour >= 17 && hour < 21) return 'Good Evening,';
  return 'Good Night,';
};

export default function AppHeader({ title, navigation, showBack = false, tabs = null }) {
  const { user, logout } = useContext(AuthContext);
  const [now, setNow] = useState(new Date());
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000); // Update every second
    return () => clearInterval(timer);
  }, []);

  const handleLogout = () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Logout', style: 'destructive', onPress: () => logout() },
      ]
    );
  };

  const greeting = getGreeting(now.getHours());

  const TopMenu = () => {
    if (!tabs) return null;
    const { state, descriptors, navigation: tabNav } = tabs;
    return (
      <View style={styles.tabContainer}>
        <View style={styles.tabRow}>
          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const label = options.tabBarLabel || route.name;
            const isFocused = state.index === index;

            const onPress = () => {
              const event = tabNav.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!isFocused && !event.defaultPrevented) {
                tabNav.navigate(route.name);
              }
            };

            return (
              <AnimatedButton
                key={route.key}
                onPress={onPress}
                style={[styles.tabBtn, isFocused && styles.tabBtnActive]}
              >
                <Text style={[styles.tabTxt, isFocused && styles.tabTxtActive]}>
                  {label}
                </Text>
              </AnimatedButton>
            );
          })}
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.safe, { paddingTop: insets.top }]}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />
      <View style={styles.header}>
        {/* Topmost User & Date/Time Row */}
        <View style={styles.sysRow}>
          <View style={styles.userCol}>
            <Text style={styles.greeting}>{greeting}</Text>
            <Text style={styles.userName} numberOfLines={1}>{user?.name || 'User'}</Text>
          </View>
          <View style={styles.headerActions}>
            <View style={styles.dateTimeCol}>
              <Text style={styles.dateText}>
                {now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
              </Text>
              <Text style={styles.timeText}>
                {now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true })}
              </Text>
            </View>
            <AnimatedButton style={styles.iconAction} onPress={handleLogout}>
              <Icon name="logout-variant" size={scale(18)} color={COLORS.error} />
            </AnimatedButton>
          </View>
        </View>

        {/* Title / Back Row if standard screen */}
        {!tabs && (
          <View style={styles.titleRow}>
            {(showBack || navigation?.canGoBack()) && (
              <AnimatedButton style={styles.backBtn} onPress={() => navigation?.goBack()}>
                <Icon name="chevron-left" size={scale(26)} color={COLORS.textPrimary} />
              </AnimatedButton>
            )}
            <Text style={styles.title}>{title || 'AI Reminder'}</Text>
          </View>
        )}

        {/* Top Menu Tabs */}
        {tabs && <TopMenu />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    backgroundColor: COLORS.bg,
  },
  header: {
    backgroundColor: COLORS.bg,
    paddingHorizontal: scale(22),
    paddingBottom: scale(14),
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  sysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: scale(8),
    marginBottom: scale(16),
  },
  userCol: {
    flex: 1,
    marginRight: 12,
  },
  greeting: {
    fontSize: scale(12),
    color: COLORS.textSecond,
    fontWeight: '600',
    marginBottom: 2,
  },
  userName: {
    color: COLORS.textPrimary,
    fontSize: scale(20),
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dateTimeCol: {
    alignItems: 'flex-end',
    marginRight: scale(10),
  },
  dateText: {
    fontSize: scale(11),
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  timeText: {
    fontSize: scale(14),
    color: COLORS.primary,
    fontWeight: '800',
    marginTop: -1,
    letterSpacing: 0.3,
  },
  iconAction: {
    width: scale(40),
    height: scale(40),
    borderRadius: scale(13),
    backgroundColor: COLORS.bgSoft,
    justifyContent: 'center',
    alignItems: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    marginRight: 12,
    marginLeft: -8,
  },
  title: {
    fontSize: scale(22),
    fontWeight: '900',
    color: COLORS.textPrimary,
    letterSpacing: -0.5,
  },
  tabContainer: {
    backgroundColor: COLORS.bgSoft,
    borderRadius: scale(14),
    padding: 4,
  },
  tabRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabBtn: {
    flex: 1,
    paddingVertical: scale(9),
    alignItems: 'center',
    borderRadius: scale(11),
  },
  tabBtnActive: {
    backgroundColor: COLORS.bg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  tabTxt: {
    fontSize: scale(13),
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  tabTxtActive: {
    color: COLORS.primary,
    fontWeight: '800',
  },
});

