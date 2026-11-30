import React, {useState} from 'react';
import {Pressable, ScrollView, StyleSheet, TextInput, View} from 'react-native';
import {type RouteProp, useNavigation, useRoute} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';

import {api, ApiError, type Pot, type PotType} from '../api/client';
import {useAuth} from '../auth/AuthContext';
import {CircleButton, Cta, Eyebrow, Processing, T, useBottomPad, useToast, useTopPad} from '../components/kit';
import {CATEGORIES, groupDigits, potIcon, shortDate} from '../data/visual';
import {Icon} from '../Icon';
import type {IconName} from '../icons';
import type {RootStackParamList} from '../navigation/types';
import {arch, color, font, potColors} from '../theme';

const TYPES: readonly (readonly [PotType, string, string])[] = [
  ['FLEXIBLE', 'Flexible', 'Add or take out any time'],
  ['TARGET', 'Target', 'Work toward an amount'],
  ['LOCKED', 'Locked', 'Untouchable until a date'],
];
const TYPE_LABEL: Record<PotType, string> = {FLEXIBLE: 'Flexible', TARGET: 'Target', LOCKED: 'Locked'};
const JAR: Record<PotType, {bg: string; fg: string}> = {FLEXIBLE: potColors.g, TARGET: potColors.s, LOCKED: potColors.t};
const TARGET_WEEKS = [13, 16, 26, 52];
const UNLOCK_DAYS = [42, 128, 281, 365];

/** YYYY-MM-DD in Nairobi (fixed UTC+3), `days` from today — the format POST /v1/pots validates. */
const dateIn = (days: number): string => new Date(Date.now() + (days * 24 + 3) * 3_600_000).toISOString().slice(0, 10);

const typeFor = (cat: string, current: PotType): PotType =>
  cat === 'school' ? 'LOCKED' : cat === 'emergency' ? 'FLEXIBLE' : current;

function Pill({
  label,
  on,
  onPress,
  height,
  icon,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  height: number;
  icon?: IconName;
}) {
  const fg = on ? color.cream : color.ink;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={3}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{selected: on}}
      style={[
        styles.pill,
        {height, borderRadius: height / 2, backgroundColor: on ? color.ink : color.paper},
        icon ? styles.pillWithIcon : null,
      ]}>
      {icon ? <Icon name={icon} size={16} color={fg} /> : null}
      <T style={[styles.pillText, {color: fg}]}>{label}</T>
    </Pressable>
  );
}

