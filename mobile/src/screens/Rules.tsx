import React, {useCallback, useState} from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {Minus, Plus, Zap} from 'lucide-react-native';

import {api, ApiError, type Pot, type SavingsRule} from '../api/client';
import {formatMinorUnits} from '../api/format';
import {useAuth} from '../auth/AuthContext';
import {Field, Heading, Notice, PrimaryButton, Screen, Subtext} from '../components/ui';
import type {RootStackParamList} from '../navigation/types';
import {lightPalette, darkPalette, fontSizes, font, fontWeights, borderRadius, spacing, grid} from '../theme';

export function RulesScreen() {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {state} = useAuth();
  const [rules, setRules] = useState<SavingsRule[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (state.status !== 'signed-in') {
      return;
    }
    setRefreshing(true);
    setError(null);
    try {
      const result = await api.rules(state.token);
      setRules(result.rules);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load your rules.');
    } finally {
      setRefreshing(false);
    }
  }, [state]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function onToggle(rule: SavingsRule, active: boolean) {
    if (state.status !== 'signed-in') {
      return;
    }
    setError(null);
    try {
      await api.toggleRule(state.token, rule.id, active);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update the rule.');
    }
  }

  return (
    <Screen palette={palette}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}>
        <Heading palette={palette} text="Savings Rules" fontSize={fontSizes.lg} fontWeight={fontWeights.medium} />
        <Subtext palette={palette} text="Automate how you save." />
        {error ? <Notice palette={palette} tone="error" text={error} /> : null}
        {rules.length === 0 && !refreshing ? (
          <Subtext palette={palette} text="No rules yet. Create one so every deposit saves a little extra automatically." />
        ) : null}
        {rules.map(rule => (
          <View
            key={rule.id}
            style={[styles.card, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}>
            <View style={styles.row}>
              <View style={[styles.iconBadge, {backgroundColor: palette.accentSoft}]}>
                <Zap color={palette.accent} size={18} />
              </View>
              <View style={styles.text}>
                <Text style={[styles.title, {color: palette.textPrimary}]}>{rule.description}</Text>
                <Text style={[styles.meta, {color: palette.textSecondary}]}>
                  {rule.active ? 'Active' : 'Off'}
                </Text>
              </View>
              <Switch
                value={rule.active}
                onValueChange={value => onToggle(rule, value)}
                accessibilityLabel={`${rule.description} active`}
              />
            </View>
          </View>
        ))}
        <TouchableOpacity
          style={[styles.create, {backgroundColor: palette.accent}]}
          onPress={() => navigation.navigate('CreateRule')}
          accessibilityRole="button"
          accessibilityLabel="Create Rule">
          <View style={styles.createContent}>
            <Plus color="#FFFFFF" size={17} strokeWidth={2.5} />
            <Text style={styles.createText}>Create Rule</Text>
          </View>
        </TouchableOpacity>
      </ScrollView>
    </Screen>
  );
}

