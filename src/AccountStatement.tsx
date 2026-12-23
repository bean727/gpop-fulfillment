import { useState } from "react";
import { money } from "./domain";
import type { Row } from "./domain";
import { accountStatement } from "./accountStatements";
import { amountOwed, paymentStatus } from "./CreditRequestActions";
import { downloadCSV } from "./csvDownload";
export default function AccountStatement({
  account,
  requests,
  balances,
  manualCents,
  productName,
}: {
  account: Row;
  requests: Row[];
  balances: Row[];
  manualCents: number;
  productName: (id: string) => string;
}) {
  const [from, setFrom] = useState(""),
    [through, setThrough] = useState("");
  const statement = accountStatement(
    account.id,
    requests,
    balances,
    manualCents,
  );
  const shown = statement.purchases.filter((request) => {
    const day = request.created_at.slice(0, 10);
    return (!from || day >= from) && (!through || day <= through);
  });
  function download() {
    const rows: unknown[][] = [
      ["GPOP account statement"],
      ["Account", account.name || account.email],
      ["Generated (UTC)", new Date().toISOString()],
      ["Current outstanding (all dates)", statement.outstanding / 100],
      ["Manual balance adjustment", manualCents / 100],
      [],
      ["Credit purchase requests"],
      [
        "Date (UTC)",
        "Product",
        "Quantity",
        "Request total ($)",
        "Status",
        "Payment status",
        "Outstanding ($)",
        "Archived request",
      ],
    ];
    for (const request of shown)
      rows.push([
        request.created_at,
        productName(request.variant_id),
        request.quantity,
        (request.unit_cents * request.quantity) / 100,
        request.status,
        paymentStatus(request),
        amountOwed(request) / 100,
        request.deleted_at ? "Yes" : "No",
      ]);
    rows.push(
      [],
      ["Current product credit balances (all dates)"],
      ["Product", "Issued", "Available", "Reserved", "Consumed"],
    );
    for (const balance of statement.balances)
      rows.push([
        productName(balance.variant_id),
        balance.issued,
        balance.available,
        balance.reserved,
        balance.consumed,
      ]);
    downloadCSV("gpop-account-statement.csv", rows);
  }
  return (
    <section className="account-statement">
      <h3>Account statement</h3>
      <p>{account.name || account.email}</p>
      <div className="weekly-report-summary">
        <strong>Current outstanding: {money(statement.outstanding)}</strong>
        <span>
          All dates · includes {money(manualCents)} in manual adjustments
        </span>
        <button type="button" className="secondary" onClick={download}>
          Download statement CSV
        </button>
      </div>
      <details>
        <summary>Balance age</summary>
        <p className="muted">
          Age since request approval, or creation when approval time is
          unavailable. These request balances are shown before manual
          adjustments.
        </p>
        <div className="statement-aging">
          {[
            ["0–7 days", statement.aging.week],
            ["8–30 days", statement.aging.month],
            ["31–60 days", statement.aging.twoMonths],
            ["61+ days", statement.aging.older],
            ["Age unavailable", statement.aging.unknown],
          ].map(([label, value]) => (
            <span key={String(label)}>
              {String(label)} <strong>{money(Number(value))}</strong>
            </span>
          ))}
        </div>
      </details>
      <div className="button-row statement-dates">
        <label className="field">
          <span>From (UTC)</span>
          <input
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Through (UTC)</span>
          <input
            type="date"
            value={through}
            onChange={(event) => setThrough(event.target.value)}
            min={from}
          />
        </label>
      </div>
      <p className="muted">
        Purchase requests in this period: {shown.length}. Current balances
        include all dates and outstanding archived requests. This statement
        records GPOP requests and adjustments; payment verification is shown
        separately.
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Product</th>
              <th>Quantity</th>
              <th>Total</th>
              <th>Payment</th>
              <th>Outstanding</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((request) => (
              <tr key={request.id}>
                <td>{new Date(request.created_at).toLocaleDateString()}</td>
                <td>
                  {productName(request.variant_id)}
                  {request.deleted_at && <small>Archived request</small>}
                </td>
                <td>{request.quantity}</td>
                <td>{money(request.quantity * request.unit_cents)}</td>
                <td>{paymentStatus(request)}</td>
                <td>{money(amountOwed(request))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details>
        <summary>Current product credit balances</summary>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Issued</th>
                <th>Available</th>
                <th>Reserved</th>
                <th>Consumed</th>
              </tr>
            </thead>
            <tbody>
              {statement.balances.map((balance) => (
                <tr key={balance.variant_id}>
                  <td>{productName(balance.variant_id)}</td>
                  <td>{balance.issued}</td>
                  <td>{balance.available}</td>
                  <td>{balance.reserved}</td>
                  <td>{balance.consumed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
