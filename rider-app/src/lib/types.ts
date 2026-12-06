export type ParcelStatus =
  | 'pickup_ordered' | 'rider_assigned' | 'picked_up' | 'arrived'
  | 'ready_to_deliver' | 'sent_for_delivery' | 'oov' | 'dispatched'
  | 'arrived_at_branch' | 'hold' | 'loss_and_damage'
  | 'delivered' | 'partially_delivered' | 'failed_pickup' | 'failed_delivery' | 'cancelled'
  | 'follow_up' | 'ready_to_return' | 'sent_to_vendor' | 'returned_to_vendor';

export type RiderUser = {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  roles: string[];
  mustChangePassword?: boolean;
  locationName?: string | null;
};

export type Parcel = {
  id: string;
  trackingId: string;
  status: ParcelStatus;
  orderType: string;
  senderName: string;
  senderPhone: string;
  senderAddress?: string;
  receiverName: string;
  receiverPhone: string;
  receiverAlternatePhone?: string;
  receiverAddress?: string;
  origin: string;
  destination: string;
  vendorName?: string;
  codAmount?: number;
  deliveryInstruction?: string;
  createdAt: string;
  /** When the parcel entered its current status. */
  lastUpdatedAt: string;
};

export type ParcelPage = {
  data: Parcel[];
  meta?: { hasNextPage?: boolean; nextCursor?: string | null };
};

export type DashboardSummary = {
  overview: { totalDelivered: number; totalPickedUp: number; totalReturns: number; pendingPickups: number; pendingDeliveries: number };
  today: { delivered: number; returns: number };
  codSettlement: { pendingCod: number; pendingCodCount: number };
};

export type SettlementStatus = 'pending' | 'settled' | 'cancelled';

export type SettlementStatement = {
  id: string;
  statementId: string;
  transferDate: string | null;
  orderCount: number;
  amount: number;
  status: SettlementStatus;
};

export type SettlementDetail = SettlementStatement & {
  createdAt?: string;
  items: {
    trackingId: string;
    receiverName: string;
    /** Not sent by the server yet; the row falls back to the destination. */
    receiverAddress?: string;
    destination: string;
    settledAmount: number;
    deliveredAt: string | null;
  }[];
};
