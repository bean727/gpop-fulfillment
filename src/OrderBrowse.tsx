import { useState } from "react";
import type { Row } from "./domain";
import { useDeviceSetting } from "./deviceConvenience";
import { waitingDays } from "./orderFilters";
type Preferences = {
  mode: "table" | "cards";
  seller: boolean;
  marketplace: boolean;
  submitted: boolean;
  status: boolean;
};
const defaults: Preferences = {
  mode: "table",
  seller: true,
  marketplace: true,
  submitted: true,
  status: true,
};
function valid(raw: unknown): Preferences {
  const v = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  return {
    mode: v.mode === "cards" ? "cards" : "table",
    seller: v.seller !== false,
    marketplace: v.marketplace !== false,
    submitted: v.submitted !== false,
    status: v.status !== false,
  };
}
export default function OrderBrowse({
  account,
  orders,
  items,
  admin,
  person,
  productName,
  onOpen,
}: {
  account: string;
  orders: Row[];
  items: Row[];
  admin: boolean;
  person: (id: string) => string;
  productName: (id: string) => string;
  onOpen: (order: Row) => void;
}) {
  const [prefs, setPrefs] = useDeviceSetting(
    `gpop:order-browse:${account}`,
    defaults,
    valid,
  );
  const [expanded, setExpanded] = useState<string[]>([]);
  const columnCount =
    2 +
    Number(admin && prefs.seller) +
    Number(prefs.marketplace) +
    Number(prefs.submitted) +
    Number(prefs.status);
  const orderDate = (value: string) =>
    new Date(value).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  const badge = (o: Row) => (
    <span
      className={
        "badge " +
        (["accepted", "shipped", "completed"].includes(o.status)
          ? "green"
          : ["rejected", "canceled"].includes(o.status)
            ? "red"
            : "")
      }
    >
      {String(o.status).replaceAll("_", " ")}
    </span>
  );
  const content = (o: Row) =>
    items
      .filter((i) => i.request_id === o.id)
      .map((i) => (
        <li key={i.id || `${i.product_id}:${i.variant_id}`}>
          <strong>{productName(i.variant_id || i.product_id)}</strong> ×{" "}
          {i.quantity}
          <small>{i.uncredited ? "Uncredited" : "Product credits"}</small>
        </li>
      ));
  const details = (o: Row) => (
    <>
      <button
        className="secondary small"
        type="button"
        aria-expanded={expanded.includes(o.id)}
        onClick={() =>
          setExpanded((current) =>
            current.includes(o.id)
              ? current.filter((id) => id !== o.id)
              : [...current, o.id],
          )
        }
      >
        {expanded.includes(o.id) ? "Hide items" : "Show items"}
      </button>
      {expanded.includes(o.id) && (
        <ul className="order-inline-items">
          {content(o).length ? (
            content(o)
          ) : (
            <li>Item details are unavailable in the loaded order.</li>
          )}
        </ul>
      )}
    </>
  );
  return (
    <>
      <div className="order-browse-controls">
        <div className="button-row" aria-label="Order display">
          <button
            type="button"
            className="secondary"
            aria-pressed={prefs.mode === "table"}
            onClick={() => setPrefs({ ...prefs, mode: "table" })}
          >
            Table
          </button>
          <button
            type="button"
            className="secondary"
            aria-pressed={prefs.mode === "cards"}
            onClick={() => setPrefs({ ...prefs, mode: "cards" })}
          >
            Cards
          </button>
        </div>
        {prefs.mode === "table" && (
          <details>
            <summary>Visible columns</summary>
            <div className="column-choices">
              {(["seller", "marketplace", "submitted", "status"] as const)
                .filter((key) => key !== "seller" || admin)
                .map((key) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={prefs[key]}
                      onChange={(e) =>
                        setPrefs({ ...prefs, [key]: e.target.checked })
                      }
                    />
                    {key.charAt(0).toUpperCase() + key.slice(1)}
                  </label>
                ))}
            </div>
            <small>Order references and actions stay visible.</small>
          </details>
        )}
      </div>
      {!orders.length ? (
        <p className="padded" role="status">
          No orders match these filters.
        </p>
      ) : prefs.mode === "cards" ? (
        <div className="order-card-grid">
          {orders.map((o) => (
            <article className="order-browse-card" key={o.id}>
              <div className="order-card-heading">
                <strong>{o.reference}</strong>
                {badge(o)}
              </div>
              {admin && <p>{person(o.seller_id)}</p>}
              <p>
                {o.marketplace} · {orderDate(o.created_at)}
              </p>
              {o.marketplace_order_id && (
                <small>{o.marketplace_order_id}</small>
              )}
              {details(o)}
              <button
                type="button"
                className="secondary"
                onClick={() => onOpen(o)}
              >
                View order
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className="orders-table-shell">
          <p className="orders-scroll-hint" id="orders-scroll-help">
            Swipe across to see order details
          </p>
          <div
            className="table-wrap orders-table-scroll"
            role="region"
            aria-label="Orders"
            aria-describedby="orders-scroll-help"
            tabIndex={0}
          >
            <table style={{ minWidth: Math.max(360, columnCount * 100 + 40) }}>
              <thead>
                <tr>
                  <th>Order</th>
                  {admin && prefs.seller && <th>Seller</th>}
                  {prefs.marketplace && <th>Marketplace</th>}
                  {prefs.submitted && <th>Submitted</th>}
                  {prefs.status && <th>Status</th>}
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <strong>{o.reference}</strong>
                      <small>{o.marketplace_order_id}</small>
                      {items.some(
                        (i) => i.request_id === o.id && i.uncredited,
                      ) && <small>Uncredited item</small>}
                      {details(o)}
                    </td>
                    {admin && prefs.seller && <td>{person(o.seller_id)}</td>}
                    {prefs.marketplace && <td>{o.marketplace}</td>}
                    {prefs.submitted && (
                      <td>
                        {orderDate(o.created_at)}
                        {(waitingDays(o) || 0) >= 2 && (
                          <small className="order-waiting">
                            Waiting {waitingDays(o)} days
                          </small>
                        )}
                      </td>
                    )}
                    {prefs.status && <td>{badge(o)}</td>}
                    <td>
                      <button
                        type="button"
                        className="secondary small"
                        onClick={() => onOpen(o)}
                      >
                        View order
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
