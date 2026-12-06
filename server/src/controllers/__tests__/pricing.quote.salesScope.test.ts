import { beforeEach, describe, expect, it, vi } from "vitest";

// The order form's price preview (GET /pricing/quote) for a sales rep: they can
// price an order for a vendor they own, and nobody else's rates are readable.

const db = vi.hoisted(() => ({
  vendors: { findFirst: vi.fn() },
  vendor_staff: { findFirst: vi.fn() },
}));

vi.mock("../../lib/prisma", () => ({ default: db }));
vi.mock("../../services/order.service", () => ({
  getMasterHubId: vi.fn(async () => "hub-imadol"),
  resolveOrderOriginHub: vi.fn(async () => null),
}));
vi.mock("../../services/delivery-rate.service", () => ({
  getDeliveryQuote: vi.fn(),
  getReturnRouteQuote: vi.fn(),
}));
vi.mock("../../services/pricing.service", () => ({
  RATE_TYPES: ["flat", "zone", "per_destination"],
  getPricingSettings: vi.fn(),
  updatePricingSettings: vi.fn(),
  getVendorChargeSheet: vi.fn(),
  getBranchVendorFlatQuote: vi.fn(),
  getReturnDeliveryQuote: vi.fn(),
  getVendorQuote: vi.fn(async () => ({ totalPayable: 100, rateType: "flat" })),
}));

import { getVendorQuoteController } from "../pricing.controller";

const REP = "11111111-1111-4111-8111-111111111111";
const VENDOR = "22222222-2222-4222-8222-222222222222";

function response() {
  const res: any = {
    statusCode: 0,
    body: null,
    status(code: number) { res.statusCode = code; return res; },
    json(body: unknown) { res.body = body; return res; },
  };
  return res;
}

const call = async (roles: string[], userId = REP) => {
  const res = response();
  await getVendorQuoteController(
    { user: { id: userId, roles }, query: { vendorId: VENDOR, destinationLocationId: "dest", weightKg: "1" } } as any,
    res,
  );
  return res;
};

const vendorRow = { rate_type: "flat", location_id: "hub-imadol" };

describe("GET /pricing/quote - sales rep", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("prices an order for a vendor the rep owns", async () => {
    db.vendors.findFirst.mockResolvedValue(vendorRow);

    const res = await call(["sales"]);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.totalPayable).toBe(100);
    expect(db.vendors.findFirst.mock.calls[0]![0].where).toEqual({
      id: VENDOR,
      deleted_at: null,
      sales_user_id: REP,
    });
  });

  it("does not reveal another rep's vendor rates", async () => {
    // The sales_user_id filter makes a vendor the rep doesn't own resolve to null.
    db.vendors.findFirst.mockResolvedValue(null);

    const res = await call(["sales"]);

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ success: false, message: "Could not resolve vendor rate type" });
  });

  it("keeps staff unrestricted by sales ownership", async () => {
    db.vendors.findFirst.mockResolvedValue(vendorRow);

    await call(["super_admin"], "super-1");

    expect(db.vendors.findFirst.mock.calls[0]![0].where).not.toHaveProperty("sales_user_id");
  });
});
