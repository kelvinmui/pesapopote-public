import type {Activity, Pot, SavingsRule} from '../api/client';
import {formatMinorUnits} from '../api/format';
import type {IconName} from '../icons';
import {color, potColors, type PotColorKey} from '../theme';

/** "32,000" — a KES amount without the prefix. String/bigint only, never floats. */
export const kes = (minor: string | null): string => formatMinorUnits(minor).replace('KES ', '');

/** "5 Jan 2027" in Nairobi time. */
export function shortDate(iso: string, withYear = true): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? {year: 'numeric'} : {}),
    timeZone: 'Africa/Nairobi',
  });
}

export const ordinal = (d: number): string =>
  d + (d === 1 || d === 21 || d === 31 ? 'st' : d === 2 || d === 22 ? 'nd' : d === 3 || d === 23 ? 'rd' : 'th');

/** [icon, chip label, auto-name] — the Create Pot categories, in prototype order. */
export const CATEGORIES: readonly (readonly [IconName, string, string])[] = [
  ['emergency', 'Emergency', 'Emergency Fund'],
  ['rent', 'Rent', 'Rent'],
  ['school', 'School Fees', 'School Fees'],
  ['travel', 'Travel', 'Holiday'],
  ['gadget', 'Gadget', 'Laptop'],
  ['car', 'Car', 'Car'],
  ['house', 'Home', 'New Home'],
  ['business', 'Business', 'Business Float'],
  ['pots', 'Just save', 'Savings'],
  ['edit', 'Custom', 'My Pot'],
];

const NAME_ICONS: readonly (readonly [RegExp, IconName])[] = [
  [/emergenc|rainy|safety/i, 'emergency'],
  [/rent/i, 'rent'],
  [/school|fees|tuition|college|uni/i, 'school'],
  [/holiday|travel|trip|safari|vacation/i, 'travel'],
  [/laptop|phone|gadget|computer|tv/i, 'gadget'],
  [/car|boda|bike|motor/i, 'car'],
  [/home|house|plot|land/i, 'house'],
  [/business|biashara|shop|float|stock/i, 'business'],
];

/** The API stores no category, so the jar icon is read from the pot's name. */
export const potIcon = (name: string): IconName => NAME_ICONS.find(([re]) => re.test(name))?.[1] ?? 'pots';

const TYPE_COLOR: Record<string, PotColorKey> = {FLEXIBLE: 'g', TARGET: 's', LOCKED: 't', CHAMA: 'b'};
const TYPE_LABEL: Record<string, string> = {FLEXIBLE: 'Flexible', TARGET: 'Target', LOCKED: 'Locked', CHAMA: 'Chama'};

const shortKes = (minor: string): string => {
  const whole = BigInt(minor) / 100n;
  return whole >= 1000n && whole % 100n === 0n ? `${Number(whole) / 1000}k` : kes(minor);
};

export function potVisual(pot: Pot) {
  const key = TYPE_COLOR[pot.type] ?? 'b';
  const c = potColors[key];
  const onSaffron = key === 's';
  const prog = pot.progress === null ? 0 : Math.min(100, Math.round(pot.progress));
  const typeLabel = TYPE_LABEL[pot.type] ?? pot.type;
  const meta =
    pot.type === 'FLEXIBLE'
      ? 'Flexible · always open'
      : pot.type === 'TARGET'
      ? `${prog}% of ${pot.targetAmountMinor ? shortKes(pot.targetAmountMinor) : '—'}`
      : pot.unlockAt
      ? `Locked · ${shortDate(pot.unlockAt, false)}`
      : 'Locked';
  return {
    bg: c.bg,
    fg: c.fg,
    /** Icon colour on a cream tile. */
    ink: onSaffron ? color.ink : c.bg,
    /** Progress-bar colour on paper. */
    bar: onSaffron ? color.ink : c.bg,
    icon: potIcon(pot.name),
    bal: kes(pot.balanceMinor),
    typeLabel,
    typeCaps: typeLabel.toUpperCase(),
    meta,
    prog,
    /** 0–100, how full the jar is drawn. */
    fill: pot.type === 'TARGET' ? prog : 0,
  };
}

