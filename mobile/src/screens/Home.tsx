import React, {useCallback, useRef, useState} from 'react';
import {
  Animated,
  Easing,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import type {BottomTabNavigationProp} from '@react-navigation/bottom-tabs';
import {ArrowUpFromLine, Bell, BookOpen, Briefcase, ChevronRight, Palmtree, Plus, ShieldCheck, TrendingUp, X, Zap} from 'lucide-react-native';

import {api, ApiError, type Insights, type Pot} from '../api/client';
import {formatMinorUnits, greetingFor} from '../api/format';
import {useAuth} from '../auth/AuthContext';
import {PotCard} from '../components/PotCard';
import {PotTile, type TileColors} from '../components/PotTile';
import {Heading, Notice, Screen, Subtext, TestnetBanner} from '../components/ui';
import {getPref, lastSeenKey} from '../storage/prefs';
import {isNotifiable, unreadIds} from './Notifications';
import type {RootStackParamList, TabsParamList} from '../navigation/types';
import {lightPalette, darkPalette, fontSizes, font, spacing, fontWeights, borderRadius} from '../theme';

const CARD_WIDTH = 300;
const CARD_GAP = 12;

export function DashboardScreen() {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const tabs = useNavigation<BottomTabNavigationProp<TabsParamList>>();
  const {state} = useAuth();
  const [pots, setPots] = useState<Pot[]>([]);
  const [total, setTotal] = useState('0');
  const [balance, setBalance] = useState('0');
  const [insights, setInsights] = useState<Insights | null>(null);
  const [unread, setUnread] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fabOpen, setFabOpen] = useState(false);
  const fabAnim = useRef(new Animated.Value(0)).current;

  const toggleFab = useCallback(() => {
    const toValue = fabOpen ? 0 : 1;
    setFabOpen(!fabOpen);
    Animated.timing(fabAnim, {
      toValue,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [fabAnim, fabOpen]);

  const closeFab = useCallback(() => {
    if (fabOpen) {
      setFabOpen(false);
      Animated.timing(fabAnim, {
        toValue: 0,
        duration: 160,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }
  }, [fabAnim, fabOpen]);

  const load = useCallback(async () => {
    if (state.status !== 'signed-in') {
      return;
    }
    setRefreshing(true);
    setError(null);
    try {
      const [result, insightResult, activityResult, walletResult] = await Promise.all([
        api.pots(state.token),
        api.insights(state.token),
        api.activity(state.token),
        api.wallet(state.token).catch(() => null),
      ]);
      setPots(result.pots);
      setTotal(result.totalBalanceMinor);
      setInsights(insightResult);
      const seen = await getPref(lastSeenKey(state.profile.id));
      const notifiable = activityResult.activities.filter(entry => isNotifiable(entry.type));
      setUnread(unreadIds(notifiable, seen).size);
      if (walletResult) {
        setBalance(walletResult.balanceMinor);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load your pots.');
    } finally {
      setRefreshing(false);
    }
  }, [state]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const firstName = state.status === 'signed-in' ? state.profile.firstName : '';
  const closest = insights?.closestGoal ?? null;
  const initial = (firstName || 'S').charAt(0).toUpperCase();

  const goAction = useCallback(
    (screen: 'CreatePot' | 'Rules') => {
      closeFab();
      navigation.navigate(screen);
    },
    [closeFab, navigation],
  );

  return (
    <Screen palette={palette}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}>
        <View style={styles.topBar}>
          <View style={styles.identity}>
            <TouchableOpacity
              style={[styles.avatar, {backgroundColor: palette.accentSoft}]}
              onPress={() => tabs.navigate('Profile')}
              accessibilityRole="button"
              accessibilityLabel="Open profile">
              <Text style={[styles.avatarText, {color: palette.accent}]}>{initial}</Text>
            </TouchableOpacity>
            <View>
              <Text style={[styles.greetingSmall, {color: palette.textSecondary}]}>{greetingFor()}</Text>
              <Text style={[styles.greetingName, {color: palette.textPrimary}]}>{firstName || 'saver'}</Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.bell}
            onPress={() => navigation.navigate('Notifications')}
            accessibilityRole="button"
            accessibilityLabel="Notifications">
            <Bell color={palette.textPrimary} size={22} />
            {unread > 0 ? <View style={[styles.badge, {backgroundColor: palette.destructive}]} /> : null}
          </TouchableOpacity>
        </View>
        <View style={styles.hero}>
          <Text style={styles.heroEyebrow}>TOTAL SAVINGS</Text>
          <Text style={styles.heroTotal}>{formatMinorUnits(total)}</Text>
          <View style={styles.balanceRow}>
            <Text style={styles.balanceLabel}>Balance</Text>
            <Text style={styles.balanceValue}>{formatMinorUnits(balance)}</Text>
          </View>
          {insights ? (
            <View style={styles.heroMeta}>
              <TrendingUp color="#8FE3B0" size={15} />
              <Text style={styles.heroMetaText}>
                {formatMinorUnits(insights.monthToDateMinor)} saved this month
                {insights.activePots > 0
                  ? ` · ${insights.activePots} ${insights.activePots === 1 ? 'pot' : 'pots'}`
                  : ''}
              </Text>
            </View>
          ) : null}
          <View style={styles.heroActions}>
            <TouchableOpacity
              style={styles.heroAdd}
              onPress={() => navigation.navigate('TopUp')}
              accessibilityRole="button"
              accessibilityLabel="Add money">
              <Plus color="#0C3B2E" size={17} strokeWidth={2.5} />
              <Text style={styles.heroAddText}>Add</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.heroWithdraw}
              onPress={() => navigation.navigate('WithdrawChoice')}
              accessibilityRole="button"
              accessibilityLabel="Withdraw">
              <ArrowUpFromLine color="#FFFFFF" size={17} strokeWidth={2.5} />
              <Text style={styles.heroWithdrawText}>Withdraw</Text>
            </TouchableOpacity>
          </View>
        </View>

        {error ? <Notice palette={palette} tone="error" text={error} /> : null}

        <View style={styles.sectionRow}>
          <Text style={[styles.section, {color: palette.textSecondary}]}>YOUR POTS</Text>
          {pots.length > 0 ? (
            <TouchableOpacity
              style={styles.seeAll}
              onPress={() => tabs.navigate('Pots')}
              accessibilityRole="button"
              accessibilityLabel="See all pots">
              <Text style={[styles.seeAllText, {color: palette.accent}]}>See all</Text>
              <ChevronRight color={palette.accent} size={15} />
            </TouchableOpacity>
          ) : null}
        </View>
        {pots.length === 0 && !refreshing ? (
          <View style={styles.empty}>
            <Subtext
              palette={palette}
              text="You haven't created a Pot yet. Create your first Pot and start working toward something that matters."
            />
          </View>
        ) : (
          <FlatList
            data={pots}
            keyExtractor={pot => pot.id}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={CARD_WIDTH + CARD_GAP}
            decelerationRate="fast"
            contentContainerStyle={styles.carousel}
            renderItem={({item}) => (
              <View style={styles.cardWrap}>
                <PotCard
                  palette={palette}
                  pot={item}
                  onPress={() => navigation.navigate('PotDetail', {potId: item.id})}
                />
              </View>
            )}
          />
        )}

        {closest ? (
          <View
            style={[
              styles.nudge,
              {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault},
            ]}>
            <Zap color={palette.accent} size={17} />
            <Text style={[styles.nudgeText, {color: palette.textPrimary}]}>
              {closest.name} is closest at {closest.progress ?? 0}%
              {closest.pacing
                ? ` · ${formatMinorUnits(closest.pacing.weeklyMinor)}/week to finish`
                : ''}
            </Text>
          </View>
        ) : null}

        <TestnetBanner palette={palette} />
      </ScrollView>
      <View style={styles.fabZone} pointerEvents="box-none">
        {fabOpen ? (
          <Animated.View
            style={[
              styles.fabItem,
              {
                opacity: fabAnim,
                transform: [
                  {
                    translateY: fabAnim.interpolate({inputRange: [0, 1], outputRange: [12, 0]}),
                  },
                ],
              },
            ]}>
            <Text style={styles.fabLabel}>Savings Rules</Text>
            <TouchableOpacity
              style={[styles.fabMini, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}
              onPress={() => goAction('Rules')}
              accessibilityRole="button"
              accessibilityLabel="Open savings rules">
              <Zap color={palette.accent} size={19} />
            </TouchableOpacity>
          </Animated.View>
        ) : null}
        {fabOpen ? (
          <Animated.View
            style={[
              styles.fabItem,
              {
                opacity: fabAnim,
                transform: [
                  {
                    translateY: fabAnim.interpolate({inputRange: [0, 1], outputRange: [12, 0]}),
                  },
                ],
              },
            ]}>
            <Text style={styles.fabLabel}>Create Pot</Text>
            <TouchableOpacity
              style={[styles.fabMini, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}
              onPress={() => goAction('CreatePot')}
              accessibilityRole="button"
              accessibilityLabel="Create pot">
              <Plus color={palette.accent} size={19} strokeWidth={2.5} />
            </TouchableOpacity>
          </Animated.View>
        ) : null}
        <TouchableOpacity
          style={[styles.fabMain, {backgroundColor: palette.accent}]}
          onPress={toggleFab}
          accessibilityRole="button"
          accessibilityLabel={fabOpen ? 'Close quick actions' : 'Open quick actions'}>
          {fabOpen ? (
            <X color="#FFFFFF" size={22} strokeWidth={2.5} />
          ) : (
            <Plus color="#FFFFFF" size={22} strokeWidth={2.5} />
          )}
        </TouchableOpacity>
      </View>
    </Screen>
  );
}

const SUGGESTIONS: {name: string; blurb: string; icon: 'shield' | 'book' | 'palmtree' | 'briefcase'}[] = [
  {name: 'Emergency Fund', blurb: 'Cover 3 months of expenses', icon: 'shield'},
  {name: 'School Fees', blurb: 'Next term, sorted early', icon: 'book'},
  {name: 'Holiday', blurb: 'December getaway fund', icon: 'palmtree'},
  {name: 'Business Float', blurb: 'Stock top-up reserve', icon: 'briefcase'},
];

function SuggestionIcon({color, icon}: {color: string; icon: (typeof SUGGESTIONS)[number]['icon']}) {
  if (icon === 'book') {
    return <BookOpen color={color} size={20} />;
  }
  if (icon === 'palmtree') {
    return <Palmtree color={color} size={20} />;
  }
  if (icon === 'briefcase') {
    return <Briefcase color={color} size={20} />;
  }
  return <ShieldCheck color={color} size={20} />;
}

export function PotsScreen() {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {state} = useAuth();
  const [pots, setPots] = useState<Pot[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (state.status !== 'signed-in') {
      return;
    }
    setRefreshing(true);
    try {
      const result = await api.pots(state.token);
      setPots(result.pots);
    } catch {
      // Dashboard surfaces errors; keep this list quiet on failures.
    } finally {
      setRefreshing(false);
    }
  }, [state]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const tiles: TileColors[] = [
    {background: palette.accentSoft, ink: palette.accent},
    {background: palette.goldSoft, ink: palette.gold},
    {background: palette.skySoft, ink: palette.sky},
    {background: palette.surfaceOverlay, ink: palette.textSecondary},
  ];

  return (
    <Screen palette={palette}>
      <FlatList
        data={pots}
        keyExtractor={pot => pot.id}
        numColumns={2}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
        ListHeaderComponent={
          <Heading palette={palette} text="Your Pots" fontSize={fontSizes.lg} fontWeight={fontWeights.medium} />
        }
        renderItem={({item, index}) => (
          <View style={styles.gridItem}>
            <PotTile
              palette={palette}
              pot={item}
              colors={tiles[index % tiles.length] ?? tiles[0]!}
              onPress={() => navigation.navigate('PotDetail', {potId: item.id})}
            />
          </View>
        )}
        ListFooterComponent={
          <View>
            <Text style={[styles.section, {color: palette.textSecondary, marginTop: spacing.xl}]}>
              SUGGESTED FOR YOU
            </Text>
            <FlatList
              data={SUGGESTIONS}
              keyExtractor={item => item.name}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.carousel}
              renderItem={({item}) => (
                <TouchableOpacity
                  style={[
                    styles.suggestion,
                    {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault},
                  ]}
                  onPress={() => navigation.navigate('CreatePot')}
                  accessibilityRole="button"
                  accessibilityLabel={`Create ${item.name} pot`}>
                  <View style={[styles.suggestionIcon, {backgroundColor: palette.accentSoft}]}>
                    <SuggestionIcon color={palette.accent} icon={item.icon} />
                  </View>
                  <Text style={[styles.suggestionName, {color: palette.textPrimary}]}>{item.name}</Text>
                  <Text style={[styles.suggestionBlurb, {color: palette.textSecondary}]}>{item.blurb}</Text>
                  <View style={styles.suggestionAdd}>
                    <Plus color={palette.accent} size={15} strokeWidth={2.5} />
                    <Text style={[styles.suggestionAddText, {color: palette.accent}]}>Start saving</Text>
                  </View>
                </TouchableOpacity>
              )}
            />
            <TouchableOpacity
              style={[styles.action, {backgroundColor: palette.accent, marginTop: spacing.lg}]}
              onPress={() => navigation.navigate('CreatePot')}
              accessibilityRole="button"
              accessibilityLabel="Create Pot">
              <View style={styles.actionContent}>
                <Plus color="#FFFFFF" size={17} strokeWidth={2.5} />
                <Text style={styles.actionText}>Create Pot</Text>
              </View>
            </TouchableOpacity>
          </View>
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 120,
  },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  avatar: {
    alignItems: 'center',
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  avatarText: {
    fontFamily: font.display,
    fontSize: fontSizes.xl,
    fontWeight: fontWeights.semibold,
  },
  bell: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  badge: {
    borderRadius: 5,
    height: 10,
    position: 'absolute',
    right: 10,
    top: 10,
    width: 10,
  },
  hero: {
    backgroundColor: '#0C3B2E',
    borderRadius: borderRadius.lg,
    marginTop: spacing.sm,
    padding: spacing.xl,
  },
  identity: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  greetingSmall: {
    fontFamily: font.family,
    fontSize: fontSizes.sm,
  },
  greetingName: {
    fontFamily: font.display,
    fontSize: fontSizes.lg,
    fontWeight: fontWeights.semibold,
  },
  heroEyebrow: {
    color: '#8FE3B0',
    fontFamily: font.family,
    fontSize: fontSizes.xs,
    fontWeight: fontWeights.semibold,
    letterSpacing: 1.5,
  },
  heroTotal: {
    color: '#FFFFFF',
    fontFamily: font.display,
    fontSize: 44,
    fontWeight: fontWeights.semibold,
    letterSpacing: -0.5,
    marginTop: spacing.xs,
  },
  heroMeta: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: borderRadius.pill,
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignSelf: 'flex-start',
  },
  heroMetaText: {
    color: '#FFFFFF',
    fontFamily: font.family,
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.medium,
  },
  balanceRow: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: borderRadius.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  balanceLabel: {
    color: '#CCEEDC',
    fontFamily: font.family,
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.medium,
  },
  balanceValue: {
    color: '#FFFFFF',
    fontFamily: font.display,
    fontSize: fontSizes.lg,
    fontWeight: fontWeights.semibold,
  },
  heroActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  heroAdd: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.md,
    flex: 1,
    flexDirection: 'row',
    gap: spacing.xs,
    justifyContent: 'center',
    paddingVertical: spacing.md,
  },
  heroAddText: {
    color: '#0C3B2E',
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
  },
  heroWithdraw: {
    alignItems: 'center',
    borderColor: 'rgba(255, 255, 255, 0.45)',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    gap: spacing.xs,
    justifyContent: 'center',
    paddingVertical: spacing.md,
  },
  heroWithdrawText: {
    color: '#FFFFFF',
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
  },
  section: {
    fontFamily: font.family,
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.semibold,
    letterSpacing: 1.5,
  },
  sectionRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.xl,
  },
  seeAll: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  seeAllText: {
    fontFamily: font.family,
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.semibold,
  },
  empty: {
    marginTop: spacing.xs,
  },
  carousel: {
    paddingRight: spacing.xl,
  },
  cardWrap: {
    marginRight: CARD_GAP,
    width: CARD_WIDTH,
  },
  gridRow: {
    gap: CARD_GAP,
    marginTop: spacing.sm,
  },
  gridItem: {
    flex: 1,
  },
  suggestion: {
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    marginRight: CARD_GAP,
    padding: spacing.lg,
    width: 220,
  },
  suggestionIcon: {
    alignItems: 'center',
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  suggestionName: {
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
    marginTop: spacing.sm,
  },
  suggestionBlurb: {
    fontFamily: font.family,
    fontSize: fontSizes.sm,
    marginTop: spacing.xs,
  },
  suggestionAdd: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  suggestionAddText: {
    fontFamily: font.family,
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.semibold,
  },
  nudge: {
    alignItems: 'center',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
  nudgeText: {
    flex: 1,
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.medium,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  action: {
    alignItems: 'center',
    borderRadius: borderRadius.md,
    flex: 1,
    paddingVertical: spacing.md,
  },
  actionContent: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
  },
  actionText: {
    color: '#FFFFFF',
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
  },
  actionTextDark: {
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
  },
  fabZone: {
    alignItems: 'flex-end',
    bottom: 104,
    gap: spacing.sm,
    position: 'absolute',
    right: spacing.lg,
  },
  fabItem: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  fabLabel: {
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    borderRadius: borderRadius.pill,
    color: '#FFFFFF',
    fontFamily: font.family,
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.medium,
    overflow: 'hidden',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  fabMini: {
    alignItems: 'center',
    borderRadius: 28,
    borderWidth: 1,
    height: 56,
    justifyContent: 'center',
    width: 56,
  },
  fabMain: {
    alignItems: 'center',
    borderRadius: 32,
    height: 64,
    justifyContent: 'center',
    width: 64,
  },
});
