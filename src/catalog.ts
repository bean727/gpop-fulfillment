import type { Row } from "./domain";

export type CatalogNameChange = {
  code: string;
  name: string;
  expected_name: string;
};

export function catalogNames(
  products: Row[],
  codes: Row[],
): Record<string, string> {
  const byId = new Map(products.map((product) => [product.id, product.name]));
  return Object.fromEntries(
    codes
      .filter((entry) => byId.has(entry.product_id))
      .map((entry) => [entry.code, byId.get(entry.product_id)]),
  );
}

export function catalogNameChanges(
  names: unknown,
  expected: unknown,
  known: Record<string, string>,
): CatalogNameChange[] {
  if (
    !names ||
    typeof names !== "object" ||
    Array.isArray(names) ||
    !expected ||
    typeof expected !== "object" ||
    Array.isArray(expected)
  )
    throw new Error("The product name changes could not be read.");
  const entries = Object.entries(names);
  if (!entries.length || entries.length > 300)
    throw new Error("Choose between 1 and 300 names to update.");
  return entries.map(([code, value]) => {
    const previous = (expected as Record<string, unknown>)[code];
    const name =
      typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
    if (
      !Object.hasOwn(known, code) ||
      !name ||
      name.length > 160 ||
      typeof previous !== "string"
    )
      throw new Error(
        `Enter a product name with up to 160 characters for ${code}.`,
      );
    return { code, name, expected_name: previous };
  });
}

// All historical codes resolve to the naturally lowest code of the shared item.
export function catalogAliases(
  products: Row[],
  codes: Row[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const p of products) {
    const group = codes
      .filter((c) => c.product_id === p.id)
      .map((c) => c.code)
      .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    for (const code of group) result[code] = group[0];
  }
  return result;
}
