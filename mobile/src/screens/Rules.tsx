import React, {useCallback, useEffect, useState} from 'react';
import {Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View} from 'react-native';
import {type RouteProp, useFocusEffect, useNavigation, useRoute} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';

import {api, ApiError, type Pot, type SavingsRule} from '../api/client';
import {useAuth} from '../auth/AuthContext';
import {
  CircleButton,
  Eyebrow,
  T,
  TAB_SCREEN_BOTTOM,
  Tile,
  Toggle,
  useBottomPad,
  useToast,
  useTopPad,
} from '../components/kit';
import {groupDigits, kes, ordinal, potIcon, ruleVisual} from '../data/visual';
import {Icon} from '../Icon';
import type {IconName} from '../icons';
import type {RootStackParamList} from '../navigation/types';
import {color, font} from '../theme';

type Nav = NativeStackNavigationProp<RootStackParamList>;
const isProcessing = (result: unknown): boolean => (result as {processing?: boolean}).processing === true;

export function AutopilotScreen() {
  const navigation = useNavigation<Nav>();
  const {state} = useAuth();
  const toast = useToast();
  const top = useTopPad();
  const [rules, setRules] = useState<SavingsRule[]>([]);
  const [autoSavedMinor, setAutoSavedMinor] = useState<string | undefined>();
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (state.status !== 'signed-in') {
      return;
    }
    try {
      const [result, insights] = await Promise.all([
        api.rules(state.token),
        api.insights(state.token).catch(() => null),
      ]);
      setRules(result.rules);
      setAutoSavedMinor(insights?.autoSavedThisMonthMinor);
      setLoaded(true);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not load your rules.');
    }
  }, [state, toast]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function onToggle(rule: SavingsRule) {
    if (state.status !== 'signed-in' || busyId) {
      return;
    }
    setBusyId(rule.id);
    try {
      const result = await api.toggleRule(state.token, rule.id, !rule.active);
      toast(
        isProcessing(result)
          ? 'Still processing — the rule update will apply once confirmed.'
          : rule.active
          ? 'Rule paused.'
          : 'Rule back on.',
      );
      await load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not update the rule.');
    } finally {
      setBusyId(null);
    }
  }

  const active = rules.filter(r => r.active).length;
  const month = new Date().toLocaleDateString('en-GB', {month: 'long', timeZone: 'Africa/Nairobi'}).toUpperCase();

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{paddingTop: top, paddingBottom: TAB_SCREEN_BOTTOM}}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={color.udongo} />}>
      <View style={styles.head}>
        <T style={styles.title}>Autopilot</T>
        <Pressable
          onPress={() => navigation.navigate('CreateRule')}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="New rule"
          style={styles.newRule}>
          <Icon name="add" size={15} color={color.cream} strokeWidth={2.6} />
          <T style={styles.newRuleText}>New rule</T>
        </Pressable>
      </View>
      <T style={styles.sub}>Tell your money what to do, once.</T>

      <View style={styles.hero}>
        <View style={styles.heroArch} />
        <Eyebrow size={10.5} style={{color: color.zafarani}}>
          SAVED FOR YOU IN {month}
        </Eyebrow>
        <T numberOfLines={1} adjustsFontSizeToFit style={styles.heroAmount}>
          KES {kes(autoSavedMinor ?? '0')}
        </T>
        <T style={styles.heroSub}>
          Without you lifting a finger. {active} {active === 1 ? 'rule' : 'rules'} on.
        </T>
      </View>

      <View style={styles.list}>
        {rules.map(rule => {
          const v = ruleVisual(rule);
          return (
            <View key={rule.id} style={styles.card}>
              <View style={styles.cardRow}>
                <Tile icon={v.icon} bg={v.tile} fg={v.tileFg} size={44} radius={14} iconSize={21} />
                <View style={styles.cardText}>
                  <Eyebrow size={10} tracking={0.14}>
                    {v.kindCaps}
                  </Eyebrow>
                  <T style={styles.cardTitle}>{v.title}</T>
                </View>
                <Toggle on={rule.active} onPress={() => onToggle(rule)} label={v.title} />
              </View>
              <View style={styles.cardFoot}>
                <T style={[styles.cardFootText, {color: color.muted}]}>Into</T>
                <T numberOfLines={1} style={[styles.cardFootText, styles.cardFootValue]}>
                  {rule.destinationName} · {v.state}
                </T>
              </View>
            </View>
          );
        })}
        {loaded && rules.length === 0 ? (
          <View style={styles.card}>
            <T style={styles.cardTitle}>No rules yet</T>
            <T style={styles.emptyText}>Create one so every deposit saves a little extra automatically.</T>
          </View>
        ) : null}
      </View>
      <T style={styles.note}>Rules run on the Pot Engine contract, so they work even when the app is closed.</T>
    </ScrollView>
  );
}