export function CreatePotScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {params} = useRoute<RouteProp<RootStackParamList, 'CreatePot'>>();
  const {state} = useAuth();
  const toast = useToast();
  const top = useTopPad();
  const bottom = useBottomPad();

  const initial = CATEGORIES.find(c => c[0] === params?.category) ?? CATEGORIES[4]!;
  const [cat, setCat] = useState<string>(initial[0]);
  const [name, setName] = useState(initial[2]);
  const [type, setType] = useState<PotType>(typeFor(initial[0], 'TARGET'));
  const [amount, setAmount] = useState('');
  const [dates] = useState(() => ({target: TARGET_WEEKS.map(w => dateIn(w * 7)), unlock: UNLOCK_DAYS.map(dateIn)}));
  const [targetDate, setTargetDate] = useState(dates.target[1]!);
  const [unlockDate, setUnlockDate] = useState(dates.unlock[0]!);
  const [step, setStep] = useState<'build' | 'review' | 'processing' | 'done'>('build');
  const [created, setCreated] = useState<Pot | null>(null);

  const isTarget = type === 'TARGET';
  const isLocked = type === 'LOCKED';
  const amt = BigInt(amount || '0');
  const amtF = amt > 0n ? groupDigits(amt) : null;
  const ok = name.trim().length > 0 && (!isTarget || amt > 0n);
  const jar = JAR[type];
  const icon = potIcon(name);
  const onAmount = (text: string) => setAmount(text.replace(/\D/g, '').slice(0, 8));

  async function onCreate() {
    if (state.status !== 'signed-in') {
      return;
    }
    setStep('processing');
    try {
      const result = await api.createPot(state.token, {
        name: name.trim(),
        type,
        targetAmount: type !== 'FLEXIBLE' && amt > 0n ? amt.toString() : undefined,
        targetDate: isTarget ? targetDate : undefined,
        unlockDate: isLocked ? unlockDate : undefined,
      });
      if ((result as unknown as {processing?: boolean}).processing === true) {
        toast('Still processing — your pot will appear with its activity shortly.');
        navigation.goBack();
      } else {
        setCreated(result.pot);
        setStep('done');
      }
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not create the pot.');
      setStep('review');
    }
  }

  if (step === 'processing') {
    return <Processing title="Making your pot…" subtitle="Setting it up on the Pot Engine." />;
  }

  if (step === 'done' && created) {
    return (
      <View style={[styles.done, {paddingTop: top, paddingBottom: bottom}]}>
        <View style={styles.doneBody}>
          <View style={[styles.doneJar, arch(128), {backgroundColor: jar.bg}]}>
            <Icon name={icon} size={44} color={jar.fg} />
          </View>
          <T style={styles.doneEyebrow}>HONGERA!</T>
          <T style={styles.doneTitle}>Your {created.name} pot is ready.</T>
          <T style={styles.doneText}>Haba na haba: start with any amount.</T>
        </View>
        <View style={styles.doneButtons}>
          <Pressable
            onPress={() => navigation.replace('PotDetail', {potId: created.id})}
            accessibilityRole="button"
            style={[styles.doneBtn, {backgroundColor: color.paper}]}>
            <T style={styles.doneBtnText}>View pot</T>
          </Pressable>
          <Pressable
            onPress={() => navigation.replace('Money', {mode: 'add', destId: created.id})}
            accessibilityRole="button"
            style={[styles.doneBtn, {backgroundColor: color.ink}]}>
            <T style={[styles.doneBtnText, {color: color.cream}]}>Add money</T>
          </Pressable>
        </View>
      </View>
    );
  }

  if (step === 'review') {
    const sentenceEnd =
      type === 'FLEXIBLE'
        ? 'open any time'
        : isTarget
        ? `KES ${amtF ?? '…'} by ${shortDate(targetDate)}`
        : `locked until ${shortDate(unlockDate)}`;
    return (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.review, {paddingTop: top, paddingBottom: bottom}]}>
        <CircleButton kind="back" onPress={() => setStep('build')} style={styles.reviewBack} />
        <T style={styles.reviewTitle}>Review your pot</T>
        <View style={styles.previewRow}>
          <View style={[styles.preview, arch(128), {backgroundColor: jar.bg}]}>
            <Icon name={icon} size={26} color={jar.fg} />
            <T style={[styles.previewName, {color: jar.fg}]}>{name.trim()}</T>
            <T style={[styles.previewBal, {color: jar.fg}]}>0</T>
          </View>
          <T style={styles.sentence}>
            "I'm saving for {name.trim()}, {sentenceEnd}."
          </T>
        </View>
        <View style={styles.table}>
          <View style={styles.tableRow}>
            <T style={styles.tableLabel}>Type</T>
            <T style={styles.tableValue}>{TYPE_LABEL[type]} pot</T>
          </View>
          {isTarget ? (
            <View style={[styles.tableRow, styles.tableLine]}>
              <T style={styles.tableLabel}>Goal</T>
              <T style={styles.tableValue}>
                KES {amtF ?? '—'} by {shortDate(targetDate)}
              </T>
            </View>
          ) : null}
          {isLocked ? (
            <View style={[styles.tableRow, styles.tableLine]}>
              <T style={styles.tableLabel}>Opens</T>
              <T style={styles.tableValue}>{shortDate(unlockDate)}</T>
            </View>
          ) : null}
        </View>
        {isLocked ? (
          <View style={styles.lockNote}>
            <T style={styles.lockNoteText}>
              You can't withdraw before the unlock date. The contract enforces this, not just the app.
            </T>
          </View>
        ) : null}
        <Cta label="Create pot" arrow onPress={onCreate} style={styles.reviewCta} />
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{paddingTop: top, paddingBottom: bottom}}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets>
      <View style={styles.header}>
        <CircleButton kind="close" onPress={() => navigation.goBack()} />
        <T style={styles.headerTitle}>New pot</T>
        <View style={styles.headerSpacer} />
      </View>
      <T style={styles.lead}>I'm saving for</T>
      <View style={[styles.wrap, styles.cats]}>
        {CATEGORIES.map(([key, label, autoName]) => (
          <Pill
            key={key}
            label={label}
            icon={key}
            height={40}
            on={cat === key}
            onPress={() => {
              setCat(key);
              setName(autoName);
              setType(typeFor(key, type));
            }}
          />
        ))}
      </View>
      <View style={styles.field}>
        <Eyebrow size={10.5}>CALL IT</Eyebrow>
        <TextInput
          value={name}
          onChangeText={setName}
          maxLength={24}
          allowFontScaling={false}
          accessibilityLabel="Pot name"
          style={styles.input}
        />
      </View>
      <T style={styles.lead2}>and I want it to be</T>
      <View style={styles.types}>
        {TYPES.map(([key, title, blurb]) => {
          const on = type === key;
          return (
            <Pressable
              key={key}
              onPress={() => setType(key)}
              accessibilityRole="button"
              accessibilityLabel={`${title}. ${blurb}`}
              accessibilityState={{selected: on}}
              style={[styles.type, {backgroundColor: on ? color.ink : color.paper}]}>
              <T style={[styles.typeTitle, {color: on ? color.cream : color.ink}]}>{title}</T>
              <T style={[styles.typeBlurb, {color: on ? 'rgba(247,241,230,0.7)' : color.muted}]}>{blurb}</T>
            </Pressable>
          );
        })}
      </View>
      {isTarget ? (
        <>
          <View style={[styles.field, styles.fieldTarget]}>
            <Eyebrow size={10.5}>AIMING FOR (KES)</Eyebrow>
            <TextInput
              value={amount}
              onChangeText={onAmount}
              placeholder="150000"
              placeholderTextColor={color.track}
              keyboardType="number-pad"
              allowFontScaling={false}
              accessibilityLabel="Target amount in KES"
              style={styles.input}
            />
          </View>
          <Eyebrow size={10.5} style={styles.byLabel}>
            BY
          </Eyebrow>
          <View style={[styles.wrap, styles.dates]}>
            {dates.target.map(d => (
              <Pill key={d} label={shortDate(d)} height={38} on={targetDate === d} onPress={() => setTargetDate(d)} />
            ))}
          </View>
        </>
      ) : null}
      {isLocked ? (
        <>
          <Eyebrow size={10.5} style={styles.untilLabel}>
            LOCKED UNTIL
          </Eyebrow>
          <View style={[styles.wrap, styles.dates]}>
            {dates.unlock.map(d => (
              <Pill key={d} label={shortDate(d)} height={38} on={unlockDate === d} onPress={() => setUnlockDate(d)} />
            ))}
          </View>
          <View style={styles.field}>
            <Eyebrow size={10.5}>GOAL · OPTIONAL (KES)</Eyebrow>
            <TextInput
              value={amount}
              onChangeText={onAmount}
              placeholder="120000"
              placeholderTextColor={color.track}
              keyboardType="number-pad"
              allowFontScaling={false}
              accessibilityLabel="Optional goal amount in KES"
              style={[styles.input, styles.inputOptional]}
            />
          </View>
        </>
      ) : null}
      <Cta label="Review pot" disabled={!ok} dim={0.35} onPress={() => setStep('review')} style={styles.buildCta} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: color.cream},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
    paddingHorizontal: 16,
  },
  headerTitle: {fontFamily: font.bodyBold, fontSize: 16, lineHeight: 20},
  headerSpacer: {width: 44},
  lead: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 33.6,
    letterSpacing: -0.56,
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  lead2: {fontFamily: font.display, fontSize: 22, lineHeight: 26.4, paddingTop: 22, paddingHorizontal: 20},
  wrap: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 20},
  cats: {paddingTop: 14},
  dates: {paddingTop: 10},
  pill: {flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14},
  pillWithIcon: {paddingLeft: 10, paddingRight: 13},
  pillText: {fontFamily: font.bodyBold, fontSize: 13, lineHeight: 17},
  field: {paddingTop: 18, paddingHorizontal: 20},
  fieldTarget: {paddingTop: 20},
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
  inputOptional: {height: 44, fontSize: 22, borderBottomColor: color.lineStrong},
  types: {gap: 8, paddingTop: 12, paddingHorizontal: 20},
  type: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 18,
    paddingVertical: 13,
    paddingHorizontal: 16,
    minHeight: 44,
  },
  typeTitle: {fontFamily: font.bodyBold, fontSize: 15, lineHeight: 18},
  typeBlurb: {fontFamily: font.bodyMedium, fontSize: 12.5, lineHeight: 18},
  byLabel: {paddingTop: 16, paddingHorizontal: 20},
  untilLabel: {paddingTop: 20, paddingHorizontal: 20},
  buildCta: {marginTop: 24, marginHorizontal: 20},

  review: {flexGrow: 1, paddingHorizontal: 20},
  reviewBack: {marginTop: 4},
  reviewTitle: {fontFamily: font.display, fontSize: 32, lineHeight: 33.6, letterSpacing: -0.64, marginTop: 24},
  previewRow: {flexDirection: 'row', alignItems: 'flex-end', gap: 16, marginTop: 22},
  preview: {width: 128, height: 178, alignItems: 'center', paddingTop: 24, paddingHorizontal: 12, paddingBottom: 14},
  previewName: {fontFamily: font.bodyBold, fontSize: 13, lineHeight: 15.6, textAlign: 'center', marginTop: 'auto'},
  previewBal: {fontFamily: font.display, fontSize: 22, lineHeight: 22, marginTop: 6},
  sentence: {flex: 1, fontFamily: font.display, fontSize: 20, lineHeight: 26, paddingBottom: 6},
  table: {marginTop: 20, borderRadius: 22, backgroundColor: color.paper, paddingVertical: 6, paddingHorizontal: 18},
  tableRow: {flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 12},
  tableLine: {borderTopWidth: 1, borderTopColor: color.line},
  tableLabel: {fontFamily: font.bodySemi, fontSize: 14, lineHeight: 18.2, color: color.muted},
  tableValue: {fontFamily: font.bodySemi, fontSize: 14, lineHeight: 18.2, flexShrink: 1, textAlign: 'right'},
  lockNote: {
    marginTop: 12,
    borderRadius: 16,
    backgroundColor: color.udongoSoft,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  lockNoteText: {fontFamily: font.bodySemi, fontSize: 13, lineHeight: 18.85},
  reviewCta: {marginTop: 'auto'},

  done: {flex: 1, paddingHorizontal: 20, backgroundColor: color.cream},
  doneBody: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  doneJar: {width: 128, height: 170, alignItems: 'center', justifyContent: 'center'},
  doneEyebrow: {
    fontFamily: font.bodyBold,
    fontSize: 14,
    lineHeight: 14,
    letterSpacing: 2.24,
    color: color.mwitu,
    marginTop: 28,
  },
  doneTitle: {
    fontFamily: font.display,
    fontSize: 32,
    lineHeight: 35.2,
    letterSpacing: -0.64,
    marginTop: 10,
    textAlign: 'center',
  },
  doneText: {
    fontFamily: font.bodyMedium,
    fontSize: 14.5,
    lineHeight: 21.75,
    color: color.muted,
    marginTop: 10,
    textAlign: 'center',
  },
  doneButtons: {flexDirection: 'row', gap: 8},
  doneBtn: {flex: 1, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center'},
  doneBtnText: {fontFamily: font.bodyBold, fontSize: 15, lineHeight: 19},
});
