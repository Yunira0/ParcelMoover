import * as Crypto from 'expo-crypto';

import type { Tone } from '@/hub/constants/theme';
import { request } from '@/lib/api';
import type { DashboardSummary, Parcel, ParcelPage, ParcelStatus, Rider } from '@/hub/lib/types';

// The dashboard's status names (client/src/utils/orderStatus.ts).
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

export const STATUS_TONES: Partial<Record<ParcelStatus, Tone>> = {
  delivered: 'success',
  ready_to_deliver: 'info',
  sent_for_delivery: 'info',
  hold: 'warning',
  follow_up: 'warning',
  failed_pickup: 'danger',
  failed_delivery: 'danger',
  loss_and_damage: 'danger',
  cancelled: 'danger',
};

// The server's STATUS_TRANSITIONS without the steps that belong elsewhere:
// manifest statuses (Transit, In Transit, Arrived at Destination, Sent to
// Vendor, Returned to Vendor) stay on the web, and Delivered/Partially
// Delivered are the rider's, since they record the cash collected.
export const NEXT_STATUSES: Partial<Record<ParcelStatus, ParcelStatus[]>> = {
  pickup_ordered: ['rider_assigned', 'cancelled'],
  rider_assigned: ['picked_up', 'failed_pickup', 'cancelled'],
  picked_up: ['arrived', 'failed_pickup'],
  arrived: ['ready_to_deliver'],
  arrived_at_branch: ['ready_to_deliver', 'follow_up'],
  ready_to_deliver: ['sent_for_delivery', 'hold', 'cancelled'],
  sent_for_delivery: ['failed_delivery', 'follow_up'],
  hold: ['ready_to_deliver', 'loss_and_damage'],
  partially_delivered: ['ready_to_deliver', 'follow_up', 'ready_to_return'],
  failed_pickup: ['pickup_ordered', 'cancelled'],
  failed_delivery: ['ready_to_return', 'ready_to_deliver', 'follow_up'],
  loss_and_damage: ['ready_to_deliver'],
  follow_up: ['ready_to_deliver', 'ready_to_return'],
};

export const nextStatuses = (status: ParcelStatus) => NEXT_STATUSES[status] ?? [];

/** Statuses that name a rider: pickup rider for Rider Assigned, delivery rider for Sent for Delivery. */
export const needsRider = (status: ParcelStatus) => status === 'rider_assigned' || status === 'sent_for_delivery';

export const needsRemark = (status: ParcelStatus) =>
  ['follow_up', 'hold', 'loss_and_damage', 'cancelled', 'failed_pickup', 'failed_delivery'].includes(status);

export const newIdempotencyKey = () => {
  const bytes = Crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

export const fetchParcels = (
  params: { status?: ParcelStatus[]; search?: string; cursor?: string | null },
  signal?: AbortSignal,
) =>
  request<ParcelPage>('/orders', {
    signal,
    params: {
      status: params.status?.join(','),
      search: params.search,
      pageSize: 30,
      ...(params.cursor ? { cursor: params.cursor, dir: 'next' } : {}),
    },
  });

export const fetchParcel = (trackingId: string, signal?: AbortSignal) =>
  request<{ data: Parcel }>(`/orders/track/${encodeURIComponent(trackingId)}`, { signal }).then((r) => r.data);

export const fetchSummary = (signal?: AbortSignal) =>
  request<{ data: DashboardSummary }>('/orders/dashboard-summary', { signal }).then((r) => r.data);

export const fetchStatusCounts = (groups: Record<string, ParcelStatus[]>, signal?: AbortSignal) =>
  request<{ data: Record<string, number> }>('/orders/status-counts', {
    signal,
    params: { groups: JSON.stringify(groups) },
  }).then((r) => r.data ?? {});

export const fetchRiders = (search: string, signal?: AbortSignal) =>
  request<{ data: Rider[] }>('/auth/users/riders', { signal, params: { status: 'active', search, pageSize: 100 } }).then(
    (r) => (r.data ?? []).filter((rider) => rider.status === 'active'),
  );

export const changeStatus = (ids: string[], status: ParcelStatus, extra: { riderId?: string; remarks?: string } = {}) =>
  request<{ data: { updatedCount: number } }>('/orders/bulk-status', {
    method: 'PATCH',
    headers: { 'Idempotency-Key': newIdempotencyKey() },
    body: { ids, status, ...(extra.riderId ? { riderId: extra.riderId } : {}), ...(extra.remarks?.trim() ? { remarks: extra.remarks.trim() } : {}) },
  });
