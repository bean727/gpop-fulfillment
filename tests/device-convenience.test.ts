import { it, expect } from "vitest";
import {
  defaultComfort,
  validComfort,
  validRecents,
  rememberRecent,
  productMatches,
  productAvailable,
} from "../src/deviceConvenience";
import { activeOrderFilters, defaultOrderFilter } from "../src/orderFilters";
import { navigationPresets } from "../src/navigationPresets";
it("keeps optional modes off for missing, malformed or string-valued preferences", () => {
  expect(validComfort(null)).toEqual(defaultComfort);
  expect(
    validComfort({
      oneHand: "true",
      lowData: 1,
      simpleVisuals: true,
      highContrast: true,
      thumb: "left",
    }),
  ).toEqual({
    ...defaultComfort,
    simpleVisuals: true,
    highContrast: true,
    thumb: "left",
  });
});
it("bounds, expires and deduplicates device histories without saving full records", () => {
  const now = Date.now();
  let list = [] as ReturnType<typeof validRecents>;
  for (let i = 0; i < 30; i++)
    list = rememberRecent(list, "product-" + i, now + i);
  expect(list).toHaveLength(12);
  expect(list[0].id).toBe("product-29");
  expect(Object.keys(list[0])).toEqual(["id", "at"]);
  expect(rememberRecent(list, "product-20", now + 100)[0].id).toBe(
    "product-20",
  );
  expect(
    validRecents(
      [
        { id: "expired", at: now - 31 * 86400000 },
        { id: "future", at: now + 3600000 },
        { id: "okay", at: now },
      ],
      now,
    ).map((x) => x.id),
  ).toEqual(["okay"]);
});
it("keeps codes exact even with typo matching and supports word transpositions only when requested", () => {
  expect(productMatches("B1", "Bracelet", ["B13"], true)).toBe(false);
  expect(productMatches("N3 chain", "Chain", ["N30"], true)).toBe(false);
  expect(productMatches("N3 chain", "Chain", ["N3"], true)).toBe(true);
  expect(productMatches("BL", "Belt", ["BL1"])).toBe(true);
  expect(productMatches("B 1", "Bracelet", ["B1"], false)).toBe(true);
  expect(productMatches("jhon", "John Pork Chain", ["N3"], false)).toBe(false);
  expect(productMatches("jhon", "John Pork Chain", ["N3"], true)).toBe(true);
  expect(productMatches("silvr", "Silver watch", ["W2"], true)).toBe(true);
  expect(productMatches("cafe", "Café bracelet", ["B1"])).toBe(true);
  expect(productMatches("pork chain", "John Pork Chain", ["N3"])).toBe(true);
});
it("treats untracked and variantless items as available and respects commitments for tracked stock", () => {
  expect(productAvailable([])).toBe(true);
  expect(
    productAvailable([{ track_stock: false, stock: 0, committed: 99 }]),
  ).toBe(true);
  expect(productAvailable([{ stock: 2, committed: 2 }])).toBe(false);
  expect(productAvailable([{ stock: 3, committed: 2 }])).toBe(true);
});
it("counts only changed filters and never offers admin-only navigation to sellers", () => {
  expect(activeOrderFilters(defaultOrderFilter)).toEqual([]);
  expect(
    activeOrderFilters({
      ...defaultOrderFilter,
      status: "accepted",
      sort: "oldest",
    }).map((x) => x.key),
  ).toEqual(["status", "sort"]);
  const pages = [
    "Dashboard",
    "Browse Products",
    "My Orders",
    "Submit Shipping Label",
    "Depop Tools",
    "Settings",
  ];
  for (const preset of navigationPresets(pages)) {
    expect(preset.routes.length).toBeLessThanOrEqual(5);
    expect(preset.routes.every((route) => pages.includes(route))).toBe(true);
    expect(preset.routes).not.toContain("Fulfillment");
  }
});
