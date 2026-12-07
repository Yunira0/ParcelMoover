// Trimmed copies of the shapes in client/src/services. Copied rather than
// imported so this app can be deleted without touching the dashboard.
export type ParcelStatus =
  | 'pickup_ordered'
  | 'rider_assigned'
  | 'picked_up'
  | 'arrived'
  | 'ready_to_deliver'
  | 'sent_for_delivery'
  | 'oov'
  | 'dispatched'
  | 'arrived_at_branch'
  | 'hold'
  | 'loss_and_damage'
  | 'delivered'
  | 'partially_delivered'
  | 'failed_pickup'
  | 'failed_delivery'
  | 'cancelled'
  | 'follow_up'
  | 'ready_to_return'
  | 'sent_to_vendor'
  | 'returned_to_vendor';

export type OrderType = 'delivery' | 'exchange' | 'return';
export type ServiceType = 'home_delivery' | 'branch_delivery';

export type PageMeta = { page?: number; pageSize?: number; total: number; totalPages: number };

export interface SalesUser {
  id: string;
  email: string;
  fullName: string;
  roles: string[];
  permissions?: string[];
  mustChangePassword?: boolean;
}

export interface Order {
  id: string;
  trackingId: string;
  status: ParcelStatus;
  orderType: OrderType;
  serviceType: ServiceType;
  receiverName: string;
  receiverPhone: string;
  receiverAlternatePhone?: string;
  receiverAddress: string;
  origin: string;
  destination: string;
  originLocationId?: string | null;
  destinationLocationId?: string | null;
  pieces: number;
  weightKg?: number;
  attemptCount: number;
  codAmount: number;
  itemValue: number;
  collectedAmount: number;
  deliveryCharge: number;
  packageType?: string;
  deliveryInstruction?: string;
  createdAt: string;
  createdAtRaw: string;
}

export interface OrdersResponse {
  data: Order[];
  meta?: { total: number; hasNextPage?: boolean; nextCursor?: string | null };
}

export interface OrderRemark {
  id: string;
  remark: string;
  addedBy: string;
  createdAt: string;
}

export interface OrderDetail extends Order {
  remarks: OrderRemark[];
  riderName?: string;
  priceLog?: {
    id: string;
    field: 'cod' | 'delivery_charge';
    oldValue: number;
    newValue: number;
    changedBy: string;
    createdAt: string;
  }[];
  redirectLog?: {
    id: string;
    kind: 'redirect' | 'forward';
    fromBranch: string | null;
    toBranch: string;
    redirectCharge: number;
    redirectedBy: string;
    createdAt: string;
  }[];
  statusHistory: {
    id: string;
    newStatus: ParcelStatus;
    remarks: string;
    riderName: string | null;
    changedBy: string;
    createdAt: string;
  }[];
}

