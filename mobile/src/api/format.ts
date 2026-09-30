/**
 * String-based KES formatting for the mobile client.
 *
 * Balances travel as decimal strings of KES minor units (never floats).
 * This formatter groups digits with plain string ops so no precision is lost.
 */
export function formatMinorUnits(minor: string | null): string {
  if (minor === null) {
    return '—';
  }
  const negative = minor.startsWith('-');
  const digits = (negative ? minor.slice(1) : minor).replace(/^0+(?=\d)/, '');
  const padded = digits.length <= 2 ? digits.padStart(3, '0') : digits;
  const intPart = padded.slice(0, -2);
  const cents = padded.slice(-2);
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const suffix = cents === '00' ? '' : `.${cents}`;
  return `${negative ? '-' : ''}KES ${grouped}${suffix}`;
}

export function greetingFor(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) {
    return 'Good morning';
  }
  if (hour < 17) {
    return 'Good afternoon';
  }
  return 'Good evening';
}

export function formatUnlockDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString('en-KE', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Nairobi',
  });
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString('en-KE', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Africa/Nairobi',
  });
}

export function activityTitle(
  type: string,
  amountMinor: string | null,
  potName: string | null,
): string {
  const amount = formatMinorUnits(amountMinor);
  switch (type) {
    case 'DEPOSIT':
      return `${amount} added${potName ? ` · ${potName}` : ''}`;
    case 'WITHDRAWAL':
      return `${amount} withdrawn${potName ? ` · ${potName}` : ''}`;
    case 'AUTO_ALLOCATION':
      return `${amount} automatically saved${potName ? ` · ${potName}` : ''}`;
    case 'POT_CREATED':
      return `${potName ?? 'Pot'} created`;
    case 'WITHDRAWAL_BLOCKED':
      return `Withdrawal blocked${potName ? ` · ${potName}` : ''}`;
    case 'RULE_CREATED':
      return 'Savings rule activated';
    case 'RULE_DISABLED':
      return 'Savings rule turned off';
    case 'POT_UNLOCKED':
      return `${potName ?? 'Pot'} unlocked`;
    case 'TOP_UP':
      return `${amount} added to balance`;
    case 'CASH_OUT':
      return `${amount} withdrawn from balance`;
    default:
      return potName ?? type;
  }
}
