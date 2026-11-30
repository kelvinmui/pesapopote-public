import React, {useCallback, useRef, useState} from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';

import {api, ApiError, type Pot, type SavingsRule} from '../api/client';
import {useAuth} from '../auth/AuthContext';
import {
  Amount,
  AutoBanner,
  Chip,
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
import {groupDigits, kes, potIcon, ruleVisual, splitDeposit} from '../data/visual';
import type {RootStackParamList} from '../navigation/types';
import {color, font} from '../theme';

type Step = 'amount' | 'review' | 'processing' | 'done';

export function MoneyScreen({navigation, route}: NativeStackScreenProps<RootStackParamList, 'Money'>) {
  const {state} = useAuth();
  const toast = useToast();
  const top = useTopPad();
  const bottom = useBottomPad();
  // Flips to 'move' once an add-to-pot top-up has landed but its deposit failed: the money is then in the wallet.
  const [mode, setMode] = useState(route.params.mode);
  const [picked, setPicked] = useState(route.params.destId);
  const [amount, setAmount] = useState('');
  const [step, setStep] = useState<Step>('amount');
  const [pots, setPots] = useState<Pot[]>([]);
  const [rule, setRule] = useState<SavingsRule>();
  const [wallet, setWallet] = useState<string | null>(null);
  const [result, setResult] = useState<{allocMinor: string; allocName: string} | {still: string}>();
  const busy = useRef(false);

  const token = state.status === 'signed-in' ? state.token : null;
  const loadWallet = useCallback(() => {
    if (token) {
      api.wallet(token).then(w => setWallet(w.balanceMinor), () => {});
    }
  }, [token]);
  useFocusEffect(
    useCallback(() => {
      if (!token) {
        return;
      }
      loadWallet();
      Promise.all([api.pots(token), api.rules(token)]).then(
        ([p, r]) => {
          setPots(p.pots.filter(pot => pot.status === 'ACTIVE'));
          setRule(r.rules.find(x => x.active && x.kind !== 'PAYDAY'));
        },
        () => toast('Could not load your pots.'),
      );
    }, [token, loadWallet, toast]),
  );

  const isAdd = mode === 'add';
  const dest = picked ?? (isAdd ? 'wallet' : pots[0]?.id);
  const destPot = pots.find(p => p.id === dest);
  const destName = dest === 'wallet' ? 'Wallet' : destPot?.name ?? '';
  const amountMinor = BigInt(amount || '0') * 100n;
  const amt = groupDigits(amount || '0');
  // The contract splits every pot deposit (added or moved) unless it lands in the rule's own pot; wallet top-ups never split.
  const split = splitDeposit(amountMinor, destPot?.id ?? null, rule);
  const allocLine = rule
    ? `KES ${kes(split.alloc.toString())} → ${rule.destinationName} · Autopilot ${ruleVisual(rule).pct}%`
    : '';
  const over = !isAdd && wallet !== null && amountMinor > BigInt(wallet);
  const canGo = amountMinor > 0n && !over && (dest === 'wallet' ? isAdd : !!destPot) && (isAdd || wallet !== null);

  const finish = () => navigation.popToTop();

  async function confirm() {
    if (busy.current || !token || !dest) {
      return;
    }
    busy.current = true;
    setStep('processing');
    let funded = false;
    try {
      if (isAdd) {
        await api.topup(token, amount);
        funded = dest !== 'wallet';
      }
      if (dest === 'wallet') {
        setResult({allocMinor: '0', allocName: ''});
      } else {
        const r = (await api.deposit(token, dest, amount)) as Awaited<ReturnType<typeof api.deposit>> & {
          processing?: boolean;
          message?: string;
        };
        setResult(
          r.processing
            ? {still: r.message ?? 'Still processing — your balance will update once confirmed. Check Activity shortly.'}
            : {allocMinor: r.allocationMinor, allocName: r.destinationPot?.name ?? rule?.destinationName ?? ''},
        );
      }
      setStep('done');
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'We could not add your money. Please try again.';
      if (funded) {
        setMode('move');
        loadWallet();
      }
      toast(funded ? `${message} Your KES ${amt} is in your wallet.` : message);
      setStep('review');
    } finally {
      busy.current = false;
    }
  }

  if (step === 'processing') {
    return <Processing title="Adding your money…" subtitle="Confirming on Stellar. Usually a few seconds." />;
  }

  if (step === 'done' && result) {
    if ('still' in result) {
      return (
        <View style={[s.root, {paddingBottom: bottom}]}>
          <Processing title="Not confirmed yet" subtitle={result.still} />
          <Cta label="Done" onPress={finish} style={s.side} />
        </View>
      );
    }
    return (
      <Done
        title={`KES ${amt} ${isAdd ? 'added' : 'moved'}`}
        body={`KES ${kes((amountMinor - BigInt(result.allocMinor)).toString())} landed in ${destName}`}
        extra={
          result.allocMinor !== '0' ? (
            <AutoBanner
              radius={14}
              style={s.doneAlloc}
              text={`KES ${kes(result.allocMinor)} auto-saved to ${result.allocName}`}
            />
          ) : null
        }
        secondary={{label: 'Done', onPress: finish}}
        primary={{
          label: `View ${destName}`,
          onPress: () =>
            destPot
              ? navigation.reset({index: 1, routes: [{name: 'Tabs'}, {name: 'PotDetail', params: {potId: destPot.id}}]})
              : finish(),
        }}
      />
    );
  }

  if (step === 'review') {
    return (
      <View style={[s.root, s.review, {paddingTop: top, paddingBottom: bottom}]}>
        <CircleButton kind="back" onPress={() => setStep('amount')} style={s.back} />
        <T style={s.h1}>Check and confirm</T>
        <View style={s.card}>
          <Eyebrow size={10.5}>{isAdd ? "YOU'RE ADDING" : "YOU'RE MOVING"}</Eyebrow>
          <Amount value={amt} size={52} prefixTop={8} style={s.cardAmount} />
          <View style={s.rule} />
          <View style={s.row}>
            <T style={s.rowLabel}>To</T>
            <T style={s.rowValue}>{destName}</T>
          </View>
          <View style={[s.row, s.rowLine]}>
            <T style={s.rowLabel}>From</T>
            <T style={s.rowValue}>{isAdd ? 'Stellar Test Wallet' : 'Wallet'}</T>
          </View>
          {split.alloc > 0n ? (
            <View style={[s.row, s.rowLine]}>
              <T style={s.rowLabel}>Autopilot</T>
              <T style={[s.rowValue, s.right]}>{allocLine}</T>
            </View>
          ) : null}
        </View>
        <T style={s.testnet}>Testnet demo: this moves KESD, a test asset, not real or redeemable KES.</T>
        <Cta label="Confirm" arrow onPress={confirm} style={s.bottom} />
      </View>
    );
  }

  return (
    <View style={[s.root, {paddingTop: top}]}>
      <View style={s.header}>
        <CircleButton kind="close" onPress={navigation.goBack} />
        <T style={s.title}>{isAdd ? 'Add money' : 'Move to a pot'}</T>
        <View style={s.spacer} />
      </View>
      <View style={s.hero}>
        <Amount value={amt} size={64} prefixSize={20} prefixTop={10} />
        {isAdd ? null : <T style={s.avail}>From wallet · KES {kes(wallet)} available</T>}
        {over ? <T style={s.over}>That's more than your wallet holds.</T> : null}
      </View>
      <Eyebrow size={10.5} style={s.goesTo}>
        GOES TO
      </Eyebrow>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chips} contentContainerStyle={s.chipRow}>
        {isAdd ? (
          <Chip label="Wallet" icon="pots" height={44} on={dest === 'wallet'} onPress={() => setPicked('wallet')} />
        ) : null}
        {pots.map(p => (
          <Chip
            key={p.id}
            label={p.name}
            icon={potIcon(p.name)}
            height={44}
            on={dest === p.id}
            onPress={() => setPicked(p.id)}
          />
        ))}
      </ScrollView>
      <View style={s.lands}>
        {isAdd ? (
          <View style={s.landsRow}>
            <T style={s.landsLabel}>From</T>
            <T style={s.landsValue}>
              Stellar Test Wallet · <T style={s.landsLabel}>M-Pesa soon</T>
            </T>
          </View>
        ) : null}
        <View style={s.landsRow}>
          <T style={s.landsLabel}>Lands</T>
          <T style={[s.landsValue, s.right]}>
            KES {kes(split.main.toString())} → {destName}
          </T>
        </View>
        {split.alloc > 0n ? <AutoBanner text={allocLine} /> : null}
      </View>
      <View style={s.bottom}>
        <Keypad onKey={k => setAmount(a => pressKey(a, k))} />
      </View>
      <View style={[s.go, {paddingBottom: bottom}]}>
        <Cta label="Continue" disabled={!canGo} dim={0.35} onPress={() => setStep('review')} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: {flex: 1, backgroundColor: color.cream},
  side: {marginHorizontal: 20},
  header: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4, paddingHorizontal: 16},
  title: {fontFamily: font.bodyBold, fontSize: 16, lineHeight: 16},
  spacer: {width: 44},
  hero: {alignItems: 'center', paddingTop: 26, paddingHorizontal: 20},
  avail: {fontFamily: font.bodySemi, fontSize: 12.5, lineHeight: 12.5, color: color.muted, marginTop: 10},
  over: {fontFamily: font.bodyBold, fontSize: 12.5, lineHeight: 12.5, color: color.udongo, marginTop: 8},
  goesTo: {paddingTop: 22, paddingHorizontal: 20, paddingBottom: 10},
  chips: {flexGrow: 0},
  chipRow: {gap: 8, paddingHorizontal: 20},
  lands: {marginTop: 14, marginHorizontal: 20, borderRadius: 18, backgroundColor: color.paper, paddingVertical: 12, paddingHorizontal: 14, gap: 8},
  landsRow: {flexDirection: 'row', justifyContent: 'space-between', gap: 12},
  landsLabel: {fontFamily: font.bodySemi, fontSize: 13, lineHeight: 16.9, color: color.muted},
  landsValue: {fontFamily: font.bodySemi, fontSize: 13, lineHeight: 16.9, flexShrink: 1},
  right: {textAlign: 'right'},
  bottom: {marginTop: 'auto'},
  go: {paddingTop: 8, paddingHorizontal: 20},
  review: {paddingHorizontal: 20},
  back: {marginTop: 4},
  h1: {fontFamily: font.display, fontSize: 32, lineHeight: 33.6, letterSpacing: -0.64, marginTop: 24},
  card: {marginTop: 20, borderRadius: 26, backgroundColor: color.paper, padding: 20},
  cardAmount: {marginTop: 10},
  rule: {height: 1, backgroundColor: color.line, marginTop: 18, marginBottom: 6},
  row: {flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 10},
  rowLine: {borderTopWidth: 1, borderTopColor: color.line},
  rowLabel: {fontFamily: font.bodySemi, fontSize: 14, lineHeight: 18.2, color: color.muted},
  rowValue: {fontFamily: font.bodySemi, fontSize: 14, lineHeight: 18.2, flexShrink: 1},
  testnet: {fontFamily: font.bodyMedium, fontSize: 12.5, lineHeight: 18.75, color: color.muted, marginTop: 14},
  doneAlloc: {marginTop: 14, paddingVertical: 10, paddingHorizontal: 12},
});
