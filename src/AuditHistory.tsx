import { useEffect, useRef, useState } from "react";
import { db } from "./api";
import type { Row } from "./domain";
import { auditMatches, auditCursor } from "./auditSearch";
export default function AuditHistory({
  initial,
  people,
}: {
  initial: Row[];
  people: Row[];
}) {
  const [records, setRecords] = useState(initial),
    [query, setQuery] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [hasMore, setHasMore] = useState(initial.length >= 100);
  const customPeriod = useRef(false);
  useEffect(() => {
    if (customPeriod.current) return;
    setRecords((current) => {
      const values = [
        ...initial,
        ...current.filter(
          (row) => !initial.some((newer) => newer.id === row.id),
        ),
      ];
      return values
        .sort(
          (a, b) =>
            b.created_at.localeCompare(a.created_at) ||
            b.id.localeCompare(a.id),
        )
        .slice(0, 1000);
    });
  }, [initial]);
  async function load(reset = false) {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      let request = db!
        .from("administrator_audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(100);
      if (from) request = request.gte("created_at", from + "T00:00:00Z");
      if (to) {
        const end = new Date(to + "T00:00:00Z");
        end.setUTCDate(end.getUTCDate() + 1);
        request = request.lt("created_at", end.toISOString());
      }
      const last = records.at(-1);
      if (!reset && last) {
        request = request.or(auditCursor(last));
      }
      const { data, error } = await request;
      if (error) throw error;
      if (reset) customPeriod.current = !!(from || to);
      setRecords((current) =>
        reset
          ? data || []
          : [
              ...current,
              ...(data || []).filter(
                (row) => !current.some((existing) => existing.id === row.id),
              ),
            ],
      );
      setHasMore((data?.length || 0) === 100);
    } catch (failure) {
      setError(
        failure && typeof failure === "object" && "message" in failure
          ? String(failure.message)
          : "History could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }
  const shown = records.filter((row) => auditMatches(row, query, people));
  return (
    <section className="audit-history">
      <h3 className="inset-title">Administrator changes</h3>
      <div className="audit-history-controls">
        <label className="field">
          <span>Search loaded history</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Action, person, reference or notes"
          />
        </label>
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
            value={to}
            onChange={(event) => setTo(event.target.value)}
            min={from}
          />
        </label>
        <button
          type="button"
          className="secondary"
          disabled={loading || !!(from && to && from > to)}
          onClick={() => void load(true)}
        >
          Load period
        </button>
      </div>
      <p className="muted">
        {shown.length} matches across {records.length} loaded records. Load
        older records to search further, or choose a date range.
      </p>
      {shown.map((row) => (
        <div className="ledger-row" key={row.id}>
          <span>
            {row.action.replaceAll("_", " ")} ·{" "}
            {people.find((person) => person.id === row.actor_id)?.name ||
              people.find((person) => person.id === row.actor_id)?.email ||
              "Administrator"}
            <small>
              {row.details?.reason ||
                row.details?.name ||
                row.reference_id ||
                ""}
            </small>
            {row.action === "set_seller_outstanding" && (
              <small>
                Balance:{" "}
                {((row.details.old_outstanding_cents || 0) / 100).toFixed(2)} →{" "}
                {((row.details.new_outstanding_cents || 0) / 100).toFixed(2)}
              </small>
            )}
          </span>
          <small>{new Date(row.created_at).toLocaleString()}</small>
        </div>
      ))}
      {!shown.length && (
        <p className="muted">No matching changes in the loaded records.</p>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <button
        type="button"
        className="secondary"
        disabled={loading || !hasMore || records.length >= 1000}
        onClick={() => void load(false)}
      >
        {loading ? "Loading..." : "Load older changes"}
      </button>
      {records.length >= 1000 && (
        <p>Choose a narrower date range to load more history.</p>
      )}
    </section>
  );
}
