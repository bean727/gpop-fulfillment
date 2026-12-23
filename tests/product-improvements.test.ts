import { expect, it } from "vitest";
import {
  moveEntry,
  similarProducts,
  suggestCategory,
  missingProductDetails,
} from "../src/productImprovements";
import { fittedPhotoSize, photoSharpness } from "../src/productPhotoProcessing";
import { draftIsCurrent, DRAFT_LIFETIME } from "../src/deviceDrafts";
it("changes photo order without mutating the original and ignores unavailable positions", () => {
  const original = ["a", "b", "c"];
  expect(moveEntry(original, 2, 0)).toEqual(["c", "a", "b"]);
  expect(original).toEqual(["a", "b", "c"]);
  expect(moveEntry(original, -1, 0)).toBe(original);
  expect(moveEntry(original, 0, 3)).toBe(original);
});
it("finds close catalog duplicates while excluding the current and merged products", () => {
  const products = [
    { id: "current", name: "Gold watch" },
    { id: "exact", name: " Gold   Watch " },
    { id: "near", name: "Gold bracelet watch" },
    { id: "other", name: "Silver belt" },
    { id: "old", name: "Gold watch", merged_into: "exact" },
  ];
  expect(
    similarProducts("gold watch", products, "current").map(
      (result) => result.product.id,
    ),
  ).toEqual(["exact", "near"]);
  expect(similarProducts("", products)).toEqual([]);
  expect(suggestCategory("Silver digital watch", ["watches", "Belts"])).toBe(
    "watches",
  );
  expect(suggestCategory("Something unknown", ["Watches"])).toBe("");
  expect(
    missingProductDetails(
      { description: "", category: "Watches", condition: "New" },
      0,
    ),
  ).toEqual(["photos", "description"]);
});
it("sizes large photos proportionally, preserves small originals, and distinguishes blurred and detailed pixel data", () => {
  expect(fittedPhotoSize(4000, 2000)).toEqual({ width: 2048, height: 1024 });
  expect(fittedPhotoSize(200, 300)).toEqual({ width: 200, height: 300 });
  const flat = new Uint8ClampedArray(8 * 8 * 4).fill(128),
    detail = new Uint8ClampedArray(8 * 8 * 4);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const value = (x + y) % 2 ? 255 : 0;
      detail.set([value, value, value, 255], (y * 8 + x) * 4);
    }
  expect(photoSharpness(flat, 8, 8)).toBe(0);
  expect(photoSharpness(detail, 8, 8)).toBeGreaterThan(100);
});
it("expires device drafts after 14 days and rejects malformed or future timestamps", () => {
  const now = 10000000000;
  expect(draftIsCurrent(now - 1000, now)).toBe(true);
  expect(draftIsCurrent(now - DRAFT_LIFETIME, now)).toBe(false);
  expect(draftIsCurrent(NaN, now)).toBe(false);
  expect(draftIsCurrent(now + 3600000, now)).toBe(false);
});
