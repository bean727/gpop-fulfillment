import { useState } from "react";
import type { Row } from "./domain";
import listings from "./catalogListings.json";
export default function CatalogManager({
  products,
  codes,
  onMerge,
}: {
  products: Row[];
  codes: Row[];
  onMerge: (codes: string[]) => Promise<void>;
}) {
  const [query, setQuery] = useState(""),
    [chosen, setChosen] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [confirm, setConfirm] = useState(false);
  const items = products
    .filter((p) => !p.merged_into)
    .map((p) => ({
      id: p.id,
      name: p.name,
      codes: codes
        .filter((c) => c.product_id === p.id)
        .map((c) => c.code)
        .sort((a, b) => a.localeCompare(b, "en", { numeric: true })),
    }))
    .filter((p) => p.codes.length);
  const mergeReady = products.some(p => Object.hasOwn(p, "merged_into"));
  const picked = items.filter((p) => chosen.includes(p.codes[0]));
  const kept = picked
    .flatMap((p) => p.codes)
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))[0];
  return (
    <section className="panel padded catalog-manager" id="catalog-manager">
      <h3>Shared items and Depop listings</h3>
      <p>
        Names saved with Edit names in the printer update the shared GPOP
        product, including shipping choices and order details. Select duplicate
        items here to merge them.
      </p>
      <label className="field">
        Find an item
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search code or name"
        />
      </label>
      <p>{chosen.length} items selected</p>
      <button
        className="secondary"
        disabled={busy || !mergeReady || chosen.length < 2}
        onClick={() => setConfirm(true)}
      >
        Merge selected items
      </button>
      {!mergeReady && <p role="status">Merging needs a one-time setup by your administrator.</p>}
      {confirm && (
        <div className="catalog-merge-confirm">
          <strong>
            Keep {kept} — {picked.find((p) => p.codes.includes(kept))?.name}
          </strong>
          <p>
            Combine these product identities:{" "}
            {picked.map((p) => p.codes[0]).join(", ")}. Existing stock variants,
            credits and orders keep their records. All previous codes and Depop
            listings will point to the kept item. Review this carefully; merging
            has no automatic undo.
          </p>
          <button
            className="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await onMerge(chosen);
                setChosen([]);
                setConfirm(false);
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Merging…" : "Confirm merge"}
          </button>{" "}
          <button
            className="secondary"
            disabled={busy}
            onClick={() => setConfirm(false)}
          >
            Cancel
          </button>
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="catalog-manager-list">
        {items
          .filter((p) =>
            `${p.codes.join(" ")} ${p.name}`
              .toLowerCase()
              .includes(query.toLowerCase()),
          )
          .map((p) => (
            <div className="catalog-manager-item" key={p.id}>
              <label>
                <input
                  type="checkbox"
                  disabled={busy || confirm}
                  checked={chosen.includes(p.codes[0])}
                  onChange={(e) =>
                    setChosen(
                      e.target.checked
                        ? [...chosen, p.codes[0]]
                        : chosen.filter((c) => c !== p.codes[0]),
                    )
                  }
                />{" "}
                <strong>{p.codes[0]}</strong> · {p.name}
              </label>
              {p.codes.length > 1 && (
                <small>Previous codes: {p.codes.slice(1).join(", ")}</small>
              )}
              <details>
                <summary>Original Depop listings</summary>
                {Object.entries(listings)
                  .filter(([, code]) => p.codes.includes(code))
                  .map(([slug, code]) => (
                    <p key={slug}>
                      <a
                        href={`https://www.depop.com/products/${slug}/`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {code} · {slug}
                      </a>
                    </p>
                  ))}
                {!Object.values(listings).some((code) =>
                  p.codes.includes(code),
                ) && <p>No original listing mapping available.</p>}
              </details>
            </div>
          ))}
      </div>
    </section>
  );
}
