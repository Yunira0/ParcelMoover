import { Platform } from 'react-native';
import NepaliDate from 'nepali-date-converter';

const amount = (value: number, decimals: number) =>
  Number(value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

export const formatMoney = (value: number) => `Rs. ${amount(value, 2)}`;

// Whole rupees, for totals only. Anything a vendor may reconcile uses formatMoney.
export const formatMoneyCompact = (value: number) => `Rs. ${amount(value, 0)}`;

export const formatCount = (value: number) => amount(value, 0);

const NEPAL_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;
const pad = (n: number) => String(n).padStart(2, '0');

const nepalClock = (value: string) => {
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : new Date(at.getTime() + NEPAL_OFFSET_MS);
};

// BS dates in Nepal time, the same way the dashboard shows them. Falls back to
// the raw text for values outside the converter's range.
export function formatDate(value?: string | null): string {
  if (!value) return '';
  const dayOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  const clock = dayOnly ? null : nepalClock(value);
  if (!dayOnly && !clock) return value;
  const year = dayOnly ? Number(dayOnly[1]) : clock!.getUTCFullYear();
  const month = dayOnly ? Number(dayOnly[2]) : clock!.getUTCMonth() + 1;
  const day = dayOnly ? Number(dayOnly[3]) : clock!.getUTCDate();
  try {
    const bs = new NepaliDate(new Date(year, month - 1, day)).getBS();
    return `${bs.year}-${pad(bs.month + 1)}-${pad(bs.date)}`;
  } catch {
    return value;
  }
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '';
  const date = formatDate(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return date;
  const clock = nepalClock(value);
  return clock ? `${date} ${pad(clock.getUTCHours())}:${pad(clock.getUTCMinutes())}` : date;
}

/** Nepal's calendar day, `daysAgo` days back, as the server's AD "YYYY-MM-DD". */
export function nepalDay(daysAgo = 0): string {
  const at = new Date(Date.now() + NEPAL_OFFSET_MS - daysAgo * 24 * 60 * 60 * 1000);
  return `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`;
}

// iOS has no font named "monospace".
export const mono = Platform.select({ ios: 'Menlo', default: 'monospace' });
