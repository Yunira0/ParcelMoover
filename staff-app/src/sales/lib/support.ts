import type { Tone } from '@/sales/constants/theme';
import type { SupportStatus, TicketCategory, TicketPriority } from '@/sales/lib/types';

export const SUPPORT_STATUS: Record<SupportStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Pending', tone: 'info' },
  open: { label: 'Open', tone: 'warning' },
  closed: { label: 'Closed', tone: 'neutral' },
};

export const PRIORITY_LABELS: Record<TicketPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

export const CATEGORY_LABELS: Record<TicketCategory, string> = {
  delivery: 'Delivery',
  cod_settlement: 'COD Settlement',
  pickup: 'Pickup',
  general: 'General',
  loss_and_damage: 'Loss & Damage',
  return_request: 'Return Request',
};
