import type { Row } from "./domain";
export function shippingChoices(
  products: Row[],
  variants: Row[],
  balances: Row[],
  codes: Row[],
  uncredited: boolean,
  search: string,
) {
  const byProduct = new Map<string, string[]>();
  for (const c of codes)
    byProduct.set(c.product_id, [
      ...(byProduct.get(c.product_id) || []),
      c.code,
    ]);
  const query = search.trim().toLowerCase();
  return products
    .filter((p) => !p.archived)
    .flatMap((p) => {
      const prefix = (byProduct.get(p.id) || [])
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        .slice(0, 1).join("");
      const variantsForProduct = variants.filter((v) => v.product_id === p.id);
      const options = variantsForProduct.length
        ? variantsForProduct
        : uncredited
          ? [null]
          : [];
      return options.flatMap((v) => {
        const available = uncredited
          ? v
            ? v.stock - v.committed
            : 100000
          : balances.find((b) => b.variant_id === v?.id)?.available || 0;
        if (!uncredited && available < 1) return [];
        const variantLabel = v?.name && v.name !== "Default" ? v.name : variantsForProduct.length > 1 ? v?.sku : "";
        const name = `${prefix ? prefix + " · " : ""}${p.name}${variantLabel ? " \u00b7 " + variantLabel : ""}`;
        if (!`${name} ${(byProduct.get(p.id) || []).join(" ")} ${v?.sku || ""}`.toLowerCase().includes(query)) return [];
        return [{ id: v?.id || p.id, name, available, stockTracked: !!v }];
      });
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}
