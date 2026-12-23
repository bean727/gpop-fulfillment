import { expect, it } from "vitest";
import { enteredBalance } from "../src/BalanceAdjustment";
import { auditMatches } from "../src/auditSearch";
it("previews valid whole-cent balances and rejects partial, negative, overflowing or malformed values", () => {
  expect(enteredBalance("12.34")).toBe(1234);
  expect(enteredBalance(".99")).toBe(99);
  expect(enteredBalance("0")).toBe(0);
  for (const value of ["", "-1", "NaN", "12.345", "10000000.01"])
    expect(enteredBalance(value)).toBeNull();
});
it("searches change actions, people, notes and references using all requested words", () => {
  const row = {
      action: "set_seller_outstanding",
      actor_id: "admin",
      reference_id: "order-123",
      details: { reason: "Corrected balance" },
    },
    people = [
      { id: "admin", name: "Example Admin", email: "admin@example.test" },
    ];
  expect(auditMatches(row, "admin corrected", people)).toBe(true);
  expect(auditMatches(row, "order-123", people)).toBe(true);
  expect(auditMatches(row, "unrelated", people)).toBe(false);
});
import { auditCursor } from "../src/auditSearch";
it("pages audit history without losing database microseconds and rejects malformed cursor values", () => {
  const row = {
    id: "10000000-0000-0000-0000-000000000088",
    created_at: "2026-12-23T12:00:00.123456+00:00",
  };
  expect(auditCursor(row)).toContain("12:00:00.123456+00:00");
  expect(() => auditCursor({ ...row, created_at: "bad,timestamp" })).toThrow(
    "Refresh",
  );
});
