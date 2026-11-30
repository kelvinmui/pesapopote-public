import React, {useCallback, useState} from 'react';
import {Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';

import {api, ApiError, type Pot} from '../api/client';
import {useAuth} from '../auth/AuthContext';
import {Jar} from '../components/Jar';
import {ArchTile, T, TAB_SCREEN_BOTTOM, Tile, useTopPad} from '../components/kit';
import {kes} from '../data/visual';
import {flags} from '../flags';
import {Icon} from '../Icon';
import type {IconName} from '../icons';
import type {RootStackParamList} from '../navigation/types';
import {color, font} from '../theme';

const IDEAS: readonly (readonly [IconName, string, string, string, string])[] = [
  ['rent', 'Rent', 'Next month, sorted early', color.bahari, color.paper],
  ['travel', 'December holiday', 'Diani by the sea', color.zafarani, color.ink],
  ['business', 'Business float', 'Stock top-up reserve', color.mwitu, color.paper],
];

export function PotsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {state} = useAuth();
  const top = useTopPad();
  const jarWidth = Math.floor((useWindowDimensions().width - 50) / 2);
  const [pots, setPots] = useState<Pot[]>([]);
  const [total, setTotal] = useState('0');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (state.status !== 'signed-in') {
      return;
    }
    setRefreshing(true);
    setError(null);
    try {
      const result = await api.pots(state.token);
      setPots(result.pots);
      setTotal(result.totalBalanceMinor);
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

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{paddingTop: top, paddingBottom: TAB_SCREEN_BOTTOM}}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={color.muted} />}>
      <View style={styles.header}>
        <T style={styles.title}>Pots</T>
        <Pressable
          onPress={() => navigation.navigate('CreatePot')}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="New pot"
          style={styles.newPot}>
          <Icon name="add" size={15} color={color.cream} strokeWidth={2.6} />
          <T style={styles.newPotText}>New pot</T>
        </Pressable>
      </View>
      <T style={styles.summary}>
        KES {kes(total)} across {pots.length} {pots.length === 1 ? 'pot' : 'pots'}
      </T>
      {error ? <T style={[styles.summary, {color: color.udongo}]}>{error}</T> : null}
      <View style={styles.grid}>
        {pots.map(p => (
          <Jar key={p.id} pot={p} size="grid" width={jarWidth} onPress={() => navigation.navigate('PotDetail', {potId: p.id})} />
        ))}
      </View>

      {flags.chama ? (
        <>
          <View style={styles.chamaHead}>
            <T style={styles.h2}>Chama pots</T>
            <View style={styles.badge}>
              <T style={styles.badgeText}>NEW</T>
            </View>
          </View>
          <View style={styles.chamaCard}>
            <ArchTile icon="chama" bg={color.bahari} fg={color.paper} width={52} height={58} />
            <T style={styles.chamaText}>Save together with your chama. Coming soon.</T>
          </View>
        </>
      ) : null}

      <T style={[styles.h2, styles.ideasHead]}>Ideas for you</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.ideas}>
        {IDEAS.map(([category, name, blurb, bg, fg]) => (
          <Pressable
            key={category}
            onPress={() => navigation.navigate('CreatePot', {category})}
            accessibilityRole="button"
            accessibilityLabel={`${name}. ${blurb}. Start saving`}
            style={styles.idea}>
            <Tile icon={category} bg={bg} fg={fg} size={44} radius={14} iconSize={21} />
            <T style={styles.ideaName}>{name}</T>
            <T style={styles.ideaBlurb}>{blurb}</T>
            <T style={styles.ideaLink}>Start saving →</T>
          </Pressable>
        ))}
      </ScrollView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: color.cream},
  header: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4, paddingHorizontal: 20},
  title: {fontFamily: font.display, fontSize: 30, lineHeight: 31.5, letterSpacing: -0.6},
  newPot: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: color.ink,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  newPotText: {fontFamily: font.bodyBold, fontSize: 13, lineHeight: 13, color: color.cream},
  summary: {fontFamily: font.bodyMedium, fontSize: 13, lineHeight: 18.2, color: color.muted, paddingTop: 8, paddingHorizontal: 20},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 18, paddingHorizontal: 20},
  h2: {fontFamily: font.display, fontSize: 20, lineHeight: 20},
  chamaHead: {flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingTop: 28, paddingHorizontal: 20, paddingBottom: 12},
  badge: {backgroundColor: color.bahari, borderRadius: 6, paddingVertical: 4, paddingHorizontal: 6},
  badgeText: {fontFamily: font.bodyBold, fontSize: 9.5, lineHeight: 9.5, letterSpacing: 1.33, color: color.paper},
  chamaCard: {
    marginHorizontal: 20,
    borderRadius: 22,
    backgroundColor: color.paper,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  chamaText: {flex: 1, fontFamily: font.bodyMedium, fontSize: 13, lineHeight: 18.2, color: color.body2},
  ideasHead: {paddingTop: 28, paddingHorizontal: 20, paddingBottom: 12},
  ideas: {gap: 10, paddingHorizontal: 20},
  idea: {width: 170, borderRadius: 22, backgroundColor: color.paper, padding: 16},
  ideaName: {fontFamily: font.bodyBold, fontSize: 14, lineHeight: 16.8, marginTop: 12},
  ideaBlurb: {fontFamily: font.bodyMedium, fontSize: 12, lineHeight: 16.8, color: color.muted, marginTop: 4},
  ideaLink: {fontFamily: font.bodyBold, fontSize: 12.5, lineHeight: 12.5, color: color.udongo, marginTop: 12},
});