function Pill({
  label,
  on,
  onPress,
  height = 44,
  fontSize = 14,
  icon,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  height?: number;
  fontSize?: number;
  icon?: IconName;
}) {
  const fg = on ? color.cream : color.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{selected: on}}
      style={[
        styles.pill,
        {height, borderRadius: height / 2, backgroundColor: on ? color.ink : color.paper},
        icon ? styles.pillWithIcon : styles.pillFlex,
      ]}>
      {icon ? <Icon name={icon} size={17} color={fg} /> : null}
      <T numberOfLines={1} style={{fontFamily: font.bodyBold, fontSize, lineHeight: fontSize + 4, color: fg}}>
        {label}
      </T>
    </Pressable>
  );
}

const KINDS = [
  ['pct', 'Percentage'],
  ['payday', 'Payday'],
] as const;

export function CreateRuleScreen() {
  const navigation = useNavigation<Nav>();
  const {params} = useRoute<RouteProp<RootStackParamList, 'CreateRule'>>();
  const {state} = useAuth();
  const toast = useToast();
  const top = useTopPad();
  const bottom = useBottomPad();
  const [kind, setKind] = useState<'pct' | 'payday'>('pct');
  const [pct, setPct] = useState(10);
  const [day, setDay] = useState(25);
  const [amount, setAmount] = useState('');
  const [pots, setPots] = useState<Pot[]>([]);
  const [destId, setDestId] = useState(params?.potId);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (state.status !== 'signed-in') {
      return;
    }
    api
      .pots(state.token)
      .then(result => setPots(result.pots))
      .catch((err: unknown) => toast(err instanceof ApiError ? err.message : 'Could not load your pots.'));
  }, [state, toast]);

  const dest = pots.find(p => p.id === destId) ?? pots[0];
  const destName = dest?.name ?? '…';
  const amt = BigInt(amount || '0');
  const isPct = kind === 'pct';

  async function onActivate() {
    if (state.status !== 'signed-in' || pending) {
      return;
    }
    if (!isPct && amt === 0n) {
      toast('Enter an amount for your payday deposit.');
      return;
    }
    if (!dest) {
      toast('Choose a pot first.');
      return;
    }
    setPending(true);
    try {
      const result = isPct
        ? await api.createRule(state.token, pct * 100, dest.id)
        : await api.createPaydayRule(state.token, amt.toString(), day, dest.id);
      toast(
        isProcessing(result)
          ? 'Still processing — your rule will activate once confirmed.'
          : 'Rule activated. It runs on your next deposit.',
      );
      navigation.popTo('Tabs', {screen: 'Autopilot'});
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not create the rule.');
      setPending(false);
    }
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.grow, {paddingTop: top, paddingBottom: bottom}]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets>
      <View style={styles.header}>
        <CircleButton kind="close" onPress={() => navigation.goBack()} />
        <T style={styles.headerTitle}>New Autopilot rule</T>
        <View style={styles.headerSpacer} />
      </View>
      <View style={[styles.segments, styles.kinds]}>
        {KINDS.map(([key, label]) => (
          <Pill key={key} label={label} on={kind === key} onPress={() => setKind(key)} />
        ))}
      </View>

      {isPct ? (
        <>
          <T style={styles.sentence}>
            Whenever I add money, save <T style={styles.accent}>{pct}%</T> into{' '}
            <T style={styles.accent}>{destName}</T>.
          </T>
          <View style={styles.segments}>
            {[5, 10, 15, 20, 25].map(p => (
              <Pill key={p} label={`${p}%`} on={pct === p} onPress={() => setPct(p)} />
            ))}
          </View>
        </>
      ) : (
        <>
          <T style={styles.sentence}>
            Every month on the <T style={styles.accent}>{ordinal(day)}</T>, move{' '}
            <T style={styles.accent}>KES {amt > 0n ? groupDigits(amt) : '…'}</T> into{' '}
            <T style={styles.accent}>{destName}</T>.
          </T>
          <View style={styles.segments}>
            {[1, 15, 25, 28].map(d => (
              <Pill key={d} label={ordinal(d)} on={day === d} onPress={() => setDay(d)} />
            ))}
          </View>
          <View style={styles.field}>
            <Eyebrow size={10.5}>AMOUNT (KES)</Eyebrow>
            <TextInput
              value={amount}
              onChangeText={text => setAmount(text.replace(/\D/g, '').slice(0, 7))}
              placeholder="5000"
              placeholderTextColor={color.track}
              keyboardType="number-pad"
              allowFontScaling={false}
              accessibilityLabel="Payday amount in KES"
              style={styles.input}
            />
          </View>
        </>
      )}

      <Eyebrow size={10.5} style={styles.intoLabel}>
        INTO
      </Eyebrow>
      <View style={styles.dests}>
        {pots.map(p => (
          <Pill
            key={p.id}
            label={p.name}
            icon={potIcon(p.name)}
            height={42}
            fontSize={13.5}
            on={dest?.id === p.id}
            onPress={() => setDestId(p.id)}
          />
        ))}
      </View>

      {isPct ? (
        <View style={styles.examples}>
          {[1000n, 5000n, 20000n].map((dep, i) => (
            <View key={dep.toString()} style={[styles.example, i < 2 ? styles.exampleLine : null]}>
              <T style={[styles.exampleText, {color: color.muted}]}>KES {groupDigits(dep)} in</T>
              <T style={styles.exampleText}>KES {groupDigits((dep * BigInt(pct)) / 100n)} saved</T>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.yearly}>
          <T style={styles.yearlyText}>
            That's <T style={styles.yearlyBold}>KES {groupDigits(amt * 12n)}</T> a year, set aside before you can spend
            it.
          </T>
        </View>
      )}

      <View style={styles.ctaWrap}>
        <Pressable
          onPress={onActivate}
          accessibilityRole="button"
          accessibilityLabel="Activate rule"
          accessibilityState={{busy: pending}}
          style={[styles.cta, pending ? styles.ctaPending : null]}>
          <T style={styles.ctaText}>{pending ? 'Activating…' : 'Activate rule'}</T>
          <View style={styles.ctaDot}>
            <Icon name="auto" size={18} color={color.ink} />
          </View>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: color.cream},
  grow: {flexGrow: 1},

  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
    paddingHorizontal: 20,
  },
  title: {fontFamily: font.display, fontSize: 30, lineHeight: 31.5, letterSpacing: -0.6},
  newRule: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: color.ink,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  newRuleText: {fontFamily: font.bodyBold, fontSize: 13, lineHeight: 17, color: color.cream},
  sub: {
    fontFamily: font.bodyMedium,
    fontSize: 13,
    lineHeight: 18.2,
    color: color.muted,
    paddingTop: 8,
    paddingHorizontal: 20,
  },
  hero: {
    marginTop: 18,
    marginHorizontal: 20,
    borderRadius: 26,
    backgroundColor: color.ink,
    padding: 20,
    overflow: 'hidden',
  },
  heroArch: {
    position: 'absolute',
    right: -30,
    bottom: -60,
    width: 150,
    height: 200,
    borderTopLeftRadius: 75,
    borderTopRightRadius: 75,
    backgroundColor: color.zafarani,
    opacity: 0.9,
  },
  heroAmount: {
    fontFamily: font.display,
    fontSize: 44,
    lineHeight: 44,
    letterSpacing: -0.88,
    color: color.cream,
    marginTop: 12,
  },
  heroSub: {
    fontFamily: font.bodyMedium,
    fontSize: 13,
    lineHeight: 18.2,
    color: 'rgba(247,241,230,0.75)',
    marginTop: 8,
    maxWidth: 200,
  },
  list: {gap: 10, paddingTop: 16, paddingHorizontal: 20},
  card: {borderRadius: 22, backgroundColor: color.paper, padding: 16},
  cardRow: {flexDirection: 'row', alignItems: 'center', gap: 12},
  cardText: {flex: 1},
  cardTitle: {fontFamily: font.bodyBold, fontSize: 15, lineHeight: 18.75, marginTop: 5},
  cardFoot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  cardFootText: {fontFamily: font.bodySemi, fontSize: 12.5, lineHeight: 12.5},
  cardFootValue: {flexShrink: 1},
  emptyText: {fontFamily: font.bodyMedium, fontSize: 13, lineHeight: 18.2, color: color.muted, marginTop: 5},
  note: {
    fontFamily: font.bodyMedium,
    fontSize: 12.5,
    lineHeight: 18.75,
    color: color.muted,
    marginTop: 14,
    marginHorizontal: 20,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
    paddingHorizontal: 16,
  },
  headerTitle: {fontFamily: font.bodyBold, fontSize: 16, lineHeight: 20},
  headerSpacer: {width: 44},
  segments: {flexDirection: 'row', gap: 8, paddingTop: 16, paddingHorizontal: 20},
  kinds: {paddingTop: 18},
  pill: {flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7},
  pillFlex: {flex: 1},
  pillWithIcon: {paddingLeft: 10, paddingRight: 14, maxWidth: '100%'},
  sentence: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 33.8,
    letterSpacing: -0.26,
    paddingTop: 24,
    paddingHorizontal: 20,
  },
  accent: {fontFamily: font.display, color: color.udongo},
  field: {paddingTop: 16, paddingHorizontal: 20},
  input: {
    height: 48,
    marginTop: 4,
    paddingVertical: 10,
    paddingHorizontal: 0,
    borderBottomWidth: 2,
    borderBottomColor: color.ink,
    fontFamily: font.display,
    fontSize: 26,
    color: color.ink,
  },
  intoLabel: {paddingTop: 20, paddingHorizontal: 20},
  dests: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 10, paddingHorizontal: 20},
  examples: {
    marginTop: 20,
    marginHorizontal: 20,
    borderRadius: 22,
    backgroundColor: color.paper,
    paddingVertical: 6,
    paddingHorizontal: 16,
  },
  example: {flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 11},
  exampleLine: {borderBottomWidth: 1, borderBottomColor: color.line},
  exampleText: {fontFamily: font.bodySemi, fontSize: 13.5, lineHeight: 13.5},
  yearly: {
    marginTop: 20,
    marginHorizontal: 20,
    borderRadius: 18,
    backgroundColor: color.paper,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  yearlyText: {fontFamily: font.bodySemi, fontSize: 13.5, lineHeight: 18.9},
  yearlyBold: {fontFamily: font.bodyBold},
  ctaWrap: {marginTop: 'auto', paddingTop: 24, paddingHorizontal: 20},
  cta: {
    height: 58,
    borderRadius: 29,
    backgroundColor: color.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 24,
    paddingRight: 8,
  },
  ctaPending: {opacity: 0.4},
  ctaText: {fontFamily: font.bodyBold, fontSize: 16, lineHeight: 20, color: color.cream},
  ctaDot: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: color.zafarani,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
