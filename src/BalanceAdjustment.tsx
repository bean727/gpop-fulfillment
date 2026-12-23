import { useState } from "react";
import { money } from "./domain";
export function enteredBalance(value: string) {
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value.trim())) return null;
  const cents = Math.round(Number(value) * 100);
  return Number.isSafeInteger(cents) && cents >= 0 && cents <= 1000000000
    ? cents
    : null;
}
export default function BalanceAdjustment({
  name,
  current,
  onSave,
}: {
  name: string;
  current: number;
  onSave: (amount: number, reason: string) => Promise<unknown>;
}) {
  const [amount, setAmount] = useState((current / 100).toFixed(2)),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false);
  const next = enteredBalance(amount),
    difference = next === null ? null : next - current;
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (next === null || busy) return;
        setBusy(true);
        try {
          await onSave(next, reason);
        } finally {
          setBusy(false);
        }
      }}
    >
      <p>{name}</p>
      <p>
        Enter the total outstanding balance. This records an adjustment;
        payments, stock and product credits stay unchanged.
      </p>
      <label className="field">
        <span>New outstanding balance ($)</span>
        <input
          type="number"
          min="0"
          max="10000000"
          step=".01"
          required
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          disabled={busy}
        />
      </label>
      <div className="balance-adjustment-preview" role="status">
        <span>
          Current <strong>{money(current)}</strong>
        </span>
        <span>
          New <strong>{next === null ? "Enter an amount" : money(next)}</strong>
        </span>
        <span>
          Adjustment{" "}
          <strong>
            {difference === null
              ? "—"
              : difference < 0
                ? "Decrease " + money(-difference)
                : difference > 0
                  ? "Increase " + money(difference)
                  : "No change"}
          </strong>
        </span>
      </div>
      <label className="field">
        <span>Reason (optional)</span>
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={2000}
          disabled={busy}
        />
      </label>
      <button className="primary full" disabled={busy || next === null}>
        {busy ? "Saving..." : "Save outstanding balance"}
      </button>
    </form>
  );
}
