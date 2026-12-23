import type { Row } from "./domain";
export function reportBreakdown(
  sales: Row[],
  orders: Row[],
  items: Row[],
  people: Row[],
) {
  const byOrder = new Map(orders.map((order) => [order.id, order])),
    byPerson = new Map(
      people.map((person) => [
        person.id,
        person.name || person.email || "Seller",
      ]),
    ),
    contents = new Map<string, Row[]>();
  for (const item of items)
    contents.set(item.request_id, [
      ...(contents.get(item.request_id) || []),
      item,
    ]);
  const platforms = new Map<
      string,
      { name: string; records: number; units: number }
    >(),
    sellers = new Map<
      string,
      {
        id: string;
        name: string;
        orders: number;
        units: number;
        products: Map<string, number>;
      }
    >();
  let credited = 0,
    uncredited = 0,
    unknown = 0,
    mixedOrders = 0,
    linkedOrders = 0,
    markedFulfilled = 0,
    awaitingFulfillment = 0,
    totalHours = 0,
    timedOrders = 0;
  for (const sale of sales) {
    const units = (Array.isArray(sale.items) ? sale.items : []).reduce(
      (total: number, item: Row) =>
        total +
        (Number.isSafeInteger(item.quantity) && item.quantity > 0
          ? item.quantity
          : 0),
      0,
    );
    const order = String(sale.label_key).startsWith("order:")
      ? byOrder.get(String(sale.label_key).slice(6))
      : undefined;
    const platform = order?.marketplace || "Unknown / external";
    if (!platforms.has(platform))
      platforms.set(platform, { name: platform, records: 0, units: 0 });
    const group = platforms.get(platform)!;
    group.records++;
    group.units += units;
    if (!order) {
      unknown += units;
      continue;
    }
    linkedOrders++;
    if (["shipped", "completed"].includes(order.status)) markedFulfilled++;
    else if (["pending_review", "accepted", "packaging"].includes(order.status))
      awaitingFulfillment++;
    const orderItems = contents.get(order.id) || [],
      knownUnits = orderItems.reduce((total, item) => total + item.quantity, 0);
    if (knownUnits === units) {
      const credit = orderItems
          .filter((item) => !item.uncredited)
          .reduce((sum, item) => sum + item.quantity, 0),
        plain = orderItems
          .filter((item) => item.uncredited)
          .reduce((sum, item) => sum + item.quantity, 0);
      credited += credit;
      uncredited += plain;
      if (credit && plain) mixedOrders++;
    } else unknown += units;
    if (!sellers.has(order.seller_id))
      sellers.set(order.seller_id, {
        id: order.seller_id,
        name: byPerson.get(order.seller_id) || "Seller",
        orders: 0,
        units: 0,
        products: new Map(),
      });
    const seller = sellers.get(order.seller_id)!;
    seller.orders++;
    seller.units += units;
    for (const item of sale.items || []) {
      const product =
        item.product_id || item.code || item.name || "Unknown item";
      seller.products.set(
        product,
        (seller.products.get(product) || 0) + item.quantity,
      );
    }
    const start = Date.parse(order.created_at),
      finish = Date.parse(order.shipped_at || "");
    if (
      ["shipped", "completed"].includes(order.status) &&
      Number.isFinite(start) &&
      Number.isFinite(finish) &&
      finish >= start
    ) {
      totalHours += (finish - start) / 3600000;
      timedOrders++;
    }
  }
  return {
    platforms: [...platforms.values()].sort(
      (a, b) => b.units - a.units || a.name.localeCompare(b.name),
    ),
    credited,
    uncredited,
    unknown,
    mixedOrders,
    linkedOrders,
    markedFulfilled,
    awaitingFulfillment,
    externalRecords: sales.length - linkedOrders,
    averageHours: timedOrders ? totalHours / timedOrders : null,
    timedOrders,
    sellers: [...sellers.values()]
      .map((seller) => ({
        ...seller,
        products: [...seller.products].sort((a, b) => b[1] - a[1]),
      }))
      .sort((a, b) => b.units - a.units || a.name.localeCompare(b.name)),
  };
}
