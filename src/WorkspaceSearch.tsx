import { useState } from "react";
import type { Row } from "./domain";
import { normalizedSearch, productMatches } from "./deviceConvenience";
export default function WorkspaceSearch({
  pages,
  products,
  codes,
  orders,
  recentPages,
  onPage,
  onProduct,
  onOrder,
  admin,
}: {
  pages: string[];
  products: Row[];
  codes: Row[];
  orders: Row[];
  recentPages: string[];
  onPage: (page: string) => void;
  onProduct: (product: Row) => void;
  onOrder: (order: Row) => void;
  admin: boolean;
}) {
  const [query, setQuery] = useState("");
  const q = normalizedSearch(query);
  const matches = (text: string) =>
    q.split(" ").every((word) => normalizedSearch(text).includes(word));
  const pageResults = (
    q ? pages.filter(matches) : recentPages.length ? recentPages : pages
  ).slice(0, 8);
  const productResults = q
    ? products
        .filter(
          (p) =>
            !p.archived &&
            productMatches(
              query,
              `${p.name} ${p.category} ${(p.tags || []).join(" ")}`,
              codes.filter((c) => c.product_id === p.id).map((c) => c.code),
            ),
        )
        .slice(0, 12)
    : [];
  const orderResults = q
    ? orders
        .filter(
          (o) =>
            !o.deleted_at &&
            matches(
              `${o.reference} ${o.marketplace_order_id || ""} ${o.tracking || ""} ${o.marketplace} ${o.status}`,
            ),
        )
        .slice(0, 12)
    : [];
  return (
    <div className="workspace-search">
      <label className="field">
        <span>Search GPOP</span>
        <input
          type="search"
          maxLength={160}
          data-autofocus
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Page, item code, product, order or tracking"
        />
      </label>
      <p className="muted">
        Searches the workspace information already loaded for this account.
        Results are limited per section; refine your search to find more.
      </p>
      {pageResults.length > 0 && (
        <section>
          <h3>{q ? "Pages" : "Quick pages"}</h3>
          {pageResults.map((page) => (
            <button
              className="search-result"
              type="button"
              key={page}
              onClick={() => onPage(page)}
            >
              {page}
            </button>
          ))}
        </section>
      )}
      {productResults.length > 0 && (
        <section>
          <h3>Products</h3>
          {productResults.map((p) => (
            <button
              className="search-result"
              type="button"
              key={p.id}
              onClick={() => onProduct(p)}
            >
              <strong>
                {codes
                  .filter((c) => c.product_id === p.id)
                  .map((c) => c.code)
                  .join(" · ")}{" "}
                {p.name}
              </strong>
              <small>{p.category}</small>
            </button>
          ))}
        </section>
      )}
      {orderResults.length > 0 && (
        <section>
          <h3>{admin ? "Orders" : "Your orders"}</h3>
          {orderResults.map((o) => (
            <button
              className="search-result"
              type="button"
              key={o.id}
              onClick={() => onOrder(o)}
            >
              <strong>{o.reference}</strong>
              <small>
                {o.marketplace} · {String(o.status).replaceAll("_", " ")}
              </small>
            </button>
          ))}
        </section>
      )}
      {q &&
        !pageResults.length &&
        !productResults.length &&
        !orderResults.length && (
          <p role="status">
            No matches in the loaded workspace. Try an item code, order
            reference or fewer words.
          </p>
        )}
    </div>
  );
}
