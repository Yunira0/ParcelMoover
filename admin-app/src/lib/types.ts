export type ParcelStatus =
  | 'pickup_ordered' | 'rider_assigned' | 'picked_up' | 'arrived'
  | 'ready_to_deliver' | 'sent_for_delivery' | 'oov' | 'dispatched'
  | 'arrived_at_branch' | 'hold' | 'loss_and_damage'
  | 'delivered' | 'partially_delivered' | 'failed_pickup' | 'failed_delivery' | 'cancelled'
  | 'follow_up' | 'ready_to_return' | 'sent_to_vendor' | 'returned_to_vendor';

export type AdminUser = {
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
  orderNumber?: string;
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
  lastUpdatedAt: string;
};

export type ParcelPage = {
  data: Parcel[];
  meta?: { hasNextPage?: boolean; nextCursor?: string | null; total?: number };
};

export type Rider = { id: string; name: string; phone?: string; location?: string; status: string };

export type DashboardSummary = {
  today: { totalOrders: number; delivered: number; inTransit: number; returnedToVendor: number };
  sla: { overduePickup: number; overdueDelivery: number };
};
