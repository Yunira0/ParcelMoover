import type { Tone } from '@/sales/constants/theme';
import type { ParcelStatus } from '@/sales/lib/types';

// Same wording as client/src/utils/orderStatus.ts, so a status reads the same on the phone and the dashboard.
export const STATUS_LABELS: Record<ParcelStatus, string> = {
  pickup_ordered: 'Pickup Ordered',
  rider_assigned: 'Rider Assigned',
  picked_up: 'Picked Up',
  arrived: 'Arrived at Origin',
  ready_to_deliver: 'Ready to Deliver',
  sent_for_delivery: 'Sent for Delivery',
  oov: 'Transit',
  dispatched: 'In Transit',
  arrived_at_branch: 'Arrived at Destination',
  hold: 'On Hold',
  loss_and_damage: 'Loss & Damage',
  delivered: 'Delivered',
  partially_delivered: 'Partially Delivered',
  failed_pickup: 'Failed Pickup',
  failed_delivery: 'Failed Delivery',
  cancelled: 'Cancelled',
  follow_up: 'Follow Up',
  ready_to_return: 'Ready to Return',
  sent_to_vendor: 'Sent to Vendor',
  returned_to_vendor: 'Returned to Vendor',
};

export const statusTone = (status: ParcelStatus): Tone => {
  if (status === 'delivered' || status === 'returned_to_vendor') return 'success';
  if (status === 'partially_delivered') return 'warning';
  if (['arrived', 'arrived_at_branch', 'rider_assigned'].includes(status)) return 'info';
  if (['failed_pickup', 'failed_delivery', 'loss_and_damage'].includes(status)) return 'danger';
  if (status === 'cancelled') return 'neutral';
  return 'warning';
};

// These match the server's vendor overview buckets (status-shared.ts), so
// tapping a Home tile lists exactly the parcels that tile counted.
export const ORDER_GROUPS = [
  { key: 'all', label: 'All', statuses: [] },
  { key: 'pickup', label: 'Pending Pickup', statuses: ['pickup_ordered', 'rider_assigned'] },
  {
    key: 'moving',
    label: 'In Delivery',
    statuses: ['picked_up', 'arrived', 'oov', 'dispatched', 'arrived_at_branch', 'ready_to_deliver', 'sent_for_delivery'],
  },
  { key: 'delivered', label: 'Delivered', statuses: ['delivered', 'partially_delivered'] },
  { key: 'returning', label: 'Return Process', statuses: ['follow_up', 'ready_to_return', 'sent_to_vendor'] },
  { key: 'returned', label: 'RTV Delivered', statuses: ['returned_to_vendor'] },
  { key: 'issues', label: 'Issues', statuses: ['hold', 'loss_and_damage', 'failed_pickup', 'failed_delivery', 'cancelled'] },
] as const satisfies readonly { key: string; label: string; statuses: readonly ParcelStatus[] }[];

export type OrderGroupKey = (typeof ORDER_GROUPS)[number]['key'];
