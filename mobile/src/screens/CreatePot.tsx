import React, {useState} from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {Lock, Target, Wallet} from 'lucide-react-native';

import {api, ApiError, type PotType} from '../api/client';
import {useAuth} from '../auth/AuthContext';
import {Field, Heading, Notice, PrimaryButton, Screen, Subtext} from '../components/ui';
import type {RootStackParamList} from '../navigation/types';
import {darkPalette, lightPalette} from '../theme';
import type {Palette} from '../theme';

const PURPOSES = [
  'Emergency',
  'Rent',
  'School Fees',
  'Travel',
  'Gadget',
  'Car',
  'Home',
  'Business',
  'Just Save',
  'Custom',
];

const TYPES: {value: PotType; title: string; blurb: string}[] = [
  {value: 'FLEXIBLE', title: 'Flexible', blurb: 'Save and withdraw whenever you want.'},
  {value: 'TARGET', title: 'Target', blurb: "Set an amount you're working toward."},
  {value: 'LOCKED', title: 'Locked', blurb: 'Keep your savings untouched until a date.'},
];

function TypeOptionIcon({palette, value}: {palette: Palette; value: PotType}) {
  if (value === 'TARGET') {
    return <Target color={palette.textSecondary} size={20} />;
  }
  if (value === 'LOCKED') {
    return <Lock color={palette.textSecondary} size={20} />;
  }
  return <Wallet color={palette.textSecondary} size={20} />;
}

