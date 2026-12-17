import { expect, it } from "vitest";
import {
  catalogNames,
  catalogNameChanges,
  catalogAliases,
} from "../src/catalog";
it("uses the same stored name for all catalog codes linked to a product", () => {
  expect(
    catalogNames(
      [{ id: "one", name: "Current name" }],
      [
        { code: "W2", product_id: "one" },
        { code: "N3", product_id: "one" },
        { code: "W9", product_id: "missing" },
      ],
    ),
  ).toEqual({ W2: "Current name", N3: "Current name" });
});
it("keeps the editor's original name for conflict checking", () => {
  expect(
    catalogNameChanges(
      { W2: " New   name " },
      { W2: "Original name" },
      { W2: "Latest name" },
    ),
  ).toEqual([{ code: "W2", name: "New name", expected_name: "Original name" }]);
});
it("rejects unknown codes, empty names, missing expected names, and overly long names", () => {
  for (const names of [{ W2: "" }, { W2: "x".repeat(161) }, { OTHER: "name" }])
    expect(() =>
      catalogNameChanges(names, { W2: "Original" }, { W2: "Original" }),
    ).toThrow();
  expect(() =>
    catalogNameChanges({ W2: "New" }, {}, { W2: "Original" }),
  ).toThrow();
});

it("resolves merged codes naturally so B1 wins over B13", () => {
  expect(
    catalogAliases(
      [{ id: "one" }],
      [
        { code: "B13", product_id: "one" },
        { code: "B1", product_id: "one" },
      ],
    ),
  ).toEqual({ B13: "B1", B1: "B1" });
});
