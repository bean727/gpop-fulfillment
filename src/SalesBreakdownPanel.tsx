import { useEffect, useState } from "react";
import { db } from "./api";
import type { Row } from "./domain";
import { reportBreakdown } from "./reportBreakdown";
import { downloadCSV } from "./csvDownload";
export default function ReportBreakdown({
  week,
  orders,
  items,
  people,
  productName,
}: {
  week: string;
  orders: Row[];
  items: Row[];
  people: Row[];
  productName: (id: string) => string;
}) {
  const [sales, setSales] = useState<Row[] | null>(null),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    const update = () => setRevision((value) => value + 1);
    window.addEventListener("gpop:weekly-sales-updated", update);
    return () =>
      window.removeEventListener("gpop:weekly-sales-updated", update);
  }, []);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setSales(null);
    setError("");
    void (async () => {
      try {
        const end = new Date(week + "T00:00:00Z");
        end.setUTCDate(end.getUTCDate() + 7);
        const rows: Row[] = [];
        for (let offset = 0; active; offset += 500) {
          const { data, error } = await db!
            .from("packing_sales")
            .select("label_key,sold_on,items")
            .gte("sold_on", week)
            .lt("sold_on", end.toISOString().slice(0, 10))
            .order("label_key")
            .range(offset, offset + 499)
            .abortSignal(controller.signal);
          if (error) throw error;
          rows.push(...(data || []));
          if ((data?.length || 0) < 500) break;
        }
        if (active) setSales(rows);
      } catch (failure) {
        if (active)
          setError(
            failure && typeof failure === "object" && "message" in failure
              ? String(failure.message)
              : "Report details could not load.",
          );
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [week, revision]);
  if (error)
    return (
      <section className="panel padded">
        <p role="alert">{error}</p>
      </section>
    );
  if (!sales)
    return (
      <section className="panel padded">
        <p role="status">Loading report breakdown…</p>
      </section>
    );
  const result = reportBreakdown(sales, orders, items, people);
  const names = new Map<string, string>();
  for (const sale of sales)
    for (const item of sale.items || []) {
      const key = item.product_id || item.code || item.name;
      names.set(
        key,
        item.product_id
          ? productName(item.product_id)
          : item.name || item.code || key,
      );
    }
  const nameFor = (key: string) => names.get(key) || key;
  function download() {
    const rows: unknown[][] = [
      ["GPOP report breakdown"],
      ["Week starting", week],
      [
        "Definition",
        "Recorded label exports; existing weekly sales definition unchanged",
      ],
      [],
      ["Platform", "Recorded sales", "Units"],
      ...result.platforms.map((platform) => [
        platform.name,
        platform.records,
        platform.units,
      ]),
      [],
      ["Item credit type", "Units"],
      ["Credited", result.credited],
      ["Uncredited", result.uncredited],
      ["Unknown/external", result.unknown],
      [],
      ["Linked orders marked shipped/completed", result.markedFulfilled],
      ["Linked orders still waiting", result.awaitingFulfillment],
      ["External/unlinked recorded sales", result.externalRecords],
      ["Average hours to shipped", result.averageHours ?? "Unavailable"],
      ["Orders with usable timing data", result.timedOrders],
      [],
      ["Seller account", "Orders", "Units", "Top products"],
    ];
    for (const seller of result.sellers)
      rows.push([
        seller.name,
        seller.orders,
        seller.units,
        seller.products
          .slice(0, 5)
          .map(([id, units]) => nameFor(id) + " x" + units)
          .join("; "),
      ]);
    downloadCSV("gpop-report-breakdown-" + week + ".csv", rows);
  }
  return (
    <section className="panel padded report-breakdown">
      <h3>Recorded sales breakdown</h3>
      <p className="muted">
        Uses the same saved label-export records as weekly sales. Platform,
        credit type and seller are shown when linked to a GPOP order; external
        records remain unknown.
      </p>
      <button type="button" className="secondary" onClick={download}>
        Download breakdown CSV
      </button>
      <h4>By selling platform</h4>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Platform</th>
              <th>Recorded sales</th>
              <th>Units</th>
            </tr>
          </thead>
          <tbody>
            {result.platforms.map((platform) => (
              <tr key={platform.name}>
                <td>{platform.name}</td>
                <td>{platform.records}</td>
                <td>{platform.units}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h4>Item credit type</h4>
      <div className="statement-aging">
        <span>
          Credited units<strong>{result.credited}</strong>
        </span>
        <span>
          Uncredited units<strong>{result.uncredited}</strong>
        </span>
        <span>
          Unknown / external units<strong>{result.unknown}</strong>
        </span>
      </div>
      <p className="muted">
        {result.mixedOrders} linked order(s) contain both credited and
        uncredited items. Historical quantity mismatches remain unclassified.
      </p>
      <h4>Fulfillment context</h4>
      <p>
        Of {result.linkedOrders} linked GPOP orders, {result.markedFulfilled}{" "}
        are marked shipped/completed and {result.awaitingFulfillment} are still
        waiting. {result.externalRecords} recorded sale(s) have no linked GPOP
        order.
      </p>
      <p>
        Average time from submission to shipping:{" "}
        <strong>
          {result.averageHours === null
            ? "Not enough timing data"
            : result.averageHours.toFixed(1) + " hours"}
        </strong>{" "}
        ({result.timedOrders} timed orders).
      </p>
      <p className="muted">
        These status and timing figures add context; they do not replace or
        recalculate the weekly sales count.
      </p>
      <h4>Top products by GPOP seller account</h4>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Seller</th>
              <th>Orders</th>
              <th>Units</th>
              <th>Most submitted products</th>
            </tr>
          </thead>
          <tbody>
            {result.sellers.map((seller) => (
              <tr key={seller.id}>
                <td>{seller.name}</td>
                <td>{seller.orders}</td>
                <td>{seller.units}</td>
                <td>
                  {seller.products
                    .slice(0, 5)
                    .map(([id, units]) => nameFor(id) + " × " + units)
                    .join(", ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
