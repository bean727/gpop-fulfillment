import { expect, it } from "vitest";
import { accountStatement } from "../src/accountStatements";
import { csvText } from "../src/csvDownload";
it("scopes statements to one account and ages actual outstanding requests without inventing manual adjustment dates", () => {
  const requests = [
    {
      seller_id: "a",
      created_at: "2026-12-20",
      status: "approved",
      payment_status: "unpaid",
      outstanding_cents: 500,
    },
    {
      seller_id: "a",
      created_at: "2026-10-01",
      status: "approved",
      payment_status: "unpaid",
      outstanding_cents: 1000,
    },
    {
      seller_id: "a",
      created_at: "2026-12-20",
      status: "approved",
      payment_status: "verified",
      quantity: 10,
      unit_cents: 100,
    },
    {
      seller_id: "b",
      created_at: "2026-10-01",
      status: "approved",
      payment_status: "unpaid",
      outstanding_cents: 9000,
    },
  ];
  const result = accountStatement(
    "a",
    requests,
    [
      { seller_id: "a", available: 2 },
      { seller_id: "b", available: 99 },
    ],
    -200,
    Date.parse("2026-12-23T12:00:00Z"),
  );
  expect(result.outstanding).toBe(1300);
  expect(result.purchases).toHaveLength(3);
  expect(result.balances).toHaveLength(1);
  expect(result.aging).toEqual({
    week: 500,
    month: 0,
    twoMonths: 0,
    older: 1000,
    unknown: 0,
  });
});
it("escapes CSV quotes and formula-like external text while keeping numeric values numeric", () => {
  const result = csvText([["=SUM(A1)", "  +formula", 'normal "name"', -12.34]]);
  expect(result).toContain('"\'=SUM(A1)"');
  expect(result).toContain('"\'  +formula"');
  expect(result).toContain('"normal ""name"""');
  expect(result).toContain('"-12.34"');
});