type ActivityLook = {icon: IconName; bg: string; fg: string; title: string; sign: string};
const IN: Omit<ActivityLook, 'title'> = {icon: 'deposit', bg: color.mwitu, fg: color.paper, sign: '+'};
const OUT: Omit<ActivityLook, 'title'> = {icon: 'withdraw', bg: color.ink, fg: color.cream, sign: '−'};
const RULE: Omit<ActivityLook, 'title'> = {icon: 'rules', bg: color.bahari, fg: color.paper, sign: ''};
const LOOKS: Record<string, ActivityLook> = {
  DEPOSIT: {...IN, title: 'Money added'},
  PAYDAY_DEPOSIT: {...IN, icon: 'calendar', title: 'Payday deposit'},
  TOP_UP: {...IN, title: 'Added to wallet'},
  WITHDRAWAL: {...OUT, title: 'Withdrawn'},
  CASH_OUT: {...OUT, title: 'Withdrawn from wallet'},
  AUTO_ALLOCATION: {icon: 'auto', bg: color.zafarani, fg: color.ink, title: 'Auto-saved by Autopilot', sign: '+'},
  WITHDRAWAL_BLOCKED: {icon: 'blocked', bg: color.udongo, fg: color.paper, title: 'Early withdrawal stopped', sign: ''},
  RULE_CREATED: {...RULE, title: 'Autopilot rule switched on'},
  RULE_DISABLED: {...RULE, title: 'Autopilot rule paused'},
  POT_CREATED: {icon: 'pots', bg: color.bahari, fg: color.paper, title: 'Pot created', sign: ''},
  POT_UNLOCKED: {icon: 'unlock', bg: color.mwitu, fg: color.paper, title: 'Pot unlocked', sign: ''},
};

export type ActivityFilter = 'all' | 'in' | 'out' | 'auto';
const FILTERS: Record<Exclude<ActivityFilter, 'all'>, string[]> = {
  in: ['DEPOSIT', 'TOP_UP', 'PAYDAY_DEPOSIT'],
  out: ['WITHDRAWAL', 'CASH_OUT', 'WITHDRAWAL_BLOCKED'],
  auto: ['AUTO_ALLOCATION', 'RULE_CREATED', 'RULE_DISABLED', 'PAYDAY_DEPOSIT'],
};
export const matchesFilter = (a: Activity, f: ActivityFilter): boolean => f === 'all' || FILTERS[f].includes(a.type);

function nairobiDay(d: Date): string {
  return d.toLocaleDateString('en-CA', {timeZone: 'Africa/Nairobi'});
}

/** "Today" | "Yesterday" | "Earlier" plus the row time label the prototype uses. */
export function activityWhen(iso: string, now: Date = new Date()) {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Nairobi'});
  const day = nairobiDay(d);
  if (day === nairobiDay(now)) {
    return {group: 'Today' as const, time, full: `Today · ${time}`};
  }
  if (day === nairobiDay(new Date(now.getTime() - 86_400_000))) {
    return {group: 'Yesterday' as const, time, full: `Yesterday · ${time}`};
  }
  const label = `${shortDate(iso, false)} · ${time}`;
  return {group: 'Earlier' as const, time: label, full: label};
}

export function activityVisual(a: Activity) {
  const look = LOOKS[a.type] ?? {icon: 'activity' as IconName, bg: color.line, fg: color.ink, title: a.type, sign: ''};
  const blocked = a.type === 'WITHDRAWAL_BLOCKED';
  const hasAmount = a.amountMinor !== null && a.amountMinor !== '0';
  const when = activityWhen(a.occurredAt);
  const place = a.potName ?? 'Wallet';
  return {
    ...look,
    blocked,
    potName: place,
    when,
    sub: `${place} · ${when.time}`,
    amt: blocked ? 'Blocked' : hasAmount && look.sign ? `${look.sign}${kes(a.amountMinor)}` : '',
    amtColor: blocked ? color.udongo : color.ink,
  };
}

export function ruleVisual(r: SavingsRule) {
  const payday = r.kind === 'PAYDAY';
  const pct = r.percentageBps === null ? 0 : r.percentageBps / 100;
  return {
    payday,
    pct,
    icon: (payday ? 'calendar' : 'auto') as IconName,
    title: payday
      ? `KES ${kes(r.amountMinor ?? null)} on the ${ordinal(r.dayOfMonth ?? 1)}`
      : `Save ${pct}% of every deposit`,
    kindCaps: payday ? 'PAYDAY' : 'PERCENTAGE',
    state: r.active ? (payday ? 'On · every month' : 'On · every deposit') : 'Paused',
    tile: payday ? color.bahari : color.zafarani,
    tileFg: payday ? color.paper : color.ink,
  };
}

/** Contract-matching Autopilot split, in whole KES. alloc = floor(amount × bps / 10000). */
export function splitDeposit(amountKes: bigint, destPotId: string | null, rule: SavingsRule | undefined) {
  if (!rule || rule.percentageBps === null || destPotId === null || destPotId === rule.destinationPotId) {
    return {main: amountKes, alloc: 0n};
  }
  const alloc = (amountKes * BigInt(rule.percentageBps)) / 10000n;
  return {main: amountKes - alloc, alloc};
}

export const groupDigits = (n: bigint | string): string => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
