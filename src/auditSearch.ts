import type { Row } from "./domain";
export function auditCursor(row: Row) {
  const timestamp = String(row.created_at || ""),
    id = String(row.id || "");
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(
      timestamp,
    ) ||
    !Number.isFinite(Date.parse(timestamp)) ||
    !/^[a-f0-9-]{36}$/i.test(id)
  )
    throw new Error("Refresh this history before loading more.");
  // Preserve database microseconds; converting to a JavaScript Date would skip tied rows.
  return `created_at.lt.${timestamp},and(created_at.eq.${timestamp},id.lt.${id})`;
}
export function auditMatches(row: Row, query: string, people: Row[]) {
  const actor = people.find((person) => person.id === row.actor_id);
  const text = [
    row.action,
    row.reference_id,
    row.created_at,
    actor?.name,
    actor?.email,
    JSON.stringify(row.details),
  ]
    .join(" ")
    .toLowerCase();
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}
