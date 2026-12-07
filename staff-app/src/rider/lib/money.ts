import type { Tone } from '@/rider/constants/theme';
import type { SettlementStatus } from '@/rider/lib/types';

export const SETTLEMENT_STATUS: Record<SettlementStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Pending', tone: 'warning' },
  settled: { label: 'Settled', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};
