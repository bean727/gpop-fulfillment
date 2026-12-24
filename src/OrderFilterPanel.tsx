import { useEffect, useState } from "react";
import {
  defaultOrderFilter,
  validOrderFilter,
  activeOrderFilters,
} from "./orderFilters";
import type { OrderFilter } from "./orderFilters";
import type { Row } from "./domain";
type View = { id: string; name: string; filter: OrderFilter };
export default function OrderFilters({
  account,
  orders,
  value,
  onChange,
}: {
  account: string;
  orders: Row[];
  value: OrderFilter;
  onChange: (value: OrderFilter) => void;
}) {
  const key = `gpop:order-views:${account}`;
  const [saved, setSaved] = useState<{ key: string; views: View[] }>({
      key: "",
      views: [],
    }),
    [name, setName] = useState("");
  useEffect(() => {
    let views: View[] = [];
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(raw))
        views = raw
          .filter(
            (item) =>
              item &&
              typeof item.id === "string" &&
              typeof item.name === "string" &&
              item.name.length <= 60,
          )
          .slice(0, 15)
          .map((item) => ({
            id: item.id,
            name: item.name,
            filter: validOrderFilter(item.filter),
          }));
    } catch {}
    setSaved({ key, views });
  }, [key]);
  const views = saved.key === key ? saved.views : [];
  const active = activeOrderFilters(value);
  const store = (views: View[]) => {
    setSaved({ key, views });
    try {
      localStorage.setItem(key, JSON.stringify(views));
    } catch {}
  };
  return (
    <>
      {active.length > 0 && (
        <div
          className="active-filter-bar"
          role="group"
          aria-label="Active order filters"
        >
          <strong>{active.length} active</strong>
          {active.map((filter) => (
            <button
              type="button"
              className="secondary small"
              key={filter.key}
              aria-label={`Clear ${filter.key} filter`}
              onClick={() =>
                onChange({
                  ...value,
                  [filter.key]: defaultOrderFilter[filter.key],
                })
              }
            >
              {filter.label} ×
            </button>
          ))}
        </div>
      )}
      <details className="order-filter-panel">
        <summary>
          Filter orders & saved views{" "}
          {active.length > 0 && (
            <span className="badge">{active.length} active</span>
          )}
        </summary>
        <div className="order-filter-grid">
          <label className="field">
            <span>Status</span>
            <select
              value={value.status}
              onChange={(event) =>
                onChange({ ...value, status: event.target.value })
              }
            >
              {[
                "all",
                "pending_review",
                "accepted",
                "packaging",
                "shipped",
                "completed",
                "rejected",
                "canceled",
              ].map((status) => (
                <option value={status} key={status}>
                  {status === "all"
                    ? "All statuses"
                    : status.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Platform</span>
            <select
              value={value.marketplace}
              onChange={(event) =>
                onChange({ ...value, marketplace: event.target.value })
              }
            >
              <option value="all">All platforms</option>
              {[...new Set(orders.map((order) => order.marketplace))]
                .sort()
                .map((platform) => (
                  <option key={platform}>{platform}</option>
                ))}
            </select>
          </label>
          <label className="field">
            <span>Carrier</span>
            <select
              value={value.carrier}
              onChange={(event) =>
                onChange({ ...value, carrier: event.target.value })
              }
            >
              {["all", "USPS", "UPS", "FedEx", "Unknown"].map((carrier) => (
                <option key={carrier} value={carrier}>
                  {carrier === "all" ? "All carriers" : carrier}
                </option>
              ))}
            </select>
            <small>
              Uses the recorded carrier or a recognizable tracking number.
            </small>
          </label>
          <label className="field">
            <span>Item type</span>
            <select
              value={value.payment}
              onChange={(event) =>
                onChange({
                  ...value,
                  payment: event.target.value as OrderFilter["payment"],
                })
              }
            >
              <option value="all">All orders</option>
              <option value="credited">Contains credited items</option>
              <option value="uncredited">Contains uncredited items</option>
              <option value="mixed">Mixed item types</option>
            </select>
          </label>
          <label className="field">
            <span>Order</span>
            <select
              value={value.sort}
              onChange={(event) =>
                onChange({
                  ...value,
                  sort: event.target.value as OrderFilter["sort"],
                })
              }
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </label>
        </div>
        <div className="button-row">
          <button
            type="button"
            className="secondary small"
            onClick={() => onChange({ ...defaultOrderFilter })}
          >
            Reset filters
          </button>
          <input
            aria-label="Saved order view name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={60}
            placeholder="Name this view"
          />
          <button
            type="button"
            className="secondary small"
            disabled={!name.trim()}
            onClick={() => {
              store(
                [
                  ...views,
                  {
                    id: crypto.randomUUID(),
                    name: name.trim(),
                    filter: { ...value },
                  },
                ].slice(-15),
              );
              setName("");
            }}
          >
            Save view
          </button>
        </div>
        {!!views.length && (
          <div className="order-saved-views">
            {views.map((view) => (
              <div className="button-row" key={view.id}>
                <button
                  type="button"
                  className="secondary small"
                  onClick={() => onChange({ ...view.filter })}
                >
                  {view.name}
                </button>
                <button
                  type="button"
                  className="secondary small"
                  aria-label={`Remove saved view ${view.name}`}
                  onClick={() =>
                    store(views.filter((item) => item.id !== view.id))
                  }
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </details>
    </>
  );
}
