import { expect, it } from "vitest";
import { submittedOrderItems } from "../src/submittedOrderItems";
const products = [
  { id: "watch", name: "Renamed watch" },
  { id: "chain", name: "John Pork Chain" },
];
const variants = [
  { id: "variant", product_id: "watch", name: "Large", sku: "WATCH" },
];
const codes = [
  { product_id: "watch", code: "W2" },
  { product_id: "chain", code: "N3" },
];
it("uses product relationships and current names, never guesses by label filename", () => {
  expect(
    submittedOrderItems(
      "order",
      [{ id: "line", request_id: "order", variant_id: "variant", quantity: 3 }],
      products,
      variants,
      codes,
    ),
  ).toEqual([
    {
      id: "line",
      productId: "watch",
      name: "Renamed watch",
      variant: "Large",
      code: "W2",
      sku: "WATCH",
      quantity: 3,
      uncredited: false,
    },
  ]);
});
it("supports uncredited products without variants and products without a code", () => {
  expect(
    submittedOrderItems(
      "order",
      [
        {
          id: "line",
          request_id: "order",
          product_id: "chain",
          quantity: 2,
          uncredited: true,
        },
      ],
      products,
      [],
      [],
    )[0],
  ).toMatchObject({
    name: "John Pork Chain",
    variant: "",
    sku: "",
    code: "",
    quantity: 2,
    uncredited: true,
  });
});
it("refuses missing, mismatched or invalid order items", () => {
  expect(() =>
    submittedOrderItems("missing", [], products, variants, codes),
  ).toThrow("could not be loaded");
  for (const item of [
    { product_id: "missing", quantity: 1 },
    { product_id: "chain", variant_id: "variant", quantity: 1 },
    { product_id: "watch", quantity: 0 },
  ])
    expect(() =>
      submittedOrderItems(
        "order",
        [{ id: "line", request_id: "order", ...item }],
        products,
        variants,
        codes,
      ),
    ).toThrow("could not be read");
});
