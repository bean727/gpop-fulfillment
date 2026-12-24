import type { Row } from "./domain";
export type OrderFilter = {
  status: string;
  marketplace: string;
  carrier: string;
  payment: "all" | "credited" | "uncredited" | "mixed";
  sort: "newest" | "oldest";
};
export const defaultOrderFilter: OrderFilter = {
  status: "all",
  marketplace: "all",
  carrier: "all",
  payment: "all",
  sort: "newest",
};
export function activeOrderFilters(value: OrderFilter) {
  return (Object.keys(defaultOrderFilter) as (keyof OrderFilter)[])
    .filter((key) => value[key] !== defaultOrderFilter[key])
    .map((key) => ({
      key,
      label: `${key === "payment" ? "Items" : key === "sort" ? "Order" : key.charAt(0).toUpperCase() + key.slice(1)}: ${value[key].replaceAll("_", " ")}`,
    }));
}
export function validOrderFilter(raw: unknown): OrderFilter {
  const value =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    status:
      typeof value.status === "string" &&
      [
        "all",
        "pending_review",
        "accepted",
        "packaging",
        "shipped",
        "completed",
        "rejected",
        "canceled",
      ].includes(value.status)
        ? value.status
        : "all",
    marketplace:
      typeof value.marketplace === "string" && value.marketplace.length <= 100
        ? value.marketplace
        : "all",
    carrier:
      typeof value.carrier === "string" &&
      ["all", "USPS", "UPS", "FedEx", "Unknown"].includes(value.carrier)
        ? value.carrier
        : "all",
    payment: ["credited", "uncredited", "mixed"].includes(String(value.payment))
      ? (value.payment as OrderFilter["payment"])
      : "all",
    sort: value.sort === "oldest" ? "oldest" : "newest",
  };
}
export function trackingCarrier(value: string) {
  const tracking = String(value || "")
    .trim()
    .replace(/[\s-]/g, "")
    .toUpperCase();
  if (/^1Z[A-Z0-9]{16}$/.test(tracking)) return "UPS";
  if (/^(?:9[2345]\d{18,20}|[A-Z]{2}\d{9}US)$/.test(tracking)) return "USPS";
  if (/^(?:\d{12}|\d{15})$/.test(tracking)) return "FedEx";
  return "Unknown";
}
export function trackingURL(value: string, recordedCarrier = "") {
  const tracking = String(value || "")
    .trim()
    .replace(/[\s-]/g, "")
    .toUpperCase();
  if (!/^[A-Z0-9]{8,35}$/.test(tracking)) return "";
  const carrier = recordedCarrier || trackingCarrier(tracking);
  const target =
    carrier === "USPS"
      ? new URL("https://tools.usps.com/go/TrackConfirmAction")
      : carrier === "UPS"
        ? new URL("https://www.ups.com/track")
        : carrier === "FedEx"
          ? new URL("https://www.fedex.com/fedextrack/")
          : null;
  if (!target) return "";
  target.searchParams.set(
    carrier === "USPS" ? "tLabels" : carrier === "UPS" ? "tracknum" : "trknbr",
    tracking,
  );
  return target.href;
}
export function matchesOrderFilter(
  order: Row,
  items: Row[],
  filter: OrderFilter,
) {
  const contents = items.filter((item) => item.request_id === order.id),
    anyUncredited = contents.some((item) => item.uncredited === true),
    anyCredited = contents.some((item) => item.uncredited !== true);
  return (
    (filter.status === "all" || filter.status === order.status) &&
    (filter.marketplace === "all" ||
      filter.marketplace === order.marketplace) &&
    (filter.carrier === "all" ||
      filter.carrier === (order.carrier || trackingCarrier(order.tracking))) &&
    (filter.payment === "all" ||
      (filter.payment === "uncredited" && anyUncredited) ||
      (filter.payment === "credited" && anyCredited) ||
      (filter.payment === "mixed" && anyUncredited && anyCredited))
  );
}
export function waitingDays(order: Row, now = Date.now()) {
  if (!["pending_review", "accepted", "packaging"].includes(order.status))
    return null;
  const date = Date.parse(order.created_at);
  return Number.isFinite(date)
    ? Math.max(0, Math.floor((now - date) / 86400000))
    : null;
}
