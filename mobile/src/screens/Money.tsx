import React, {useCallback, useState} from 'react';
import {ScrollView, StyleSheet, Text, TouchableOpacity, useColorScheme, View} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {ArrowUpFromLine, ChevronRight, Lock, Plus} from 'lucide-react-native';

import {api, ApiError, type Pot} from '../api/client';
import {formatMinorUnits, formatUnlockDate} from '../api/format';
import {useAuth} from '../auth/AuthContext';
import {Field, Heading, Notice, PrimaryButton, Screen, Subtext} from '../components/ui';
import type {RootStackParamList} from '../navigation/types';
import {darkPalette, lightPalette, fontSizes, font, fontWeights, borderRadius, spacing} from '../theme';

export function AddMoneyScreen({route}: {route: {params: {potId: string; potName: string}}}) {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {state} = useAuth();
  const {potId, potName} = route.params;
  const [amount, setAmount] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [done, setDone] = useState<{allocationMinor: string} | null>(null);

  async function onConfirm() {
    if (state.status !== 'signed-in') {
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await api.deposit(state.token, potId, amount.trim());
      if ((result as unknown as {processing?: boolean}).processing === true) {
        setProcessing(true);
      } else {
        setDone({allocationMinor: result.allocationMinor});
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'We could not add your money. Please try again.');
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <Screen palette={palette}>
        <ScrollView contentContainerStyle={styles.content}>
          <Heading palette={palette} text={`KES ${amount.trim()} added successfully.`} />
          {done.allocationMinor !== '0' ? (
            <Notice
              palette={palette}
              tone="info"
              text={`${formatMinorUnits(done.allocationMinor)} was automatically allocated by your savings rule.`}
            />
          ) : null}
          <PrimaryButton
            palette={palette}
            title="View Pot"
            onPress={() => navigation.replace('PotDetail', {potId})}
          />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen palette={palette}>
      <ScrollView contentContainerStyle={styles.content}>
        <Heading palette={palette} text={`Add money to ${potName}`} />
        {!reviewing ? (
          <View>
            <Field
              palette={palette}
              label="Amount (KES)"
              value={amount}
              onChangeText={setAmount}
              placeholder="5000"
              keyboardType="numeric"
            />
            <Subtext palette={palette} text="Funding method: Stellar Test Wallet · Development/Testnet" />
            {error ? <Notice palette={palette} tone="error" text={error} /> : null}
            <PrimaryButton
              palette={palette}
              title="Continue"
              onPress={() => {
                setError(null);
                setReviewing(true);
              }}
              disabled={amount.trim().length === 0}
            />
          </View>
        ) : (
          <View>
            <View style={[styles.review, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}>
              <Text style={[styles.reviewLabel, {color: palette.textSecondary}]}>You are adding</Text>
              <Text style={[styles.reviewValue, {color: palette.textPrimary}]}>KES {amount.trim()}</Text>
              <Text style={[styles.reviewLabel, {color: palette.textSecondary}]}>To</Text>
              <Text style={[styles.reviewValue, {color: palette.textPrimary}]}>{potName}</Text>
            </View>
            {error ? <Notice palette={palette} tone="error" text={error} /> : null}
            {processing ? (
              <Notice
                palette={palette}
                tone="info"
                text="Still processing — your balance will update once confirmed. Check Activity shortly."
              />
            ) : null}
            <PrimaryButton palette={palette} title="Confirm" onPress={onConfirm} loading={pending} />
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

export function WithdrawScreen({
  route,
}: {
  route: {params: {potId: string; potName: string; balanceMinor: string}};
}) {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {state} = useAuth();
  const {potId, potName, balanceMinor} = route.params;
  const [amount, setAmount] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [done, setDone] = useState(false);

  async function onConfirm() {
    if (state.status !== 'signed-in') {
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await api.withdraw(state.token, potId, amount.trim());
      if ((result as unknown as {processing?: boolean}).processing === true) {
        setProcessing(true);
      } else {
        setDone(true);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'LOCKED') {
        setError(`Your savings are still locked 🔒 ${err.message}`);
      } else {
        setError(err instanceof ApiError ? err.message : 'Withdrawal failed. Please try again.');
      }
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <Screen palette={palette}>
        <ScrollView contentContainerStyle={styles.content}>
          <Heading palette={palette} text="Withdrawal successful" />
          <Subtext
            palette={palette}
            text={`KES ${amount.trim()} withdrawn from ${potName}. Your balance and activity are updated.`}
          />
          <PrimaryButton
            palette={palette}
            title="View Pot"
            onPress={() => navigation.replace('PotDetail', {potId})}
          />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen palette={palette}>
      <ScrollView contentContainerStyle={styles.content}>
        <Heading palette={palette} text={`Withdraw from ${potName}`} />
        <Subtext palette={palette} text={`Available: ${formatMinorUnits(balanceMinor)}`} />
        {!reviewing ? (
          <View>
            <Field
              palette={palette}
              label="Amount (KES)"
              value={amount}
              onChangeText={setAmount}
              placeholder="2000"
              keyboardType="numeric"
            />
            {error ? <Notice palette={palette} tone="error" text={error} /> : null}
            <PrimaryButton
              palette={palette}
              title="Continue"
              onPress={() => {
                setError(null);
                setReviewing(true);
              }}
              disabled={amount.trim().length === 0}
            />
          </View>
        ) : (
          <View>
            <View style={[styles.review, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}>
              <Text style={[styles.reviewLabel, {color: palette.textSecondary}]}>Withdraw</Text>
              <Text style={[styles.reviewValue, {color: palette.textPrimary}]}>KES {amount.trim()}</Text>
              <Text style={[styles.reviewLabel, {color: palette.textSecondary}]}>From</Text>
              <Text style={[styles.reviewValue, {color: palette.textPrimary}]}>{potName}</Text>
            </View>
            {error ? <Notice palette={palette} tone="error" text={error} /> : null}
            {processing ? (
              <Notice
                palette={palette}
                tone="info"
                text="Still processing — your balance will update once confirmed. Check Activity shortly."
              />
            ) : null}
            <PrimaryButton palette={palette} title="Confirm Withdrawal" onPress={onConfirm} loading={pending} />
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

export function TopUpScreen() {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {state} = useAuth();
  const [amount, setAmount] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{balanceMinor: string} | null>(null);

  async function onConfirm() {
    if (state.status !== 'signed-in') {
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await api.topup(state.token, amount.trim());
      setDone({balanceMinor: result.balanceMinor});
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Top-up failed. Please try again.');
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <Screen palette={palette}>
        <ScrollView contentContainerStyle={styles.content}>
          <Heading palette={palette} text={`KES ${amount.trim()} added to your balance.`} />
          <Subtext palette={palette} text={`Available balance: ${formatMinorUnits(done.balanceMinor)}`} />
          <PrimaryButton
            palette={palette}
            title="Move to a Pot"
            onPress={() => navigation.replace('MoveToPot', {amount: amount.trim()})}
          />
          <TouchableOpacity
            style={[styles.secondaryButton, {borderColor: palette.borderDefault}]}
            onPress={() => navigation.popToTop()}
            accessibilityRole="button"
            accessibilityLabel="Done">
            <Text style={[styles.secondaryText, {color: palette.textPrimary}]}>Done</Text>
          </TouchableOpacity>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen palette={palette}>
      <ScrollView contentContainerStyle={styles.content}>
        <Heading palette={palette} text="Add money" />
        <Subtext palette={palette} text="Top up your balance first, then move it into any pot." />
        {!reviewing ? (
          <View>
            <Field
              palette={palette}
              label="Amount (KES)"
              value={amount}
              onChangeText={setAmount}
              placeholder="5000"
              keyboardType="numeric"
            />
            <Subtext palette={palette} text="Demo top-up · funds your balance instantly on Testnet." />
            {error ? <Notice palette={palette} tone="error" text={error} /> : null}
            <PrimaryButton
              palette={palette}
              title="Continue"
              onPress={() => {
                setError(null);
                setReviewing(true);
              }}
              disabled={amount.trim().length === 0}
            />
          </View>
        ) : (
          <View>
            <View style={[styles.review, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}>
              <Text style={[styles.reviewLabel, {color: palette.textSecondary}]}>You are adding</Text>
              <Text style={[styles.reviewValue, {color: palette.textPrimary}]}>KES {amount.trim()}</Text>
              <Text style={[styles.reviewLabel, {color: palette.textSecondary}]}>To</Text>
              <Text style={[styles.reviewValue, {color: palette.textPrimary}]}>Your balance</Text>
            </View>
            {error ? <Notice palette={palette} tone="error" text={error} /> : null}
            <PrimaryButton palette={palette} title="Confirm Top-Up" onPress={onConfirm} loading={pending} />
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

export function MoveToPotScreen({route}: {route: {params?: {amount?: string}}}) {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {state} = useAuth();
  const [pots, setPots] = useState<Pot[]>([]);
  const [potId, setPotId] = useState<string | null>(null);
  const [amount, setAmount] = useState(route.params?.amount ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (state.status !== 'signed-in') {
        return;
      }
      void api.pots(state.token).then(result => {
        setPots(result.pots.filter(pot => pot.status === 'ACTIVE'));
      }).catch(() => {
        setError('Could not load your pots.');
      });
    }, [state]),
  );

  async function onConfirm() {
    if (state.status !== 'signed-in' || !potId) {
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await api.deposit(state.token, potId, amount.trim());
      if ((result as unknown as {processing?: boolean}).processing === true) {
        setProcessing(true);
      } else {
        navigation.replace('PotDetail', {potId});
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not move your money. Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Screen palette={palette}>
      <ScrollView contentContainerStyle={styles.content}>
        <Heading palette={palette} text="Move to a pot" />
        <Subtext palette={palette} text="Choose where this money should start working." />
        <Field
          palette={palette}
          label="Amount (KES)"
          value={amount}
          onChangeText={setAmount}
          placeholder="5000"
          keyboardType="numeric"
        />
        {pots.map(pot => {
          const selected = potId === pot.id;
          return (
            <TouchableOpacity
              key={pot.id}
              style={[
                styles.sourceRow,
                {
                  backgroundColor: selected ? palette.accentSoft : palette.surfaceRaised,
                  borderColor: selected ? palette.accent : palette.borderDefault,
                },
              ]}
              onPress={() => setPotId(pot.id)}
              accessibilityRole="button"
              accessibilityLabel={pot.name}>
              <View style={styles.sourceLeft}>
                <View>
                  <Text style={[styles.sourceName, {color: palette.textPrimary}]}>{pot.name}</Text>
                  <Text style={[styles.sourceSub, {color: palette.textSecondary}]}>
                    {formatMinorUnits(pot.balanceMinor)} saved
                  </Text>
                </View>
              </View>
              {selected ? <Plus color={palette.accent} size={18} strokeWidth={2.5} /> : null}
            </TouchableOpacity>
          );
        })}
        {error ? <Notice palette={palette} tone="error" text={error} /> : null}
        {processing ? (
          <Notice
            palette={palette}
            tone="info"
            text="Still processing — your balance will update once confirmed. Check Activity shortly."
          />
        ) : null}
        <PrimaryButton
          palette={palette}
          title="Move Money"
          onPress={onConfirm}
          loading={pending}
          disabled={!potId || amount.trim().length === 0}
        />
      </ScrollView>
    </Screen>
  );
}

export function WithdrawChoiceScreen() {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {state} = useAuth();
  const [pots, setPots] = useState<Pot[]>([]);
  const [balanceMinor, setBalanceMinor] = useState('0');
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (state.status !== 'signed-in') {
        return;
      }
      void Promise.all([api.pots(state.token), api.wallet(state.token)])
        .then(([potResult, wallet]) => {
          setPots(potResult.pots.filter(pot => pot.status === 'ACTIVE'));
          setBalanceMinor(wallet.balanceMinor);
        })
        .catch(() => {
          setError('Could not load your money.');
        });
    }, [state]),
  );

  return (
    <Screen palette={palette}>
      <ScrollView contentContainerStyle={styles.content}>
        <Heading palette={palette} text="Withdraw" />
        <Subtext palette={palette} text="Take money out of your balance or an unlocked pot." />
        {error ? <Notice palette={palette} tone="error" text={error} /> : null}
        <TouchableOpacity
          style={[styles.sourceRow, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}
          onPress={() => navigation.navigate('CashOut', {balanceMinor})}
          accessibilityRole="button"
          accessibilityLabel="Withdraw from balance">
          <View style={styles.sourceLeft}>
            <View>
              <Text style={[styles.sourceName, {color: palette.textPrimary}]}>Balance</Text>
              <Text style={[styles.sourceSub, {color: palette.textSecondary}]}>
                {formatMinorUnits(balanceMinor)} available
              </Text>
            </View>
          </View>
          <ChevronRight color={palette.textSecondary} size={18} />
        </TouchableOpacity>
        {pots.map(pot => (
          <TouchableOpacity
            key={pot.id}
            style={[styles.sourceRow, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}
            onPress={() =>
              pot.locked
                ? undefined
                : navigation.navigate('Withdraw', {
                    potId: pot.id,
                    potName: pot.name,
                    balanceMinor: pot.balanceMinor,
                  })
            }
            disabled={pot.locked}
            accessibilityRole="button"
            accessibilityLabel={pot.locked ? `${pot.name} locked` : `Withdraw from ${pot.name}`}>
            <View style={styles.sourceLeft}>
              {pot.locked ? (
                <Lock color={palette.textSecondary} size={16} />
              ) : (
                <ArrowUpFromLine color={palette.textPrimary} size={16} />
              )}
              <View>
                <Text style={[styles.sourceName, {color: palette.textPrimary}]}>{pot.name}</Text>
                <Text style={[styles.sourceSub, {color: palette.textSecondary}]}>
                  {pot.locked && pot.unlockAt
                    ? `Locked until ${formatUnlockDate(pot.unlockAt)}`
                    : `${formatMinorUnits(pot.balanceMinor)} available`}
                </Text>
              </View>
            </View>
            {pot.locked ? null : <ChevronRight color={palette.textSecondary} size={18} />}
          </TouchableOpacity>
        ))}
      </ScrollView>
    </Screen>
  );
}

export function CashOutScreen({route}: {route: {params: {balanceMinor: string}}}) {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {state} = useAuth();
  const {balanceMinor} = route.params;
  const [amount, setAmount] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onConfirm() {
    if (state.status !== 'signed-in') {
      return;
    }
    setPending(true);
    setError(null);
    try {
      await api.cashout(state.token, amount.trim());
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Withdrawal failed. Please try again.');
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <Screen palette={palette}>
        <ScrollView contentContainerStyle={styles.content}>
          <Heading palette={palette} text="Withdrawal successful" />
          <Subtext
            palette={palette}
            text={`KES ${amount.trim()} withdrawn from your balance. Demo cash-out — no real M-Pesa was touched.`}
          />
          <PrimaryButton palette={palette} title="Done" onPress={() => navigation.popToTop()} />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen palette={palette}>
      <ScrollView contentContainerStyle={styles.content}>
        <Heading palette={palette} text="Withdraw from balance" />
        <Subtext palette={palette} text={`Available: ${formatMinorUnits(balanceMinor)}`} />
        {!reviewing ? (
          <View>
            <Field
              palette={palette}
              label="Amount (KES)"
              value={amount}
              onChangeText={setAmount}
              placeholder="2000"
              keyboardType="numeric"
            />
            {error ? <Notice palette={palette} tone="error" text={error} /> : null}
            <PrimaryButton
              palette={palette}
              title="Continue"
              onPress={() => {
                setError(null);
                setReviewing(true);
              }}
              disabled={amount.trim().length === 0}
            />
          </View>
        ) : (
          <View>
            <View style={[styles.review, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}>
              <Text style={[styles.reviewLabel, {color: palette.textSecondary}]}>Withdraw</Text>
              <Text style={[styles.reviewValue, {color: palette.textPrimary}]}>KES {amount.trim()}</Text>
              <Text style={[styles.reviewLabel, {color: palette.textSecondary}]}>From</Text>
              <Text style={[styles.reviewValue, {color: palette.textPrimary}]}>Your balance</Text>
            </View>
            {error ? <Notice palette={palette} tone="error" text={error} /> : null}
            <PrimaryButton palette={palette} title="Confirm Withdrawal" onPress={onConfirm} loading={pending} />
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 32,
  },
  review: {
    borderRadius: borderRadius.md,
    borderWidth: 1,
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
  reviewLabel: {
    fontFamily: font.family,
    fontSize: fontSizes.sm,
    marginTop: spacing.sm,
  },
  reviewValue: {
    fontFamily: font.display,
    fontSize: fontSizes.xl,
    fontWeight: fontWeights.semibold,
  },
  balanceCard: {
    alignItems: 'center',
    borderRadius: borderRadius.lg,
    marginTop: spacing.lg,
    padding: spacing.xl,
  },
  balanceEyebrow: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
    fontWeight: fontWeights.semibold,
    letterSpacing: 1.5,
  },
  balanceValue: {
    fontFamily: font.display,
    fontSize: 44,
    fontWeight: fontWeights.semibold,
    letterSpacing: -0.5,
    marginTop: spacing.xs,
  },
  sourceRow: {
    alignItems: 'center',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    padding: spacing.lg,
  },
  sourceLeft: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    flex: 1,
  },
  sourceName: {
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
  },
  sourceSub: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
    marginTop: 2,
  },
  secondaryButton: {
    alignItems: 'center',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    marginTop: spacing.sm,
    paddingVertical: spacing.md,
  },
  secondaryText: {
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  buttonFlex: {
    flex: 1,
  },
});
