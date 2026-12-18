export function validBookmarks(
  value: unknown,
  allowed: readonly string[],
  defaults: readonly string[],
) {
  const routes = Array.isArray(value)
    ? [
        ...new Set(
          value.filter(
            (route): route is string =>
              typeof route === "string" && allowed.includes(route),
          ),
        ),
      ].slice(0, 5)
    : [];
  return routes.length ? routes : [...defaults];
}
export const shortNavLabel = (route: string) =>
  (
    ({
      Dashboard: "Home",
      Overview: "Home",
      "Browse Products": "Catalog",
      "My Credits": "Credits",
      "My Orders": "Orders",
      Inventory: "Stock",
      "Submit Shipping Label": "Upload label",
      "Payment Verification": "Payments",
      "Activity Logs": "Activity",
    }) as Record<string, string>
  )[route] || route;
