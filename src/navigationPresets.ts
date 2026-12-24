export function navigationPresets(pages: readonly string[]) {
  const admin = pages.includes("Fulfillment");
  return [
    {
      name: "Packing",
      routes: admin
        ? ["Fulfillment", "Depop Tools", "Inventory", "Products", "Settings"]
        : [
            "Submit Shipping Label",
            "Depop Tools",
            "My Orders",
            "Browse Products",
            "Settings",
          ],
    },
    {
      name: admin ? "Admin review" : "Selling",
      routes: admin
        ? [
            "Overview",
            "Payment Verification",
            "Credit Requests",
            "Sellers",
            "Fulfillment",
          ]
        : [
            "Dashboard",
            "Browse Products",
            "My Credits",
            "My Orders",
            "Settings",
          ],
    },
  ]
    .map((p) => ({
      ...p,
      routes: p.routes.filter((route) => pages.includes(route)).slice(0, 5),
    }))
    .filter((p) => p.routes.length > 0);
}
