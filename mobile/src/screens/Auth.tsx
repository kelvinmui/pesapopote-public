import React, {useState} from 'react';
import {ScrollView, StyleSheet, useColorScheme, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';

import {api, ApiError} from '../api/client';
import {useAuth} from '../auth/AuthContext';
import {Field, Heading, Notice, PrimaryButton, Screen, Subtext, TestnetBanner} from '../components/ui';
import {darkPalette, lightPalette} from '../theme';
import type {RootStackParamList} from '../navigation/types';

export function PhoneScreen() {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [phone, setPhone] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onContinue() {
    setPending(true);
    setError(null);
    try {
      await api.requestOtp(phone);
      navigation.navigate('Verify', {phone});
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Screen palette={palette}>
      <ScrollView contentContainerStyle={styles.centered}>
        <Heading palette={palette} text="Welcome to Pesapopote" align="center" />
        <Subtext
          palette={palette}
          text="Enter your phone number to start saving toward what matters."
          align="center"
        />
        <Field
          palette={palette}
          label="Phone number"
          value={phone}
          onChangeText={setPhone}
          placeholder="0712 345 678"
          keyboardType="phone-pad"
        />
        {error ? <Notice palette={palette} tone="error" text={error} /> : null}
        <PrimaryButton
          palette={palette}
          title="Continue"
          onPress={onContinue}
          disabled={phone.trim().length < 9}
          loading={pending}
        />
        <TestnetBanner palette={palette} />
      </ScrollView>
    </Screen>
  );
}

export function VerifyScreen({route}: {route: {params: {phone: string}}}) {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {signIn} = useAuth();
  const {phone} = route.params;
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onVerify() {
    setPending(true);
    setError(null);
    try {
      const result = await api.verifyOtp(phone, code);
      await signIn(result.token);
    } catch (err) {
      if (err instanceof ApiError && err.message.includes('First name')) {
        navigation.navigate('ProfileSetup', {phone, code});
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Screen palette={palette}>
      <ScrollView contentContainerStyle={styles.centered}>
        <Heading palette={palette} text="Check your code" align="center" />
        <Subtext palette={palette} text={`Enter the demo verification code for ${phone}.`} align="center" />
        <Field
          palette={palette}
          label="Verification code"
          value={code}
          onChangeText={setCode}
          placeholder="123456"
          keyboardType="numeric"
        />
        <View style={styles.hint}>
          <Subtext palette={palette} text="Demo build: the test code is 123456." />
        </View>
        {error ? <Notice palette={palette} tone="error" text={error} /> : null}
        <PrimaryButton
          palette={palette}
          title="Verify"
          onPress={onVerify}
          disabled={code.trim().length < 3}
          loading={pending}
        />
      </ScrollView>
    </Screen>
  );
}

export function ProfileSetupScreen({
  route,
}: {
  route: {params: {phone: string; code: string}};
}) {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const {signIn} = useAuth();
  const {phone, code} = route.params;
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onStartSaving() {
    setPending(true);
    setError(null);
    try {
      const result = await api.verifyOtp(
        phone,
        code,
        firstName.trim(),
        lastName.trim() || undefined,
      );
      await signIn(result.token);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Screen palette={palette}>
      <ScrollView contentContainerStyle={styles.centered}>
        <Heading palette={palette} text="Start saving" align="center" />
        <Subtext palette={palette} text="Tell us your name so your pots feel like yours." align="center" />
        <Field
          palette={palette}
          label="First name"
          value={firstName}
          onChangeText={setFirstName}
          placeholder="Mary"
        />
        <Field
          palette={palette}
          label="Last name (optional)"
          value={lastName}
          onChangeText={setLastName}
          placeholder="Wanjiku"
        />
        {error ? <Notice palette={palette} tone="error" text={error} /> : null}
        <PrimaryButton
          palette={palette}
          title="Start Saving"
          onPress={onStartSaving}
          disabled={firstName.trim().length === 0}
          loading={pending}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 32,
  },
  centered: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: 32,
  },
  hint: {
    marginTop: 8,
  },
});
