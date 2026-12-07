import type { ParcelStatus } from '@/hub/lib/types';

export type LaneKey = 'pickup' | 'dispatch' | 'hold';

/** The web's Operations pages the app covers, and the one action each lane takes. */
export const LANES: { key: LaneKey; label: string; statuses: ParcelStatus[]; to: ParcelStatus; action: string }[] = [
  { key: 'pickup', label: 'Pickup', statuses: ['pickup_ordered'], to: 'rider_assigned', action: 'Assign Rider' },
  { key: 'dispatch', label: 'Local Dispatch', statuses: ['ready_to_deliver'], to: 'sent_for_delivery', action: 'Assign Rider' },
  { key: 'hold', label: 'Hold', statuses: ['hold'], to: 'ready_to_deliver', action: 'Ready to Deliver' },
];