export function CreateRuleScreen() {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {state} = useAuth();
  const [percentage, setPercentage] = useState('10');
  const [pots, setPots] = useState<Pot[]>([]);
  const [destinationId, setDestinationId] = useState<string | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (state.status !== 'signed-in') {
        return;
      }
      void api.pots(state.token).then(result => {
        setPots(result.pots);
        if (!destinationId && result.pots.length > 0) {
          const first = result.pots[0];
          if (first) {
            setDestinationId(first.id);
          }
        }
      });
    }, [state, destinationId]),
  );

  const destination = pots.find(pot => pot.id === destinationId) ?? null;
  const parsed = Number(percentage);
  const validPct = Number.isFinite(parsed) && parsed >= 1 && parsed <= 100;
  const bps = validPct ? Math.round(parsed * 100) : 0;
  const split = Math.min(100, Math.max(0, validPct ? parsed : 0));

  function bump(delta: number) {
    const next = Math.min(100, Math.max(1, Math.round((Number.isFinite(parsed) ? parsed : 10) + delta)));
    setPercentage(String(next));
  }

  function sampleFor(depositKes: number): string {
    if (!validPct || bps < 1) {
      return '—';
    }
    const savedMinor = (BigInt(depositKes * 100) * BigInt(bps)) / 10_000n;
    return formatMinorUnits(savedMinor.toString());
  }

  async function onActivate() {
    if (state.status !== 'signed-in' || !destinationId) {
      return;
    }
    if (!Number.isSafeInteger(bps) || bps < 1 || bps > 10_000) {
      setError('Enter a percentage between 1 and 100.');
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await api.createRule(state.token, bps, destinationId);
      if ((result as unknown as {processing?: boolean}).processing === true) {
        setProcessing(true);
      } else {
        navigation.replace('Rules');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create the rule.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Screen palette={palette}>
      <ScrollView contentContainerStyle={styles.content}>
        <StepDots palette={palette} step={step} />
        {step === 1 ? (
          <View>
            <Heading palette={palette} text="How much should we set aside?" fontSize={fontSizes.lg} fontWeight={fontWeights.medium} />
            <Subtext palette={palette} text="Every deposit automatically moves this share into your pot." />
            <View style={styles.stepperRow}>
              <TouchableOpacity
                style={[styles.stepper, {borderColor: palette.borderDefault, backgroundColor: palette.surfaceRaised}]}
                onPress={() => bump(-1)}
                accessibilityRole="button"
                accessibilityLabel="Decrease percentage">
                <Minus color={palette.textPrimary} size={20} strokeWidth={2.5} />
              </TouchableOpacity>
              <View style={styles.readout}>
                <Text style={[styles.readoutValue, {color: palette.textPrimary}]}>
                  {validPct ? parsed : '–'}
                  <Text style={[styles.readoutUnit, {color: palette.textSecondary}]}>%</Text>
                </Text>
                <Text style={[styles.readoutSub, {color: palette.textSecondary}]}>of every deposit</Text>
              </View>
              <TouchableOpacity
                style={[styles.stepper, {borderColor: palette.borderDefault, backgroundColor: palette.surfaceRaised}]}
                onPress={() => bump(1)}
                accessibilityRole="button"
                accessibilityLabel="Increase percentage">
                <Plus color={palette.textPrimary} size={20} strokeWidth={2.5} />
              </TouchableOpacity>
            </View>
            <View style={styles.chips}>
              {[5, 10, 15, 20, 25].map(value => {
                const active = validPct && Math.round(parsed) === value;
                return (
                  <TouchableOpacity
                    key={value}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? palette.accent : palette.surfaceRaised,
                        borderColor: active ? palette.accent : palette.borderDefault,
                      },
                    ]}
                    onPress={() => setPercentage(String(value))}
                    accessibilityRole="button"
                    accessibilityLabel={`${value} percent`}>
                    <Text
                      style={[
                        styles.chipText,
                        {color: active ? '#FFFFFF' : palette.textPrimary},
                      ]}>
                      {value}%
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Field
              palette={palette}
              label="Or type an exact percentage"
              value={percentage}
              onChangeText={setPercentage}
              placeholder="10"
              keyboardType="numeric"
            />
            <View style={[styles.splitCard, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}>
              <View style={[styles.splitTrack, {backgroundColor: palette.borderDefault}]}>
                <View style={[styles.splitFill, {backgroundColor: palette.accent, width: `${split}%`}]} />
              </View>
              <View style={styles.splitLabels}>
                <Text style={[styles.splitLabel, {color: palette.accent}]}>Saved {split}%</Text>
                <Text style={[styles.splitLabel, {color: palette.textSecondary}]}>Spendable {100 - split}%</Text>
              </View>
              {[1_000, 5_000, 20_000].map(amount => (
                <View key={amount} style={styles.sampleRow}>
                  <Text style={[styles.sampleDeposit, {color: palette.textSecondary}]}>
                    {formatMinorUnits(String(amount * 100))} in
                  </Text>
                  <Text style={[styles.sampleSaved, {color: palette.textPrimary}]}>
                    {sampleFor(amount)} to {destination?.name ?? 'your pot'}
                  </Text>
                </View>
              ))}
            </View>
            {error ? <Notice palette={palette} tone="error" text={error} /> : null}
            <PrimaryButton
              palette={palette}
              title="Continue"
              onPress={() => {
                if (!validPct) {
                  setError('Enter a percentage between 1 and 100.');
                  return;
                }
                setError(null);
                setStep(2);
              }}
            />
          </View>
        ) : step === 2 ? (
          <View>
            <Heading palette={palette} text="Where should it go?" fontSize={fontSizes.lg} fontWeight={fontWeights.medium} />
            <Subtext
              palette={palette}
              text={`${validPct ? parsed : 10}% of every deposit will land here automatically.`}
            />
            {pots.map(pot => {
              const selected = destinationId === pot.id;
              return (
                <TouchableOpacity
                  key={pot.id}
                  style={[
                    styles.option,
                    {
                      backgroundColor: selected ? palette.accentSoft : palette.surfaceRaised,
                      borderColor: selected ? palette.accent : palette.borderDefault,
                      borderWidth: selected ? 2 : 1,
                    },
                  ]}
                  onPress={() => setDestinationId(pot.id)}
                  accessibilityRole="button"
                  accessibilityLabel={pot.name}>
                  <View style={styles.optionRow}>
                    <View>
                      <Text style={[styles.optionText, {color: palette.textPrimary}]}>{pot.name}</Text>
                      <Text style={[styles.optionSub, {color: palette.textSecondary}]}>
                        {formatMinorUnits(pot.balanceMinor)} saved
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.radio,
                        {borderColor: selected ? palette.accent : palette.borderDefault},
                      ]}>
                      {selected ? <View style={[styles.radioDot, {backgroundColor: palette.accent}]} /> : null}
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
            {error ? <Notice palette={palette} tone="error" text={error} /> : null}
            <PrimaryButton
              palette={palette}
              title="Review Rule"
              onPress={() => {
                if (!destinationId) {
                  setError('Choose a pot first.');
                  return;
                }
                setError(null);
                setStep(3);
              }}
              disabled={!destinationId}
            />
            <BackLink palette={palette} onPress={() => setStep(1)} />
          </View>
        ) : (
          <View>
            <Heading palette={palette} text="Does this look right?" fontSize={fontSizes.lg} fontWeight={fontWeights.medium} />
            <View style={[styles.reviewCard, {backgroundColor: palette.accentSoft}]}>
              <Text style={[styles.reviewPct, {color: palette.accent}]}>{validPct ? parsed : 10}%</Text>
              <Text style={[styles.reviewText, {color: palette.textPrimary}]}>
                of every deposit goes to {destination?.name ?? 'your pot'}
              </Text>
              <Text style={[styles.reviewSample, {color: palette.textSecondary}]}>
                {sampleFor(20_000)} on a {formatMinorUnits('2000000')} deposit · {sampleFor(5_000)} on{' '}
                {formatMinorUnits('500000')}
              </Text>
            </View>
            {error ? <Notice palette={palette} tone="error" text={error} /> : null}
            {processing ? (
              <Notice
                palette={palette}
                tone="info"
                text="Still processing — your rule will activate once confirmed."
              />
            ) : null}
            <PrimaryButton palette={palette} title="Activate Rule" onPress={onActivate} loading={pending} />
            <BackLink palette={palette} onPress={() => setStep(2)} />
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

function StepDots({palette, step}: {palette: {accent: string; borderDefault: string}; step: number}) {
  return (
    <View style={styles.dots}>
      {[1, 2, 3].map(item => (
        <View
          key={item}
          style={[
            styles.dot,
            {backgroundColor: item <= step ? palette.accent : palette.borderDefault},
          ]}
        />
      ))}
    </View>
  );
}

function BackLink({palette, onPress}: {palette: {textSecondary: string}; onPress: () => void}) {
  return (
    <TouchableOpacity style={styles.back} onPress={onPress} accessibilityRole="button" accessibilityLabel="Go back">
      <Text style={[styles.backText, {color: palette.textSecondary}]}>← Back</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xxl,
  },
  card: {
    borderRadius: borderRadius.md,
    borderWidth: 1,
    marginTop: spacing.sm,
    padding: spacing.lg,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  iconBadge: {
    alignItems: 'center',
    borderRadius: borderRadius.pill,
    height: grid.eight * 3.5,
    justifyContent: 'center',
    width: grid.eight * 3.5,
  },
  text: {
    flex: 1,
  },
  title: {
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.medium,
  },
  meta: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
  },
  create: {
    alignItems: 'center',
    borderRadius: borderRadius.md,
    marginTop: spacing.sm,
    paddingVertical: spacing.sm,
  },
  createContent: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
  },
  createText: {
    color: '#FFFFFF',
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
  },
  label: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
    fontWeight: fontWeights.semibold,
    letterSpacing: 0.4,
    marginBottom: spacing.xs,
    marginTop: spacing.sm,
  },
  option: {
    borderRadius: borderRadius.md,
    borderWidth: 1,
    marginTop: spacing.sm,
    padding: spacing.lg,
  },
  optionText: {
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
  },
  optionSub: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
    marginTop: spacing.xs,
  },
  optionRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  radio: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 2,
    height: 24,
    justifyContent: 'center',
    width: 24,
  },
  radioDot: {
    borderRadius: 6,
    height: 12,
    width: 12,
  },
  dots: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.md,
    marginTop: spacing.xs,
  },
  dot: {
    borderRadius: 3,
    height: 6,
    width: 28,
  },
  stepperRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
  },
  stepper: {
    alignItems: 'center',
    borderRadius: 28,
    borderWidth: 1,
    height: 56,
    justifyContent: 'center',
    width: 56,
  },
  readout: {
    alignItems: 'center',
  },
  readoutValue: {
    fontFamily: font.display,
    fontSize: 56,
    fontWeight: fontWeights.semibold,
    letterSpacing: -1,
  },
  readoutUnit: {
    fontFamily: font.display,
    fontSize: fontSizes.xl,
    fontWeight: fontWeights.medium,
  },
  readoutSub: {
    fontFamily: font.family,
    fontSize: fontSizes.sm,
  },
  chips: {
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'center',
    marginTop: spacing.lg,
  },
  chip: {
    borderRadius: borderRadius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  chipText: {
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
  },
  splitCard: {
    borderRadius: borderRadius.md,
    borderWidth: 1,
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
  splitTrack: {
    borderRadius: 6,
    height: 10,
    overflow: 'hidden',
  },
  splitFill: {
    height: 10,
  },
  splitLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  splitLabel: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
    fontWeight: fontWeights.semibold,
  },
  sampleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  sampleDeposit: {
    fontFamily: font.family,
    fontSize: fontSizes.sm,
  },
  sampleSaved: {
    fontFamily: font.family,
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.semibold,
  },
  reviewCard: {
    alignItems: 'center',
    borderRadius: borderRadius.lg,
    marginTop: spacing.lg,
    padding: spacing.xl,
  },
  reviewPct: {
    fontFamily: font.display,
    fontSize: 64,
    fontWeight: fontWeights.semibold,
    letterSpacing: -1,
  },
  reviewText: {
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.medium,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  reviewSample: {
    fontFamily: font.family,
    fontSize: fontSizes.sm,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  back: {
    alignItems: 'center',
    marginTop: spacing.lg,
    paddingVertical: spacing.sm,
  },
  backText: {
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.medium,
  },
});