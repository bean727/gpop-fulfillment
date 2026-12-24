import { expect, it } from "vitest";
import {
  categoryCodePrefix,
  nextProductCode,
  categoryPrefixes,
} from "../src/productCodes";
it("uses the original category letters including compound category names", () => {
  expect(categoryCodePrefix("Bracelets and bangles")).toBe("B");
  expect(categoryCodePrefix("Necklaces and chains")).toBe("N");
  for (const [category, prefix] of Object.entries(categoryPrefixes))
    expect(categoryCodePrefix(" " + category.toUpperCase() + " ")).toBe(prefix);
  expect(categoryCodePrefix("Custom category")).toBe("U");
});
it("uses the highest number in the exact prefix including old aliases, not the first gap", () => {
  const codes = [
    { code: "B1" },
    { code: "B24" },
    { code: "BL80" },
    { code: "W40" },
    { code: "P2" },
    { code: "B13" },
  ];
  expect(nextProductCode("Bracelets and bangles", codes)).toBe("B25");
  expect(nextProductCode("Watches", codes)).toBe("W41");
  expect(nextProductCode("Belts", codes)).toBe("BL81");
  expect(nextProductCode("Rings", codes)).toBe("R1");
  expect(nextProductCode("Watches", [{ code: "W9999" }])).toBe("");
});
