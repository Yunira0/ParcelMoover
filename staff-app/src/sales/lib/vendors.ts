import { request } from '@/lib/api';
import type { VendorOption } from '@/sales/lib/types';

// The server already limits this to the signed-in sales rep's vendors.
export const fetchVendorOptions = (search = '', limit = 200) =>
  request<{ data: VendorOption[] }>('/auth/users/vendors/dropdown', { params: { search, limit, offset: 0 } }).then(
    (response) => response.data,
  );

/** Whole days since an AD "YYYY-MM-DD" date, or null when there is none. */
export function daysSince(day?: string | null): number | null {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const then = Date.parse(`${day}T00:00:00Z`);
  return Math.max(0, Math.floor((Date.now() - then) / 86_400_000));
}

export function lastOrderText(day?: string | null) {
  const days = daysSince(day);
  if (days === null) return { text: 'No orders yet', days: null };
  if (days === 0) return { text: 'Ordered today', days };
  if (days === 1) return { text: 'Ordered yesterday', days };
  return { text: `No orders in ${days} days`, days };
}