export interface DashboardSummary {
  overview: {
    totalOrders: number;
    totalOrderAmount: number;
    pendingPickups: number;
    pendingPickupsAmount: number;
    inTransit: number;
    inTransitAmount: number;
    pendingDeliveries: number;
    pendingDeliveriesAmount: number;
    awaitingPickup: number;
    awaitingPickupAmount: number;
    inDelivery: number;
    inDeliveryAmount: number;
    totalDelivered: number;
    totalDeliveredAmount: number;
    pendingReturns: number;
    pendingReturnsAmount: number;
    totalReturnedToVendor: number;
    totalReturnedToVendorAmount: number;
  };
  today: {
    totalOrders: number;
    delivered: number;
    deliveredAmount: number;
    returnedToVendor: number;
    remarks: number;
    unclosedComments: number;
  };
  codSettlement: {
    totalCod: number;
    settledCod: number;
    pendingCod: number;
    progressPercent: number;
    lastAmount: number;
    lastSettledAt: string | null;
  };
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface ActiveBanner {
  id: string;
  imagePath: string;
  linkUrl: string | null;
}

export interface SenderProfile {
  id: string;
  name: string;
  phone: string;
  address: string;
  locationId: string | null;
}

export interface Location {
  id: string;
  name: string;
  code?: string | null;
  is_hub?: boolean;
  parent_id?: string | null;
}

export interface VendorQuote {
  baseCharge: number;
  weightSurcharge: number;
  totalPayable: number;
}

export interface VoucherOffer {
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: 'fixed' | 'percent';
  discountAmount: number;
  discountPercent: number | null;
  maxDiscount: number | null;
  minimumCharge: number;
  expiresAt: string;
}

export interface AvailableVoucher extends VoucherOffer {
  spotsLeft: number;
  myClaim: { id: string; state: string } | null;
}

export interface MyVoucher {
  claimId: string;
  state: string;
  usable: boolean;
  unusableReason: string | null;
  voucher: VoucherOffer;
}

export interface VoucherLookup {
  voucher: VoucherOffer;
  usable: boolean;
  unusableReason: string | null;
}

export type SettlementStatus = 'pending' | 'settled' | 'partially_paid' | 'cancelled';

export interface SettlementListItem {
  id: string;
  statementId: string;
  settledDate: string | null;
  createdAt: string;
  orderCount: number;
  amount: number;
  status: SettlementStatus;
  paidAmount: number;
}

export interface SettlementDetail {
  id: string;
  statementId: string;
  bankName: string | null;
  bankAccountNo: string | null;
  bankAccountHolder: string | null;
  transferDate: string | null;
  createdAt: string;
  amount: number;
  payableAmount: number;
  vendorCreditApplied?: number;
  paidAmount: number;
  remainingAmount: number;
  status: SettlementStatus;
  payments: { method: string; amount: number }[];
  remark: string | null;
  invoiceNo: string | null;
  items: {
    codCollectionId: string;
    trackingId: string;
    receiverName: string;
    destination: string;
    codAmount: number;
    collectedAmount: number;
    deliveryCharge: number;
    settledAmount: number;
    deliveredAt: string | null;
  }[];
}

export interface PendingCodBill {
  items: {
    trackingId: string;
    receiverName: string;
    destination: string;
    codAmount: number;
    deliveryCharge: number;
  }[];
  totals: { totalCod: number; deliveryCharges: number; payableAmount: number };
  onStatements?: { count: number; outstanding: number };
}

export interface OrderCodItem {
  id: string;
  trackingId: string;
  receiverName: string;
  createdAt: string;
  deliveredAt: string | null;
  status: 'settled' | 'not_settled';
  netPayable: number;
  statement?: { statementId: string; status: SettlementStatus } | null;
}

export type CodRequestStatus = 'open' | 'in_progress' | 'settled' | 'rejected';

export interface CodRequest {
  id: string;
  requestNo: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  note: string;
  amountSnapshot: number | null;
  status: CodRequestStatus;
  decisionNote: string;
  vendorId?: string;
  vendorName?: string;
  createdAt: string;
  settlementId: string | null;
  settlementStatementId: string | null;
  settlementStatus: SettlementStatus | null;
}

export interface BankDetails {
  bankName: string;
  accountNumber: string;
  accountName: string;
}

export interface BillingStatus {
  codCollected: number;
  deliveryCharges: number;
  payouts: number;
  paymentsReceived: number;
  balance: number;
  blockThreshold: number;
  creditLimit: number;
  state: 'ok' | 'warned' | 'blocked';
  amountToClearBlock: number;
  pendingPaymentAmount: number;
  paymentQrPath: string | null;
  paymentNote: string | null;
}

export interface VendorPayment {
  id: string;
  amount: number;
  reference: string | null;
  status: 'pending' | 'verified' | 'rejected';
  reviewRemark: string | null;
  createdAt: string;
}

export type SupportStatus = 'open' | 'pending' | 'closed';
export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TicketCategory = 'delivery' | 'cod_settlement' | 'pickup' | 'general' | 'loss_and_damage' | 'return_request';

export interface Ticket {
  id: string;
  ticketId: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: SupportStatus;
  createdAt: string;
  trackingId?: string | null;
}

export interface TicketDetail extends Ticket {
  description: string;
  thread: { id: string; message: string; author: string; createdAt: string }[];
}

export interface Remark {
  id: string;
  remarkId: string;
  trackingId: string;
  customerName: string;
  subject: string;
  status: SupportStatus;
  createdAt: string;
  lastRemark: string;
  lastRemarkBy: string;
  lastRemarkAt: string;
}

export interface RemarkDetail {
  id: string;
  remarkId: string;
  parcelId: string;
  trackingId: string;
  status: SupportStatus;
  receiverName: string;
  receiverPhone: string;
  thread: {
    id: string;
    remark: string;
    addedBy: string;
    createdAt: string;
    parentAuthor: string | null;
    parentSnippet: string | null;
  }[];
}

export interface AppNotification {
  id: string;
  title: string;
  body: string | null;
  trackingId: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface VendorRates {
  rateType: 'flat' | 'zone' | 'per_destination';
  freeWeightKg: number;
  extraWeightPercent: number;
  flatRates: Record<'insideValley' | 'outsideRingRoad' | 'outsideValley', { homeRate: number | null; branchRate: number | null }> | null;
  rates: {
    destinationId: string;
    destinationName: string;
    coveredAreas: string[];
    homeRate: number | null;
    branchRate: number | null;
    note: string | null;
  }[];
}

export type StaffPermission =
  | 'DASHBOARD_ACCESS'
  | 'ORDER_ACCESS'
  | 'FINANCE_ACCESS'
  | 'USER_ACCESS'
  | 'TICKETS_ACCESS'
  | 'REMARKS_ACCESS'
  | 'DELIVERY_CHARGES_ACCESS';

export interface Staff {
  id: string;
  name: string;
  email: string;
  phone: string;
  permissions: StaffPermission[];
  enabled: boolean;
}

// Sales-only shapes (client/src/services/users.service.ts and friends).
export interface SalesVendor {
  id: string;
  client: string;
  company: string;
  email: string;
  phone: string;
  location: string;
  locationId: string | null;
  address: string;
  salesEditUsed: boolean;
  orders: { total: number; delivered: number; returned: number };
  codDue: number;
  status: 'active' | 'inactive';
  joined: string;
  lastOrderedDate: string;
}

export interface VendorOption {
  id: string;
  label: string;
  phone: string;
  address: string;
  locationId: string | null;
}

export type RateType = 'per_destination' | 'flat' | 'zone';

export interface VendorDetail {
  id: string;
  clientName: string;
  businessName: string | null;
  phone: string;
  email: string | null;
  locationId: string | null;
  address: string | null;
  pickupLandmark: string | null;
  salesEditUsed: boolean;
  rateType: RateType | null;
  flatInsideValley: number | null;
  flatOutsideValley: number | null;
  flatOutsideRingRoad: number | null;
  zoneMajorCities: number | null;
  zoneUrbanAreas: number | null;
  zoneRemoteAreas: number | null;
  zoneInsideValley: number | null;
  extraWeightPercent: number | null;
  insideValleyFlatRate: number | null;
  returnInsideValleyPercent: number | null;
  returnOutsideValleyPercent: number | null;
  branchFlatInsideValley: number | null;
  branchFlatOutsideValley: number | null;
  branchFlatOutsideRingRoad: number | null;
  branchZoneMajorCities: number | null;
  branchZoneUrbanAreas: number | null;
  branchZoneRemoteAreas: number | null;
  branchZoneInsideValley: number | null;
  sales: string | null;
  salesUserId: string | null;
  billingBusinessName: string | null;
  registrationNo: string | null;
  panVatNo: string | null;
  bankName: string | null;
  bankAccountNo: string | null;
  bankAccountHolder: string | null;
  joinedAt: string;
}