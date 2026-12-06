import { beforeEach, describe, expect, it, vi } from "vitest";

// A sales rep books orders only for vendors they own (vendors.sales_user_id),
// and the order is saved against that vendor so it shows on the vendor's own
// order list and on the head-office (super admin) list.

const db = vi.hoisted(() => {
  const db: any = {
    vendors: { findFirst: vi.fn() },
    vendor_staff: { findFirst: vi.fn() },
    admins: { findFirst: vi.fn() },
    locations: { findUnique: vi.fn() },
    parcels: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), findUniqueOrThrow: vi.fn() },
    parties: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    parcel_status_history: { create: vi.fn() },
    pickup_tasks: { create: vi.fn() },
    cod_collections: { create: vi.fn() },
    audit_logs: { create: vi.fn() },
    parcel_remarks: { create: vi.fn() },
  };
  db.$transaction = vi.fn(async (fn: (tx: unknown) => unknown) => fn(db));
  return db;
});

vi.mock("../../../lib/prisma", () => ({ default: db }));
vi.mock("../scope", () => ({ getAdminBranchScope: vi.fn(async () => undefined) }));
vi.mock("../pricing", () => ({
  vendorRateOverrides: vi.fn(() => ({})),
  branchVendorFlatCharge: vi.fn(async () => null),
  getMasterHubId: vi.fn(async () => "hub-imadol"),
}));
vi.mock("../../pricing.service", () => ({
  getVendorQuote: vi.fn(async () => ({ totalPayable: 150 })),
  getReturnDeliveryQuote: vi.fn(async () => ({ totalPayable: 75 })),
}));
vi.mock("../../delivery-rate.service", () => ({
  getDeliveryQuote: vi.fn(async () => ({ totalPayable: 150 })),
  getReturnRouteQuote: vi.fn(async () => ({ totalPayable: 75 })),
}));
vi.mock("../../finance.service", () => ({ invalidateVendorFinanceCache: vi.fn(async () => undefined) }));
vi.mock("../../voucher.service", () => ({ resolveVendorClaimTx: vi.fn() }));
vi.mock("../../billing.service", () => ({ assertVendorCanCreateOrder: vi.fn(async () => undefined) }));
vi.mock("../cache", () => ({ invalidateOrderCaches: vi.fn(async () => undefined) }));
vi.mock("../orderHelpers", () => ({
  buildSearchText: vi.fn(() => "search"),
  generateUniqueTrackingId: vi.fn(async () => "PM-TEST-1"),
}));

import { createOrder } from "../create";

const REP = "11111111-1111-4111-8111-111111111111";
const OWN_VENDOR = "22222222-2222-4222-8222-222222222222";
const OTHER_VENDOR = "33333333-3333-4333-8333-333333333333";
const DESTINATION = "44444444-4444-4444-8444-444444444444";

const sales = { id: REP, roles: ["sales"] };
const superAdmin = { id: "super-1", roles: ["super_admin"] };

const order = (vendorId?: string) => ({
  ...(vendorId ? { vendorId } : {}),
  destinationLocationId: DESTINATION,
  sender: { name: "Shop", phone: "9800000001", address: "Imadol" },
  receiver: { name: "Customer", phone: "9800000002", address: "Baneshwor" },
  codAmount: 1000,
});

const vendorRow = (id: string) => ({
  id,
  location_id: "hub-imadol",
  rate_type: "flat",
  status: "active",
  deleted_at: null,
});

describe("createOrder - sales rep vendor scope", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.parcels.findFirst.mockResolvedValue(null);
    db.locations.findUnique.mockResolvedValue({ id: DESTINATION, is_active: true });
    db.parties.findFirst.mockResolvedValue(null);
    db.parties.create.mockImplementation(async ({ data }: any) => ({ id: `party-${data.phone}`, ...data }));
    db.parcels.create.mockImplementation(async ({ data }: any) => ({ id: "parcel-1", ...data }));
  });

  it("refuses a sales order with no vendor instead of saving an orphan order", async () => {
    await expect(createOrder(sales, order() as any)).rejects.toMatchObject({
      statusCode: 400,
      message: "Select one of your vendors to create this order",
    });
    expect(db.parcels.create).not.toHaveBeenCalled();
  });

  it("only looks the vendor up among the rep's own vendors", async () => {
    db.vendors.findFirst.mockResolvedValue(vendorRow(OWN_VENDOR));

    await createOrder(sales, order(OWN_VENDOR) as any);

    expect(db.vendors.findFirst).toHaveBeenCalledWith({
      where: expect.objectContaining({ id: OWN_VENDOR, sales_user_id: REP }),
    });
  });

  it("rejects another rep's vendor as not found, without creating anything", async () => {
    // The sales_user_id filter makes someone else's vendor resolve to null.
    db.vendors.findFirst.mockResolvedValue(null);

    await expect(createOrder(sales, order(OTHER_VENDOR) as any)).rejects.toMatchObject({ statusCode: 404 });
    expect(db.parcels.create).not.toHaveBeenCalled();
  });

  it("saves the order under the vendor, so the vendor and super admin lists include it", async () => {
    db.vendors.findFirst.mockResolvedValue(vendorRow(OWN_VENDOR));

    const parcel = await createOrder(sales, order(OWN_VENDOR) as any);

    expect(parcel.vendor_id).toBe(OWN_VENDOR);
    expect(db.parcels.create.mock.calls[0]![0].data).toMatchObject({
      vendor_id: OWN_VENDOR,
      created_by: REP,
      status: "pickup_ordered",
    });
    expect(db.cod_collections.create.mock.calls[0]![0].data).toMatchObject({ vendor_id: OWN_VENDOR });
  });

  it("does not apply the sales filter to a super admin", async () => {
    db.vendors.findFirst.mockResolvedValue(vendorRow(OTHER_VENDOR));

    await createOrder(superAdmin, order(OTHER_VENDOR) as any);

    const where = db.vendors.findFirst.mock.calls[0]![0].where;
    expect(where).not.toHaveProperty("sales_user_id");
  });
});
