import { expect, it } from "vitest";
import { shippingChoices } from "../src/shippingChoices";
const products = [
  { id: "p", name: "Silver Digital Watch" },
  { id: "q", name: "John Pork Chain" },
  { id: "r", name: "Hidden", archived: true },
];
const variants = [
  {
    id: "v",
    product_id: "p",
    name: "Default",
    sku: "WATCH-SILVER",
    stock: 20,
    committed: 5,
  },
];
const codes = [
  { code: "W2", product_id: "p" },
  { code: "N3", product_id: "q" },
];
const balances = [{ variant_id: "v", available: 3 }];
it('allows untracked items with zero physical stock without granting extra product credits',()=>{
 const unlimited=[{...variants[0],stock:0,committed:5,track_stock:false}];
 expect(shippingChoices(products,unlimited,balances,codes,true,'W2')[0]).toMatchObject({available:100000,stockTracked:false});
 expect(shippingChoices(products,unlimited,balances,codes,false,'W2')[0].available).toBe(3);
});
it("prefixes codes and filters credited options by available credit", () => {
  expect(
    shippingChoices(products, variants, balances, codes, false, ""),
  ).toEqual([
    {
      id: "v",
      name: "W2 · Silver Digital Watch",
      available: 3,
      stockTracked: true,
    },
  ]);
});
it("searches codes, partial names and SKUs without case sensitivity", () => {
  for (const q of [" w2 ", "silver", "watch-silver"])
    expect(
      shippingChoices(products, variants, balances, codes, true, q).map(
        (c) => c.id,
      ),
    ).toEqual(["v"]);
  expect(
    shippingChoices(products, variants, balances, codes, true, "N3")[0].name,
  ).toBe("N3 · John Pork Chain");
  expect(
    shippingChoices(products, variants, balances, codes, true, "missing"),
  ).toEqual([]);
});
it("supports untracked products, excludes archived items, and keeps depleted tracked items unavailable", () => {
  const options = shippingChoices(
    products,
    [{ ...variants[0], stock: 5 }],
    [],
    codes,
    true,
    "",
  );
  expect(options.find((c) => c.id === "q")?.stockTracked).toBe(false);
  expect(options.find((c) => c.id === "v")?.available).toBe(0);
  expect(options.some((c) => c.id === "r")).toBe(false);
});
it("shows variants and handles products with no code without inventing one", () => {
  const option = shippingChoices(
    products,
    [{ ...variants[0], name: "Large" }],
    balances,
    [],
    false,
    "large",
  )[0];
  expect(option.name).toBe("Silver Digital Watch · Large");
});
