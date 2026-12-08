import { describe, expect, it } from "vitest";
import { creditOverview, needsPaymentVerification } from "../src/CreditRequestActions";

describe("Overview credit totals", () => {
  it("excludes deleted and closed requests from pending and payment queues", () => {
    const requests = [
      { id: "pending", status: "pending_payment" },
      { id: "reported", status: "payment_reported" },
      { id: "review", status: "under_review", payment_status: "verified" },
      { id: "deleted", status: "payment_reported", deleted_at: "2026-12-07" },
      { id: "rejected", status: "rejected", payment_status: "reported" },
      { id: "canceled", status: "canceled", payment_status: "reported" },
    ];
    expect(creditOverview(requests, [], [])).toEqual({
      paymentsToVerify: 1,
      pendingRequests: 3,
      creditsIssued: 0,
    });
  });

  it("counts unpaid pay-later approvals and excludes settled balances", () => {
    const request = {
      id: "later", status: "approved", payment_terms: "pay_later",
      payment_status: "reported", outstanding_cents: 499,
    };
    expect(needsPaymentVerification(request, [])).toBe(true);
    expect(needsPaymentVerification({ ...request, outstanding_cents: 0 }, [])).toBe(false);
    expect(needsPaymentVerification({ ...request, payment_status: "verified" }, [])).toBe(false);
    expect(needsPaymentVerification(request, [{ request_id: "later" }])).toBe(false);
  });

  it("uses legacy payment verification records while approval remains pending", () => {
    const request = { id: "old", status: "under_review" };
    expect(creditOverview([request], [], [{ request_id: "old" }])).toEqual({
      paymentsToVerify: 0, pendingRequests: 1, creditsIssued: 0,
    });
  });

  it("uses net issued balances including numeric strings without counting requests twice", () => {
    expect(creditOverview(
      [{ id: "approved", status: "approved", quantity: 99 }],
      [{ issued: "12", available: 2 }, { issued: 3 }, { issued: 0 }],
      [],
    ).creditsIssued).toBe(15);
  });
});
