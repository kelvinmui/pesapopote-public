import {Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Typed client for the Fastify API. Amounts travel as decimal strings of KES
 * minor units; no floating-point arithmetic happens on device either.
 */

// A physical iPhone can't reach the Mac via localhost; use the Mac's Bonjour name.
const HOST = Platform.OS === 'android' ? '10.0.2.2' : 'RayMacBook.local';
const PORT = 3001;
export const API_BASE_URL = `http://${HOST}:${PORT}`;

const TOKEN_KEY = 'pesapopote.token';

export type PotType = 'FLEXIBLE' | 'TARGET' | 'LOCKED';

export type Pot = {
  id: string;
  name: string;
  type: PotType;
  targetAmountMinor: string | null;
  targetDate: string | null;
  unlockAt: string | null;
  balanceMinor: string;
  status: string;
  locked: boolean;
  progress: number | null;
  remainingMinor: string | null;
  goalReached: boolean;
  pacing: {weeklyMinor: string; weeksLeft: number} | null;
  createdAt: string;
};

export type SavingsRule = {
  id: string;
  type: string;
  /** PERCENTAGE splits every deposit; PAYDAY moves a fixed amount on a day each month. */
  kind: 'PERCENTAGE' | 'PAYDAY';
  percentageBps: number | null;
  amountMinor: string | null;
  dayOfMonth: number | null;
  destinationPotId: string;
  destinationName: string;
  active: boolean;
  description: string;
};

export type Activity = {
  id: string;
  type: string;
  amountMinor: string | null;
  status: string;
  potId: string | null;
  potName: string | null;
  relatedPotId: string | null;
  relatedPotName: string | null;
  transactionHash?: string | null;
  occurredAt: string;
  createdAt: string;
};

export type Wallet = {
  balanceMinor: string;
  address: string;
};

export type WalletResult = {
  balanceMinor: string;
  transactionHash: string;
  activity: Activity;
};

export type Insights = {
  totalBalanceMinor: string;
  monthToDateMinor: string;
  activePots: number;
  goalsReached: number;
  activeRules: number;
  /** Consecutive ISO weeks, ending this week or last, with at least one deposit. */
  streakWeeks: number;
  /** Total moved by Autopilot rules in the current Nairobi calendar month. */
  autoSavedThisMonthMinor: string;
  closestGoal: {
    potId: string;
    name: string;
    progress: number | null;
    remainingMinor: string | null;
    pacing: {weeklyMinor: string; weeksLeft: number} | null;
  } | null;
};

export type ActivityDetail = {
  activity: Activity;
  stellar: {
    network: string;
    transactionHash: string | null;
    contractId: string | null;
    verification: string;
    note: string;
  };
};

export type Profile = {
  id: string;
  phone: string;
  firstName: string;
  lastName: string | null;
};

export class ApiError extends Error {
  status: number;
  code: string;
  unlockAt?: string;

  constructor(status: number, code: string, message: string, unlockAt?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.unlockAt = unlockAt;
  }
}

export async function loadToken(): Promise<string | null> {
  return AsyncStorage.getItem(TOKEN_KEY);
}

export async function saveToken(token: string): Promise<void> {
  await AsyncStorage.setItem(TOKEN_KEY, token);
}

export async function clearToken(): Promise<void> {
  await AsyncStorage.removeItem(TOKEN_KEY);
}

function newIdempotencyKey(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

async function request<T>(
  path: string,
  token: string | null,
  options: {
    method?: string;
    body?: unknown;
    idempotent?: boolean;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {'Content-Type': 'application/json'};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (options.idempotent) {
    headers['X-Idempotency-Key'] = newIdempotencyKey();
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const json = (await response.json()) as unknown;
  if (!response.ok) {
    const err = json as {
      error?: {code?: string; message?: string; unlockAt?: string};
    };
    throw new ApiError(
      response.status,
      err.error?.code ?? 'UNAVAILABLE',
      err.error?.message ?? 'Something went wrong. Please try again.',
      err.error?.unlockAt,
    );
  }
  return json as T;
}

export const api = {
  requestOtp: (phone: string) =>
    request<{sent: boolean; devCode?: string}>('/v1/auth/otp/request', null, {
      method: 'POST',
      body: {phone},
    }),
  verifyOtp: (phone: string, code: string, firstName?: string, lastName?: string) =>
    request<{token: string; user: Profile}>('/v1/auth/otp/verify', null, {
      method: 'POST',
      body: {phone, code, firstName, lastName},
    }),
  me: (token: string) => request<Profile>('/v1/me', token),
  pots: (token: string) =>
    request<{pots: Pot[]; totalBalanceMinor: string}>('/v1/pots', token),
  potDetail: (token: string, id: string) =>
    request<{pot: Pot; recentActivity: Activity[]}>(`/v1/pots/${id}`, token),
  createPot: (
    token: string,
    input: {
      name: string;
      type: PotType;
      targetAmount?: string;
      targetDate?: string;
      unlockDate?: string;
    },
  ) =>
    request<{pot: Pot}>('/v1/pots', token, {
      method: 'POST',
      body: input,
      idempotent: true,
    }),
  deposit: (token: string, potId: string, amount: string) =>
    request<{pot: Pot | null; destinationPot: Pot | null; allocationMinor: string}>(
      `/v1/pots/${potId}/deposits`,
      token,
      {method: 'POST', body: {amount}, idempotent: true},
    ),
  withdraw: (token: string, potId: string, amount: string) =>
    request<{pot: Pot | null; withdrawnMinor: string}>(
      `/v1/pots/${potId}/withdrawals`,
      token,
      {method: 'POST', body: {amount}, idempotent: true},
    ),
  rules: (token: string) => request<{rules: SavingsRule[]}>('/v1/rules', token),
  createRule: (token: string, percentageBps: number, destinationPotId: string) =>
    request<{rule: SavingsRule}>('/v1/rules', token, {
      method: 'POST',
      body: {percentageBps, destinationPotId},
    }),
  createPaydayRule: (token: string, amount: string, dayOfMonth: number, destinationPotId: string) =>
    request<{rule: SavingsRule}>('/v1/rules', token, {
      method: 'POST',
      body: {kind: 'PAYDAY', amount, dayOfMonth, destinationPotId},
    }),
  toggleRule: (token: string, id: string, active: boolean) =>
    request<{rule: {id: string; active: boolean}}>(`/v1/rules/${id}`, token, {
      method: 'PATCH',
      body: {active},
    }),
  activity: (token: string) =>
    request<{activities: Activity[]}>('/v1/activity?limit=100', token),
  insights: (token: string) => request<Insights>('/v1/insights', token),
  wallet: (token: string) => request<Wallet>('/v1/wallet', token),
  topup: (token: string, amount: string) =>
    request<WalletResult>('/v1/wallet/topup', token, {
      method: 'POST',
      body: {amount},
      idempotent: true,
    }),
  cashout: (token: string, amount: string) =>
    request<WalletResult>('/v1/wallet/cashout', token, {
      method: 'POST',
      body: {amount},
      idempotent: true,
    }),
  activityDetail: (token: string, id: string) =>
    request<ActivityDetail>(`/v1/activity/${id}`, token),
};
