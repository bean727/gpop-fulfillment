import { expect, it } from "vitest";
import {
  defaultOrderFilter,
  matchesOrderFilter,
  trackingCarrier,
  validOrderFilter,
  waitingDays,
} from "../src/orderFilters";
it("filters actual item types, platforms and statuses without hiding records by default", () => {
  const order = { id: "one", status: "packaging", marketplace: "Vinted" },
    items = [
      { request_id: "one", uncredited: true },
      { request_id: "one", uncredited: false },
      { request_id: "other", uncredited: false },
    ];
  expect(matchesOrderFilter(order, items, defaultOrderFilter)).toBe(true);
  expect(
    matchesOrderFilter(order, items, {
      ...defaultOrderFilter,
      payment: "mixed",
    }),
  ).toBe(true);
  expect(
    matchesOrderFilter(order, items, {
      ...defaultOrderFilter,
      marketplace: "Depop",
    }),
  ).toBe(false);
  expect(
    matchesOrderFilter(order, items, {
      ...defaultOrderFilter,
      status: "completed",
    }),
  ).toBe(false);
  expect(
    matchesOrderFilter(order, [items[0]], {
      ...defaultOrderFilter,
      payment: "credited",
    }),
  ).toBe(false);
});
it("recognizes tracking patterns conservatively and highlights only waiting orders", () => {
  expect(trackingCarrier("1Z999AA10123456784")).toBe("UPS");
  expect(trackingCarrier("9400111899223856920000")).toBe("USPS");
  expect(trackingCarrier("387104775808")).toBe("FedEx");
  expect(trackingCarrier("unknown")).toBe("Unknown");
  const now = Date.parse("2026-12-23T12:00:00Z");
  expect(
    waitingDays(
      { status: "packaging", created_at: "2026-12-20T12:00:00Z" },
      now,
    ),
  ).toBe(3);
  expect(
    waitingDays(
      { status: "completed", created_at: "2026-12-20T12:00:00Z" },
      now,
    ),
  ).toBeNull();
  expect(validOrderFilter({ payment: "injected", sort: "bad" })).toEqual(
    defaultOrderFilter,
  );
});
import { trackingURL } from "../src/orderFilters";
it("builds carrier tracking links using fixed official hosts and never accepts a supplied URL as tracking", () => {
  expect(new URL(trackingURL("1Z999AA10123456784")).hostname).toBe(
    "www.ups.com",
  );
  expect(
    new URL(trackingURL("9400111899223856920000")).searchParams.get("tLabels"),
  ).toBe("9400111899223856920000");
  expect(new URL(trackingURL("387104775808")).hostname).toBe("www.fedex.com");
  for (const value of [
    "javascript:alert(1)",
    "https://evil.test",
    "unknown",
    "123",
  ])
    expect(trackingURL(value)).toBe("");
});
