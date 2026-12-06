import type { Tone } from '@/constants/theme';
import { formatMoney } from '@/lib/format';
import type { BillingStatus, SettlementStatus } from '@/lib/types';

export function billingNotice(status: BillingStatus): { tone: Tone; text: string } | null {
  if (status.state === 'ok') return null;
  const owed = formatMoney(Math.max(0, -status.balance));
  if (status.state === 'blocked') {
    return { tone: 'danger', text: `New orders are paused. ${owed} is due. Pay at least ${formatMoney(status.amountToClearBlock)} to continue.` };
  }
  return { tone: 'warning', text: `${owed} in delivery charges is due. New orders pause at ${formatMoney(Math.abs(status.blockThreshold))}.` };
}

export const SETTLEMENT_STATUS: Record<SettlementStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Pending', tone: 'warning' },
  partially_paid: { label: 'Partially paid', tone: 'info' },
  settled: { label: 'Settled', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};
