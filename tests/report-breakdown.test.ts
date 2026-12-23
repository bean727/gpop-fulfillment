import { expect, it } from "vitest";
import { reportBreakdown } from "../src/reportBreakdown";
it("adds platform, credit-type and fulfillment context without treating external exports as verified orders", () => {
  const sales = [
      { label_key: "order:one", items: [{ product_id: "watch", quantity: 3 }] },
      { label_key: "external", items: [{ code: "B1", quantity: 2 }] },
    ],
    orders = [
      {
        id: "one",
        seller_id: "seller",
        marketplace: "Vinted",
        status: "completed",
        created_at: "2026-12-20T12:00:00Z",
        shipped_at: "2026-12-20T18:00:00Z",
      },
    ],
    items = [
      { request_id: "one", quantity: 1, uncredited: false },
      { request_id: "one", quantity: 2, uncredited: true },
    ];
  const result = reportBreakdown(sales, orders, items, [
    { id: "seller", name: "Example Seller" },
  ]);
  expect(result.platforms).toEqual([
    { name: "Vinted", records: 1, units: 3 },
    { name: "Unknown / external", records: 1, units: 2 },
  ]);
  expect([result.credited, result.uncredited, result.unknown]).toEqual([
    1, 2, 2,
  ]);
  expect(result.mixedOrders).toBe(1);
  expect(result.markedFulfilled).toBe(1);
  expect(result.averageHours).toBe(6);
  expect(result.sellers[0].products).toEqual([["watch", 3]]);
});
it("leaves quantities and timing unclassified when the original record cannot be verified", () => {
  const result = reportBreakdown(
    [{ label_key: "order:one", items: [{ code: "B1", quantity: 7 }] }],
    [
      {
        id: "one",
        seller_id: "seller",
        status: "pending_review",
        created_at: "bad",
      },
    ],
    [{ request_id: "one", quantity: 3, uncredited: true }],
    [],
  );
  expect(result.unknown).toBe(7);
  expect(result.uncredited).toBe(0);
  expect(result.averageHours).toBeNull();
  expect(result.awaitingFulfillment).toBe(1);
});
