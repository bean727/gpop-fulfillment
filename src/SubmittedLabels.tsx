import { useEffect, useRef, useState } from "react";
import { importLabelQueue } from "./labelQueue";
import { useOnline } from "./AppComfort";
import { db } from "./api";
import { submittedOrderItems } from "./submittedOrderItems";
import type { SubmittedOrderItem } from "./submittedOrderItems";
import type { Row } from "./domain";

export type LabelImportResult = { added: number; issues: string[] };
export type SubmittedLabelFile = {
  id: string;
  name: string;
  type: string;
  buffer: ArrayBuffer;
  items: SubmittedOrderItem[];
};

export function submittedLabels(
  labels: Row[],
  orders: Row[],
  profiles: Row[],
  search: string,
  includeClosed: boolean,
) {
  const orderById = new Map(orders.map((order) => [order.id, order]));
  const personById = new Map(profiles.map((profile) => [profile.id, profile]));
  const query = search.trim().toLowerCase();
  return labels
    .flatMap<Row & { order: Row; owner: string }>((label) => {
      const order = orderById.get(label.request_id);
      if (
        !order ||
        order.deleted_at ||
        (!includeClosed &&
          ["shipped", "completed", "rejected", "canceled"].includes(
            order.status,
          ))
      )
        return [];
      const person = personById.get(order.seller_id);
      const owner = person?.name || person?.email || "Seller";
      const text = [
        label.name,
        order.reference,
        order.marketplace,
        order.marketplace_order_id,
        owner,
        person?.email,
      ]
        .join(" ")
        .toLowerCase();
      return text.includes(query) ? [{ ...label, order, owner }] : [];
    })
    .sort((a, b) => b.order.created_at.localeCompare(a.order.created_at));
}

export function submittedLabelType(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  if (!bytes.length || bytes.length > 10 * 1024 * 1024)
    throw new Error("Each submitted label must be up to 10 MB.");
  if (String.fromCharCode(...bytes.subarray(0, 5)) === "%PDF-")
    return { type: "application/pdf", extension: "pdf" };
  if (
    [137, 80, 78, 71, 13, 10, 26, 10].every(
      (value, index) => bytes[index] === value,
    )
  )
    return { type: "image/png", extension: "png" };
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    return { type: "image/jpeg", extension: "jpg" };
  throw new Error("This label must be a PDF, PNG, or JPG file.");
}