export function CreatePotScreen() {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {state} = useAuth();
  const [step, setStep] = useState(0);
  const [purpose, setPurpose] = useState('Emergency');
  const [name, setName] = useState('Emergency Fund');
  const [type, setType] = useState<PotType>('FLEXIBLE');
  const [targetAmount, setTargetAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [unlockDate, setUnlockDate] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [createdName, setCreatedName] = useState('');

  function pickPurpose(item: string) {
    setPurpose(item);
    if (item !== 'Custom') {
      setName(item === 'Just Save' ? 'Savings' : item === 'Gadget' ? 'Laptop' : item);
    }
  }

  async function onCreate() {
    if (state.status !== 'signed-in') {
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await api.createPot(state.token, {
        name: name.trim(),
        type,
        targetAmount: targetAmount.trim() ? targetAmount.trim() : undefined,
        targetDate: targetDate.trim() ? targetDate.trim() : undefined,
        unlockDate: unlockDate.trim() ? unlockDate.trim() : undefined,
      });
      if ((result as unknown as {processing?: boolean}).processing === true) {
        setProcessing(true);
      } else {
        setCreatedId(result.pot.id);
        setCreatedName(result.pot.name);
        setStep(4);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create the pot.');
    } finally {
      setPending(false);
    }
  }

  if (step === 4 && createdId) {
    return (
      <Screen palette={palette}>
        <ScrollView contentContainerStyle={styles.content}>
          <Heading palette={palette} text={`Your ${createdName} Pot is ready. 🎯`} />
          <PrimaryButton
            palette={palette}
            title="Add Money"
            onPress={() => navigation.replace('AddMoney', {potId: createdId, potName: createdName})}
          />
          <TouchableOpacity
            style={[styles.secondary, {borderColor: palette.borderDefault}]}
            onPress={() => navigation.replace('PotDetail', {potId: createdId})}>
            <Text style={[styles.secondaryText, {color: palette.textPrimary}]}>View Pot</Text>
          </TouchableOpacity>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen palette={palette}>
      <ScrollView contentContainerStyle={styles.content}>
        {step === 0 ? (
          <View>
            <Heading palette={palette} text="What are you saving for?" />
            <View style={styles.grid}>
              {PURPOSES.map(item => (
                <TouchableOpacity
                  key={item}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: purpose === item ? palette.accentSoft : palette.surfaceRaised,
                      borderColor: purpose === item ? palette.accent : palette.borderDefault,
                    },
                  ]}
                  onPress={() => pickPurpose(item)}
                  accessibilityRole="button"
                  accessibilityLabel={item}>
                  <Text style={[styles.chipText, {color: palette.textPrimary}]}>{item}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <PrimaryButton palette={palette} title="Continue" onPress={() => setStep(1)} />
          </View>
        ) : null}

        {step === 1 ? (
          <View>
            <Heading palette={palette} text="How do you want to save?" />
            {TYPES.map(option => (
              <TouchableOpacity
                key={option.value}
                style={[
                  styles.option,
                  {
                    backgroundColor: palette.surfaceRaised,
                    borderColor: type === option.value ? palette.accent : palette.borderDefault,
                  },
                ]}
                onPress={() => setType(option.value)}
                accessibilityRole="button"
                accessibilityLabel={option.title}>
                <View style={styles.optionRow}>
                  <TypeOptionIcon palette={palette} value={option.value} />
                  <View style={styles.optionText}>
                    <Text style={[styles.optionTitle, {color: palette.textPrimary}]}>{option.title}</Text>
                    <Text style={[styles.optionBlurb, {color: palette.textSecondary}]}>{option.blurb}</Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
            <PrimaryButton palette={palette} title="Continue" onPress={() => setStep(2)} />
          </View>
        ) : null}

        {step === 2 ? (
          <View>
            <Heading palette={palette} text={type === 'FLEXIBLE' ? 'Name your pot' : `Configure your ${type.toLowerCase()} pot`} />
            <Field palette={palette} label="Pot name" value={name} onChangeText={setName} placeholder="Emergency Fund" />
            {type === 'TARGET' || type === 'LOCKED' ? (
              <Field
                palette={palette}
                label={type === 'TARGET' ? 'Target amount (KES)' : 'Target amount, optional (KES)'}
                value={targetAmount}
                onChangeText={setTargetAmount}
                placeholder="150000"
                keyboardType="numeric"
              />
            ) : null}
            {type === 'TARGET' ? (
              <Field
                palette={palette}
                label="Target date, optional (YYYY-MM-DD)"
                value={targetDate}
                onChangeText={setTargetDate}
                placeholder="2027-03-15"
              />
            ) : null}
            {type === 'LOCKED' ? (
              <Field
                palette={palette}
                label="Unlock date (YYYY-MM-DD)"
                value={unlockDate}
                onChangeText={setUnlockDate}
                placeholder="2027-01-05"
              />
            ) : null}
            <PrimaryButton
              palette={palette}
              title="Continue"
              onPress={() => {
                setError(null);
                setStep(3);
              }}
              disabled={name.trim().length === 0}
            />
          </View>
        ) : null}

        {step === 3 ? (
          <View>
            <Heading palette={palette} text="Review your pot" />
            <View style={[styles.review, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}>
              <ReviewRow palette={palette} label="Name" value={name.trim()} />
              <ReviewRow palette={palette} label="Type" value={type} />
              {targetAmount.trim() ? <ReviewRow palette={palette} label="Goal" value={`KES ${targetAmount.trim()}`} /> : null}
              {targetDate.trim() ? <ReviewRow palette={palette} label="Target date" value={targetDate} /> : null}
              {unlockDate.trim() ? <ReviewRow palette={palette} label="Unlock date" value={unlockDate} /> : null}
            </View>
            {type === 'LOCKED' ? (
              <Subtext palette={palette} text="Locked pots cannot be withdrawn before the unlock date. This is enforced below the app, not just on this screen." />
            ) : null}
            {type === 'TARGET' ? (
              <Subtext palette={palette} text="Withdrawing will move you further away from your goal." />
            ) : null}
            {error ? <Notice palette={palette} tone="error" text={error} /> : null}
            {processing ? (
              <Notice
                palette={palette}
                tone="info"
                text="Still processing — your pot will appear with its activity shortly."
              />
            ) : null}
            <PrimaryButton palette={palette} title="Create Pot" onPress={onCreate} loading={pending} />
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function ReviewRow({palette, label, value}: {palette: Palette; label: string; value: string}) {
  return (
    <View style={styles.reviewRow}>
      <Text style={[styles.reviewLabel, {color: palette.textSecondary}]}>{label}</Text>
      <Text style={[styles.reviewValue, {color: palette.textPrimary}]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 32,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 16,
  },
  chip: {
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '700',
  },
  option: {
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 12,
    padding: 16,
  },
  optionRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  optionText: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  optionBlurb: {
    fontSize: 14,
    marginTop: 4,
  },
  review: {
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 16,
    padding: 16,
  },
  reviewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  reviewLabel: {
    fontSize: 14,
  },
  reviewValue: {
    fontSize: 14,
    fontWeight: '800',
  },
  secondary: {
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 12,
    paddingVertical: 15,
  },
  secondaryText: {
    fontSize: 16,
    fontWeight: '800',
  },
});
