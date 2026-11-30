import React, {useEffect, useState} from 'react';
import {KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import Svg, {Circle, Defs, Pattern, Rect} from 'react-native-svg';

import {api, ApiError} from '../api/client';
import {useAuth} from '../auth/AuthContext';
import {CircleButton, Cta, Eyebrow, T, useBottomPad, useToast, useTopPad} from '../components/kit';
import {LogoMark, Wordmark} from '../components/Logo';
import type {RootStackParamList} from '../navigation/types';
import {arch, color, font} from '../theme';

const DEMO_CODE = '123456';
const RESEND_SECONDS = 45;

const messageOf = (err: unknown) => (err instanceof ApiError ? err.message : 'Please try again.');

/** "+254712345678" → "+254 712 345 678". Other countries are shown as stored. */
export const showPhone = (e164: string) =>
  e164.startsWith('+254') ? `+254 ${e164.slice(4).replace(/(\d{3})(?=\d)/g, '$1 ')}` : e164;

function Form({children, padded}: {children: React.ReactNode; padded?: boolean}) {
  const top = useTopPad();
  const bottom = useBottomPad();
  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={styles.flex}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{paddingTop: top, paddingBottom: bottom, paddingHorizontal: padded ? 24 : 0}}>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function WelcomeScreen({navigation}: NativeStackScreenProps<RootStackParamList, 'Welcome'>) {
  const toast = useToast();
  const [phone, setPhone] = useState('');
  const [pending, setPending] = useState(false);
  const digits = phone.replace(/\D/g, '');
  const ready = digits.length >= 9;

  async function onStart() {
    if (!ready) {
      toast('Enter your 9-digit Safaricom or Airtel number.');
      return;
    }
    const e164 = `+254${digits.replace(/^(254|0)/, '')}`;
    setPending(true);
    try {
      await api.requestOtp(e164);
      navigation.navigate('Verify', {phone: e164});
    } catch (err) {
      toast(messageOf(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Form>
      <View style={styles.window}>
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
          <Defs>
            <Pattern id="dots" width={16} height={16} patternUnits="userSpaceOnUse">
              <Circle cx={8} cy={8} r={1.6} fill="rgba(247,241,230,0.07)" />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#dots)" />
        </Svg>
        <View style={styles.mark}>
          <LogoMark width={92} />
        </View>
        <Wordmark size={36} textColor={color.cream} potColor={color.udongoOnInk} style={styles.wordmark} />
        <T style={styles.proverb}>Haba na haba hujaza kibaba{'\n'}little by little fills the pot</T>
        <View style={styles.shelf}>
          <View style={[arch(30, 4), {width: 30, height: 42, backgroundColor: color.mwitu}]} />
          <View style={[arch(38, 4), {width: 38, height: 58, backgroundColor: color.zafarani}]} />
          <View style={[arch(26, 4), {width: 26, height: 34, backgroundColor: color.udongo}]} />
        </View>
      </View>
      <View style={styles.welcomeBody}>
        <T style={styles.karibu}>Karibu.</T>
        <T style={styles.welcomeSub}>Save toward what matters, a little at a time.</T>
        <View style={styles.phoneField}>
          <View style={styles.prefix}>
            <T style={styles.inputText}>+254</T>
          </View>
          <TextInput
            value={phone}
            onChangeText={v => setPhone(v.replace(/[^\d ]/g, '').slice(0, 12))}
            placeholder="712 345 678"
            placeholderTextColor={color.muted}
            keyboardType="phone-pad"
            returnKeyType="done"
            onSubmitEditing={onStart}
            allowFontScaling={false}
            accessibilityLabel="Phone number"
            style={[styles.inputText, styles.phoneInput]}
          />
        </View>
        <Cta
          arrow
          label="Anza kuweka akiba · Start"
          onPress={onStart}
          disabled={pending}
          style={ready ? null : styles.dim}
        />
        <T style={styles.testnet}>Testnet demo · no real KES is moved</T>
      </View>
    </Form>
  );
}

export function VerifyScreen({navigation, route}: NativeStackScreenProps<RootStackParamList, 'Verify'>) {
  const toast = useToast();
  const {signIn} = useAuth();
  const {phone} = route.params;
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [left, setLeft] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (left === 0) {
      return;
    }
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  async function onVerify() {
    if (code.length < 6) {
      toast(`That code didn't match. The demo code is ${DEMO_CODE}.`);
      return;
    }
    setPending(true);
    try {
      const result = await api.verifyOtp(phone, code);
      await signIn(result.token);
    } catch (err) {
      if (err instanceof ApiError && err.message.includes('First name')) {
        navigation.navigate('Name', {phone, code});
      } else {
        toast(messageOf(err));
      }
    } finally {
      setPending(false);
    }
  }

  async function onResend() {
    setLeft(RESEND_SECONDS);
    try {
      await api.requestOtp(phone);
    } catch (err) {
      setLeft(0);
      toast(messageOf(err));
    }
  }

  return (
    <Form padded>
      <CircleButton kind="back" onPress={navigation.goBack} />
      <T style={styles.title}>Check your code</T>
      <T style={styles.sub}>
        We sent a 6-digit code to <T style={styles.subStrong}>{showPhone(phone)}</T>.
      </T>
      <View style={styles.boxes}>
        {Array.from({length: 6}, (_, i) => (
          <View
            key={i}
            style={[
              styles.box,
              {borderColor: i === code.length ? color.udongo : code[i] ? color.ink : color.lineStrong},
            ]}>
            <T style={styles.boxText}>{code[i] ?? ''}</T>
          </View>
        ))}
        <TextInput
          value={code}
          onChangeText={v => setCode(v.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          autoFocus
          caretHidden
          contextMenuHidden
          selectionColor="transparent"
          accessibilityLabel="Verification code"
          style={styles.hiddenInput}
        />
      </View>
      <View style={styles.hintRow}>
        <T style={styles.hint}>Demo build · the code is {DEMO_CODE}</T>
        <Pressable onPress={() => setCode(DEMO_CODE)} hitSlop={14} accessibilityRole="button" accessibilityLabel="Fill it in">
          <T style={[styles.hint, styles.link]}>Fill it in</T>
        </Pressable>
      </View>
      <Cta label="Verify" onPress={onVerify} disabled={pending} style={[styles.cta, code.length === 6 ? null : styles.dim]} />
      {left > 0 ? (
        <T style={styles.resend}>Resend code in 0:{String(left).padStart(2, '0')}</T>
      ) : (
        <Pressable onPress={onResend} hitSlop={16} accessibilityRole="button" accessibilityLabel="Resend code">
          <T style={[styles.resend, styles.link]}>Resend code</T>
        </Pressable>
      )}
    </Form>
  );
}

export function NameScreen({navigation, route}: NativeStackScreenProps<RootStackParamList, 'Name'>) {
  const toast = useToast();
  const {signIn} = useAuth();
  const {phone, code} = route.params;
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [pending, setPending] = useState(false);
  const name = first.trim();

  async function onStartSaving() {
    if (!name) {
      toast('Add your first name to continue.');
      return;
    }
    setPending(true);
    try {
      const result = await api.verifyOtp(phone, code, name, last.trim() || undefined);
      await signIn(result.token);
      toast(`Karibu, ${name}! Your pots are ready.`);
    } catch (err) {
      setPending(false);
      toast(messageOf(err));
    }
  }

  return (
    <Form padded>
      <CircleButton kind="back" onPress={navigation.goBack} />
      <T style={styles.title}>What should we call you?</T>
      <T style={styles.sub}>So your pots feel like yours.</T>
      <Eyebrow style={styles.label28}>FIRST NAME</Eyebrow>
      <TextInput
        value={first}
        onChangeText={setFirst}
        placeholder="Mary"
        placeholderTextColor={color.muted}
        autoFocus
        autoCapitalize="words"
        textContentType="givenName"
        returnKeyType="next"
        allowFontScaling={false}
        accessibilityLabel="First name"
        style={[styles.inputText, styles.nameInput]}
      />
      <Eyebrow style={styles.label18}>LAST NAME · OPTIONAL</Eyebrow>
      <TextInput
        value={last}
        onChangeText={setLast}
        placeholder="Wanjiku"
        placeholderTextColor={color.muted}
        autoCapitalize="words"
        textContentType="familyName"
        returnKeyType="done"
        onSubmitEditing={onStartSaving}
        allowFontScaling={false}
        accessibilityLabel="Last name, optional"
        style={[styles.inputText, styles.nameInput, {borderColor: color.lineStrong}]}
      />
      <Cta arrow label="Start saving" onPress={onStartSaving} disabled={pending} style={[styles.cta, name ? null : styles.dim]} />
    </Form>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1, backgroundColor: color.cream},
  dim: {opacity: 0.4},
  window: {
    ...arch(360, 30),
    marginTop: 2,
    marginHorizontal: 14,
    height: 420,
    paddingBottom: 26,
    backgroundColor: color.ink,
    overflow: 'hidden',
    alignItems: 'center',
  },
  mark: {marginTop: 66},
  wordmark: {marginTop: 20},
  proverb: {
    fontFamily: font.body,
    fontSize: 13,
    lineHeight: 19.5,
    color: 'rgba(247,241,230,0.72)',
    textAlign: 'center',
    marginTop: 10,
  },
  shelf: {
    marginTop: 'auto',
    alignSelf: 'stretch',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    gap: 8,
    borderBottomWidth: 2,
    borderBottomColor: 'rgba(247,241,230,0.22)',
  },
  welcomeBody: {paddingTop: 22, paddingHorizontal: 24, gap: 12},
  karibu: {fontFamily: font.display, fontSize: 34, lineHeight: 34, letterSpacing: -0.68},
  welcomeSub: {fontFamily: font.body, fontSize: 15, lineHeight: 22.5, color: color.muted, marginTop: -2},
  phoneField: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 58,
    borderRadius: 18,
    backgroundColor: color.paper,
    borderWidth: 2,
    borderColor: color.ink,
    marginTop: 4,
    overflow: 'hidden',
  },
  prefix: {
    alignSelf: 'stretch',
    justifyContent: 'center',
    paddingLeft: 16,
    paddingRight: 14,
    borderRightWidth: 2,
    borderRightColor: color.lineStrong,
  },
  inputText: {fontFamily: font.bodySemi, fontSize: 17, color: color.ink},
  phoneInput: {flex: 1, minWidth: 0, alignSelf: 'stretch', paddingVertical: 0, paddingHorizontal: 14},
  testnet: {fontFamily: font.bodyMedium, fontSize: 12, lineHeight: 16.8, color: color.muted, textAlign: 'center'},
  title: {fontFamily: font.display, fontSize: 34, lineHeight: 35.7, letterSpacing: -0.68, marginTop: 28},
  sub: {fontFamily: font.body, fontSize: 15, lineHeight: 22.5, color: color.muted, marginTop: 10},
  subStrong: {fontFamily: font.bodyBold, fontSize: 15, lineHeight: 22.5, color: color.ink},
  boxes: {flexDirection: 'row', gap: 8, marginTop: 28},
  box: {
    flex: 1,
    height: 62,
    borderRadius: 16,
    backgroundColor: color.paper,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxText: {fontFamily: font.display, fontSize: 26, lineHeight: 26},
  // Transparent text rather than opacity 0: iOS does not deliver touches to fully transparent views.
  hiddenInput: {...StyleSheet.absoluteFill, color: 'transparent', fontSize: 16, padding: 0},
  hintRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16},
  hint: {fontFamily: font.bodyMedium, fontSize: 13, lineHeight: 16.9, color: color.muted},
  link: {fontFamily: font.bodyBold, color: color.udongo},
  cta: {marginTop: 36},
  resend: {fontFamily: font.bodyMedium, fontSize: 13, lineHeight: 13, color: color.muted, textAlign: 'center', marginTop: 18},
  label28: {marginTop: 28},
  label18: {marginTop: 18},
  nameInput: {
    height: 58,
    borderRadius: 18,
    backgroundColor: color.paper,
    borderWidth: 2,
    borderColor: color.ink,
    paddingVertical: 0,
    paddingHorizontal: 16,
    marginTop: 8,
  },
});
