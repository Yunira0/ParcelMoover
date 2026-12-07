import * as Crypto from 'expo-crypto';

import { request } from '@/lib/api';
import type { Parcel, ParcelPage, ParcelStatus } from '@/rider/lib/types';

export type Lane = 'delivery' | 'pickup' | 'return';
export type QueueTab = 'pending' | 'completed';

type Section = { title: string; statuses: ParcelStatus[]; failed?: boolean };

// Each lane's pending sections and completed statuses. Mirrors the PWA's lanes,
// with failed attempts kept under Pending until dispatch reassigns them.
export const LANES: Record<Lane, { label: string; pending: Section[]; completed: ParcelStatus[] }> = {
  delivery: {
    label: 'Delivery',
    pending: [
      { title: 'Out for delivery', statuses: ['sent_for_delivery'] },
      { title: 'Failed', statuses: ['failed_delivery'], failed: true },
    ],
    completed: ['delivered', 'partially_delivered'],
  },
  pickup: {
    label: 'Pickup',
    pending: [
      { title: 'To pick up', statuses: ['rider_assigned'] },
      { title: 'Failed', statuses: ['failed_pickup'], failed: true },
    ],
    completed: ['picked_up'],
  },
  return: {
    label: 'Return',
    pending: [{ title: 'To return to vendor', statuses: ['sent_to_vendor'] }],
    completed: ['returned_to_vendor'],
  },
};

export const pendingStatuses = (lane: Lane) => LANES[lane].pending.flatMap((s) => s.statuses);

export const STATUS_LABELS: Partial<Record<ParcelStatus, string>> = {
  rider_assigned: 'To pick up',
  picked_up: 'Picked up',
  ready_to_deliver: 'Ready to deliver',
  sent_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  partially_delivered: 'Part delivered',
  failed_pickup: 'Failed pickup',
  failed_delivery: 'Failed delivery',
  sent_to_vendor: 'Returning to vendor',
  returned_to_vendor: 'Returned',
};

export const newIdempotencyKey = () => {
  const bytes = Crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

export const fetchParcels = (
  statuses: ParcelStatus[],
  options: { cursor?: string | null; dateFrom?: string; dateTo?: string; signal?: AbortSignal } = {},
) =>
  request<ParcelPage>('/orders', {
    signal: options.signal,
    params: {
      status: statuses.join(','),
      pageSize: 20,
      ...(options.cursor ? { cursor: options.cursor, dir: 'next' } : {}),
      ...(options.dateFrom || options.dateTo
        ? { dateField: 'lastUpdatedAt', dateFrom: options.dateFrom, dateTo: options.dateTo }
        : {}),
    },
  });

export const fetchStatusCounts = (groups: Record<string, ParcelStatus[]>, signal?: AbortSignal) =>
  request<{ data: Record<string, number> }>('/orders/status-counts', {
    signal,
    params: { groups: JSON.stringify(groups) },
  }).then((r) => r.data ?? {});

export const fetchParcel = (trackingId: string, signal?: AbortSignal) =>
  request<{ data: Parcel }>(`/orders/track/${encodeURIComponent(trackingId)}`, { signal }).then((r) => r.data);

export const updateStatus = (
  parcel: Parcel,
  status: ParcelStatus,
  key: string,
  extra: { remarks?: string; codCollected?: number; exchangeReturnReceived?: boolean } = {},
) =>
  request(`/orders/${parcel.id}/status`, {
    method: 'PATCH',
    headers: { 'Idempotency-Key': key },
    body: { status, ...extra },
  });

/** Logs the call on the parcel so the office sees who phoned whom. */
export const logCall = (parcel: Parcel, riderName: string) =>
  request(`/orders/${parcel.id}/remarks`, {
    method: 'POST',
    body: { remark: `${riderName} called ${parcel.receiverName} on ${parcel.receiverPhone}` },
  }).catch(() => {});

export const FAILED_DELIVERY_REASONS = [
  "Customer didn't answer",
  'Wrong address',
  'Customer refused',
  'Asked to come later',
  'Other',
];

export const FAILED_PICKUP_REASONS = ['Shop closed', 'Vendor not ready', 'Vendor not answering', 'Other'];
