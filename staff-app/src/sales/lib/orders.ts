import * as Crypto from 'expo-crypto';

import { request } from '@/lib/api';
import type { Location, OrderRemark, ParcelStatus, VoucherOffer } from '@/sales/lib/types';

// Built from random bytes because crypto.randomUUID is missing in a browser on plain http.
export const newIdempotencyKey = () => {
  const bytes = Crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

// Mirror VENDOR_EDITABLE_STATUSES on the server and CANCELLABLE_STATUSES in the
// dashboard's orders page, so the app never offers what the API would refuse.
export const EDITABLE_STATUSES: ParcelStatus[] = ['pickup_ordered', 'rider_assigned', 'failed_pickup'];
export const CANCELLABLE_STATUSES: ParcelStatus[] = ['pickup_ordered', 'rider_assigned'];

export const cancelOrder = (orderId: string) =>
  request('/orders/bulk-status', {
    method: 'PATCH',
    headers: { 'Idempotency-Key': newIdempotencyKey() },
    body: { ids: [orderId], status: 'cancelled', remarks: 'Cancelled by vendor' },
  });

export const addOrderRemark = (orderId: string, remark: string, parentRemarkId?: string) =>
  request<{ data: OrderRemark }>(`/orders/${orderId}/remarks`, {
    method: 'POST',
    body: { remark, parentRemarkId },
  });

export const fetchLocations = () =>
  request<{ data: Location[] }>('/auth/locations').then((response) => response.data);

/** Top-level locations are the destinations; children only describe what each one covers. */
export const destinationOptions = (locations: Location[]) =>
  locations
    .filter((location) => !location.parent_id)
    .map((location) => {
      const areas = locations.filter((area) => area.parent_id === location.id).map((area) => area.name);
      return {
        id: location.id,
        label: location.name,
        description: areas.length > 0 ? `Covers: ${areas.join(', ')}` : undefined,
      };
    });

export const voucherBenefit = (v: Pick<VoucherOffer, 'discountType' | 'discountAmount' | 'discountPercent' | 'maxDiscount'>) => {
  if (v.discountType === 'percent') {
    return `${v.discountPercent}% off${v.maxDiscount ? ` (up to Rs. ${v.maxDiscount})` : ''}`;
  }
  return `Rs. ${v.discountAmount} off`;
};

/** Preview only; the server works out the real discount. */
export const voucherDiscount = (
  v: Pick<VoucherOffer, 'discountType' | 'discountAmount' | 'discountPercent' | 'maxDiscount'>,
  fee: number,
) => {
  const raw = v.discountType === 'percent' ? Math.min((fee * (v.discountPercent ?? 0)) / 100, v.maxDiscount ?? fee) : v.discountAmount;
  return Math.min(Math.max(0, Math.round(raw * 100) / 100), Math.max(0, fee));
};
