import type { Row } from "./domain";
import { amountOwed } from "./CreditRequestActions";
export function accountStatement(
  accountId: string,
  requests: Row[],
  balances: Row[],
  manualCents: number,
  now = Date.now(),
) {
  const purchases = requests
    .filter((request) => request.seller_id === accountId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const aging = { week: 0, month: 0, twoMonths: 0, older: 0, unknown: 0 };
  for (const request of purchases) {
    const amount = amountOwed(request);
    if (amount <= 0) continue;
    const start = Date.parse(request.approved_at || request.created_at),
      days = Math.max(0, Math.floor((now - start) / 86400000));
    const bucket = !Number.isFinite(days)
      ? "unknown"
      : days <= 7
        ? "week"
        : days <= 30
          ? "month"
          : days <= 60
            ? "twoMonths"
            : "older";
    aging[bucket] += amount;
  }
  return {
    purchases,
    balances: balances.filter((balance) => balance.seller_id === accountId),
    manualCents,
    outstanding: purchases.reduce(
      (total, request) => total + amountOwed(request),
      manualCents,
    ),
    aging,
  };
}