export default function SubmittedLabels({
  labels,
  orders,
  profiles,
  items,
  products,
  variants,
  catalogCodes,
  ready,
  importedIds,
  onImport,
}: {
  labels: Row[];
  orders: Row[];
  profiles: Row[];
  items: Row[];
  products: Row[];
  variants: Row[];
  catalogCodes: Row[];
  ready: boolean;
  importedIds: ReadonlySet<string>;
  onImport: (files: SubmittedLabelFile[]) => Promise<LabelImportResult>;
}) {
  const online = useOnline();
  const stopRequested = useRef(false);
  useEffect(
    () => () => {
      stopRequested.current = true;
    },
    [],
  );
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [stopping, setStopping] = useState(false);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [includeClosed, setIncludeClosed] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [issues,setIssues]=useState<string[]>([]);
  const visible = submittedLabels(
    labels,
    orders,
    profiles,
    search,
    includeClosed,
  );
  const available = submittedLabels(
    labels,
    orders,
    profiles,
    "",
    includeClosed,
  );
  const chosen = available.filter(
    (label) => selected.has(label.id) && !importedIds.has(label.id),
  );
  const importSelected = async () => {
    if (busy || !chosen.length || !ready || !db || !online) return;
    setBusy(true);
    setMessage("");
    setIssues([]);
    try {
      stopRequested.current = false;
      setStopping(false);
      setProgress({ done: 0, total: chosen.length });
      const result = await importLabelQueue(chosen, {
        shouldStop: () => stopRequested.current || !navigator.onLine,
        progress: (done, total) => setProgress({ done, total }),
        prepare: async (label) => {
          const orderItems = submittedOrderItems(
            label.request_id,
            items,
            products,
            variants,
            catalogCodes,
          );
          const { data, error } = await db!.storage
            .from("shipping-labels")
            .download(label.path);
          if (error) throw new Error(`${label.name}: ${error.message}`);
          const buffer = await data.arrayBuffer(),
            format = submittedLabelType(buffer);
          const base = String(label.name || "label").replace(/\.[^.]+$/, "");
          return {
            id: label.id,
            name: `${label.order.reference || "order"}-${base}.${format.extension}`.replace(
              /[/\\]/g,
              "_",
            ),
            type: format.type,
            buffer,
            items: orderItems,
          };
        },
        importBatch: onImport,
      });
      setIssues(result.issues);
      setMessage(
        `${result.added} label page(s) imported. ${result.stopped ? "Queue stopped. Remaining labels stay selected." : "Queue finished."} ${result.issues.slice(0, 3).join(" ")}`,
      );
    } catch (failure) {
      setMessage(
        failure instanceof Error
          ? failure.message
          : "Could not import submitted labels.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="panel submitted-labels">
      <div className="panel-heading">
        <div>
          <h3>Labels from submitted orders</h3>
          <p>
            Import shipping labels with their fulfillment items already
            assigned.
          </p>
        </div>
        <button
          type="button"
          className="secondary"
          aria-expanded={open}
          aria-controls="submitted-label-picker"
          disabled={busy}
          onClick={() => setOpen(!open)}
        >
          {open ? "Hide submitted labels" : "Import submitted labels"}
        </button>
      </div>
      {open && (
        <div id="submitted-label-picker" className="submitted-label-picker">
          <label className="field">
            <span>Search orders, sellers, or label filenames</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              disabled={busy}
            />
          </label>
          <label className="submitted-label-check">
            <input
              type="checkbox"
              checked={includeClosed}
              disabled={busy}
              onChange={(event) => {
                setIncludeClosed(event.target.checked);
                setSelected(new Set());
              }}
            />
            Include shipped and closed orders
          </label>
          <p className="muted">
            Photo labels are placed on a 4 × 6 inch PDF page. Review their size
            in the matcher before printing.
          </p>
          <p className="muted" role="status">
            {available.filter((label) => importedIds.has(label.id)).length}{" "}
            imported this session ·{" "}
            {available.filter((label) => !importedIds.has(label.id)).length} not
            imported. Clearing the matcher or reloading this page resets import
            status.
          </p>
          <div className="submitted-label-selection">
            <button
              type="button"
              className="secondary"
              disabled={
                busy || !visible.some((label) => !importedIds.has(label.id))
              }
              onClick={() =>
                setSelected(
                  (current) =>
                    new Set([
                      ...current,
                      ...visible
                        .filter((label) => !importedIds.has(label.id))
                        .map((label) => label.id),
                    ]),
                )
              }
            >
              Select all matching labels
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy || !selected.size}
              onClick={() => setSelected(new Set())}
            >
              Clear selection
            </button>
          </div>
          {busy && (
            <div className="label-queue-progress" role="status">
              <progress
                max={progress.total || 1}
                value={progress.done}
                aria-label="Bulk label import progress"
              />
              <span>
                {progress.done} of {progress.total} labels processed.{" "}
                {stopping
                  ? "Stopping after the current batch."
                  : "Importing automatically in groups of up to 10."}
              </span>
              <button
                type="button"
                className="secondary"
                disabled={stopping}
                onClick={() => {
                  stopRequested.current = true;
                  setStopping(true);
                }}
              >
                Stop after current batch
              </button>
            </div>
          )}
          <div className="submitted-label-list">
            {visible.map((label) => (
              <label key={label.id} className="submitted-label-option">
                <input
                  type="checkbox"
                  checked={selected.has(label.id) && !importedIds.has(label.id)}
                  disabled={busy || importedIds.has(label.id)}
                  onChange={() =>
                    setSelected((current) => {
                      const next = new Set(current);
                      if (next.has(label.id)) next.delete(label.id);
                      else next.add(label.id);
                      return next;
                    })
                  }
                />
                <span>
                  <strong>{label.name}</strong>
                  <small>
                    <span
                      className={`badge ${importedIds.has(label.id) ? "green" : ""}`}
                    >
                      {importedIds.has(label.id)
                        ? "Imported this session"
                        : "Not imported"}
                    </span>
                  </small>
                  <span>
                    {label.order.reference} · {label.owner}
                  </span>
                  <small>
                    {label.order.marketplace} ·{" "}
                    {label.order.status.replaceAll("_", " ")} ·{" "}
                    {new Date(label.order.created_at).toLocaleDateString()}
                  </small>
                </span>
              </label>
            ))}
            {!visible.length && (
              <p className="muted">
                No submitted labels match. Try including closed orders or
                changing your search.
              </p>
            )}
          </div>
          <div className="form-actions">
            <p className="muted">
              {chosen.length} selected · Large selections import automatically
              in batches
            </p>
            <button
              type="button"
              className="primary"
              disabled={busy || !ready || !db || !chosen.length || !online}
              onClick={() => void importSelected()}
            >
              {busy ? "Importing labels…" : "Import selected labels"}
            </button>
          </div>
          {!ready && <p className="muted">Waiting for the matcher to load…</p>}
          {!!issues.length && <details className="label-import-issues"><summary>{issues.length} import issue(s) - review failed labels</summary><ul>{issues.map((issue,index)=><li key={index}>{issue}</li>)}</ul></details>}
          {message && (
            <p className="info" role="status">
              {message}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
