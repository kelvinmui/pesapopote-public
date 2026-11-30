import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Pressable, ScrollView, StyleSheet, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';

import {api, ApiError, type Pot} from '../api/client';
import {useAuth} from '../auth/AuthContext';
import {
  Amount,
  ArchTile,
  CircleButton,
  Cta,
  Done,
  Eyebrow,
  Keypad,
  pressKey,
  Processing,
  T,
  useBottomPad,
  useToast,
  useTopPad,
} from '../components/kit';
import {groupDigits, kes, potVisual, shortDate} from '../data/visual';
import {Icon} from '../Icon';
import type {RootStackParamList} from '../navigation/types';
import {color, font} from '../theme';

type Step = 'source' | 'amount' | 'review' | 'processing' | 'done';

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : 'Withdrawal failed. Please try again.');

export function WithdrawScreen({navigation, route}: NativeStackScreenProps<RootStackParamList, 'Withdraw'>) {
  const {state} = useAuth();
  const toast = useToast();
  const top = useTopPad();
  const bottom = useBottomPad();
  const [source, setSource] = useState(route.params?.sourceId);
  const [step, setStep] = useState<Step>(source ? 'amount' : 'source');
  const [amount, setAmount] = useState('');
  const [pots, setPots] = useState<Pot[]>([]);
  const [wallet, setWallet] = useState<string | null>(null);
  const [still, setStill] = useState<string>();
  const busy = useRef(false);

  const token = state.status === 'signed-in' ? state.token : null;
  const load = useCallback(() => {
    if (!token) {
      return;
    }
    Promise.all([api.pots(token), api.wallet(token)]).then(
      ([p, w]) => {
        setPots(p.pots.filter(pot => pot.status === 'ACTIVE'));
        setWallet(w.balanceMinor);
      },
      () => toast('Could not load your money.'),
    );
  }, [token, toast]);
  useFocusEffect(load);

  const pot = pots.find(p => p.id === source);
  const srcName = source === 'wallet' ? 'Wallet' : pot?.name ?? '';
  const avail = source === 'wallet' ? wallet : pot?.balanceMinor ?? null;
  const destLabel =
    source === 'wallet'
      ? `M-Pesa · ${state.status === 'signed-in' ? state.profile.phone : ''} (demo)`
      : 'Your wallet';
  const amountMinor = BigInt(amount || '0') * 100n;
  const amt = groupDigits(amount || '0');
  const over = avail !== null && amountMinor > BigInt(avail);
  const canGo = amountMinor > 0n && avail !== null && !over;

  const finish = () => navigation.popToTop();
  const toSource = () => {
    setAmount('');
    setStep('source');
  };

  /** The server records WITHDRAWAL_BLOCKED only when a withdrawal is attempted, so attempt one and expect the 423. */
  async function blocked(p: Pot) {
    if (busy.current || !token) {
      return;
    }
    busy.current = true;
    try {
      // Re-read the lock first: if it has lifted since this list loaded, the attempt would really withdraw.
      const fresh = (await api.potDetail(token, p.id)).pot;
      if (fresh.locked) {
        // Attempt the smallest amount, so losing the race with the unlock moves KES 1 at most.
        await api.withdraw(token, p.id, '1');
        toast(`${p.name} unlocked just now: KES 1 moved to your wallet.`);
        load();
      } else {
        toast(`${p.name} is unlocked now.`);
        load();
      }
    } catch (err) {
      toast(
        err instanceof ApiError && err.code === 'LOCKED'
          ? `Your ${p.name} Pot is locked until ${p.unlockAt ? shortDate(p.unlockAt) : 'its unlock date'}.`
          : errorText(err),
      );
    } finally {
      busy.current = false;
    }
  }

  function pick(p: Pot) {
    if (p.locked) {
      toSource();
      void blocked(p);
    } else {
      setSource(p.id);
      setStep('amount');
    }
  }

  // Opened straight onto a pot (from its detail screen) that turns out to be locked.
  useEffect(() => {
    if (step === 'amount' && pot?.locked) {
      pick(pot);
    }
  });

  async function confirm() {
    if (busy.current || !token || !source) {
      return;
    }
    busy.current = true;
    setStep('processing');
    try {
      if (source === 'wallet') {
        await api.cashout(token, amount);
      } else {
        const r = (await api.withdraw(token, source, amount)) as {processing?: boolean; message?: string};
        if (r.processing) {
          setStill(r.message ?? 'Still processing — your balance will update once confirmed. Check Activity shortly.');
        }
      }
      setStep('done');
    } catch (err) {
      toast(errorText(err));
      setStep('review');
    } finally {
      busy.current = false;
    }
  }

  if (step === 'processing') {
    return <Processing title="Withdrawing…" subtitle="The Pot Engine is checking the rules for this pot." />;
  }

  if (step === 'done') {
    if (still) {
      return (
        <View style={[s.root, {paddingBottom: bottom}]}>
          <Processing title="Not confirmed yet" subtitle={still} />
          <Cta label="Done" onPress={finish} style={s.side} />
        </View>
      );
    }
    return (
      <Done
        tone="out"
        eyebrow=""
        title={`KES ${amt} withdrawn`}
        body={`From ${srcName} to ${destLabel}. Your balance and activity are updated.`}
        secondary={{label: 'Done', onPress: finish}}
        primary={{
          label: `View ${srcName}`,
          onPress: () =>
            pot
              ? navigation.reset({index: 1, routes: [{name: 'Tabs'}, {name: 'PotDetail', params: {potId: pot.id}}]})
              : finish(),
        }}
      />
    );
  }

  if (step === 'review') {
    return (
      <View style={[s.root, s.side0, {paddingTop: top, paddingBottom: bottom}]}>
        <CircleButton kind="back" onPress={() => setStep('amount')} style={s.back} />
        <T style={s.h1}>Confirm withdrawal</T>
        <View style={s.card}>
          <Eyebrow size={10.5}>WITHDRAW</Eyebrow>
          <Amount value={amt} size={52} prefixTop={8} style={s.cardAmount} />
          <View style={s.rule} />
          <View style={s.row}>
            <T style={s.rowLabel}>From</T>
            <T style={s.rowValue}>{srcName}</T>
          </View>
          <View style={[s.row, s.rowLine]}>
            <T style={s.rowLabel}>To</T>
            <T style={s.rowValue}>{destLabel}</T>
          </View>
        </View>
        <Cta label="Confirm withdrawal" arrow onPress={confirm} style={s.bottom} />
      </View>
    );
  }

  if (step === 'amount') {
    return (
      <View style={[s.root, {paddingTop: top}]}>
        <View style={s.header}>
          <CircleButton kind="back" onPress={toSource} />
          <T style={s.title}>Withdraw from {srcName}</T>
          <View style={s.spacer} />
        </View>
        <View style={s.hero}>
          <Amount value={amt} size={64} prefixSize={20} prefixTop={10} />
          <T style={s.avail}>Available · KES {kes(avail)}</T>
          {over ? <T style={s.over}>That's more than is available.</T> : null}
        </View>
        {pot?.type === 'TARGET' ? (
          <View style={s.warn}>
            <T style={s.warnText}>Withdrawing moves you further from your goal. That's okay, it's your money.</T>
          </View>
        ) : null}
        <View style={s.bottom}>
          <Keypad onKey={k => setAmount(a => pressKey(a, k))} />
        </View>
        <View style={[s.go, {paddingBottom: bottom}]}>
          <Cta label="Continue" disabled={!canGo} dim={0.35} onPress={() => setStep('review')} />
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={s.root} contentContainerStyle={[s.side0, {paddingTop: top, paddingBottom: bottom}]}>
      <CircleButton kind="close" onPress={navigation.goBack} style={s.back} />
      <T style={s.h1}>Take money out</T>
      <T style={s.sub}>From your wallet or any open pot.</T>
      <View style={s.list}>
        <Pressable
          onPress={() => {
            setSource('wallet');
            setStep('amount');
          }}
          accessibilityRole="button"
          accessibilityLabel="Withdraw from Wallet"
          style={s.source}>
          <ArchTile icon="pots" bg={color.ink} fg={color.cream} width={44} height={48} bottom={10} iconSize={20} />
          <View style={s.sourceText}>
            <T style={s.sourceName}>Wallet</T>
            <T style={s.sourceSub}>KES {kes(wallet)} available</T>
          </View>
          <Icon name="chevron" size={18} color={color.muted} strokeWidth={2.2} />
        </Pressable>
        {pots.map(p => {
          const v = potVisual(p);
          return (
            <Pressable
              key={p.id}
              onPress={() => pick(p)}
              accessibilityRole="button"
              accessibilityLabel={p.locked ? `${p.name}, locked` : `Withdraw from ${p.name}`}
              style={[s.source, p.locked ? s.dim : null]}>
              <ArchTile
                icon={p.locked ? 'lock' : v.icon}
                bg={p.locked ? color.line : v.bg}
                fg={p.locked ? color.muted : v.fg}
                width={44}
                height={48}
                bottom={10}
                iconSize={20}
              />
              <View style={s.sourceText}>
                <T style={s.sourceName}>{p.name}</T>
                <T style={s.sourceSub}>
                  {p.locked && p.unlockAt ? `Locked until ${shortDate(p.unlockAt)}` : `KES ${v.bal} available`}
                </T>
              </View>
              <Icon name="chevron" size={18} color={color.muted} strokeWidth={2.2} />
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: {flex: 1, backgroundColor: color.cream},
  side: {marginHorizontal: 20},
  side0: {paddingHorizontal: 20},
  back: {marginTop: 4},
  h1: {fontFamily: font.display, fontSize: 32, lineHeight: 33.6, letterSpacing: -0.64, marginTop: 24},
  sub: {fontSize: 14.5, lineHeight: 21.75, color: color.muted, marginTop: 8},
  list: {marginTop: 20, gap: 8},
  source: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: color.paper,
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  dim: {opacity: 0.7},
  sourceText: {flex: 1},
  sourceName: {fontFamily: font.bodyBold, fontSize: 15, lineHeight: 18},
  sourceSub: {fontFamily: font.bodyMedium, fontSize: 12.5, lineHeight: 16.25, color: color.muted, marginTop: 2},
  header: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4, paddingHorizontal: 16},
  title: {fontFamily: font.bodyBold, fontSize: 16, lineHeight: 16},
  spacer: {width: 44},
  hero: {alignItems: 'center', paddingTop: 40, paddingHorizontal: 20},
  avail: {fontFamily: font.bodySemi, fontSize: 12.5, lineHeight: 12.5, color: color.muted, marginTop: 12},
  over: {fontFamily: font.bodyBold, fontSize: 12.5, lineHeight: 12.5, color: color.udongo, marginTop: 8},
  warn: {
    marginTop: 22,
    marginHorizontal: 20,
    borderRadius: 16,
    backgroundColor: color.zafaraniSoft,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  warnText: {fontFamily: font.bodySemi, fontSize: 13, lineHeight: 18.2},
  bottom: {marginTop: 'auto'},
  go: {paddingTop: 8, paddingHorizontal: 20},
  card: {marginTop: 20, borderRadius: 26, backgroundColor: color.paper, padding: 20},
  cardAmount: {marginTop: 10},
  rule: {height: 1, backgroundColor: color.line, marginTop: 18, marginBottom: 6},
  row: {flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 10},
  rowLine: {borderTopWidth: 1, borderTopColor: color.line},
  rowLabel: {fontFamily: font.bodySemi, fontSize: 14, lineHeight: 18.2, color: color.muted},
  rowValue: {fontFamily: font.bodySemi, fontSize: 14, lineHeight: 18.2, flexShrink: 1, textAlign: 'right'},
});
