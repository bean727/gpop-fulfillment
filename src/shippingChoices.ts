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
  const firstCodes=['BL1','B12','N3','W2','BL4','B5','B3','R1','R2'];
  const firstNames=['microsoft belt','barb wire','john pork','sildig','dvd belt','fish bangle','bug bracelet','ring watch','mf doom'];
  const ranks=new Map<string,number>();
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
        const codeRank=firstCodes.findIndex(code=>(byProduct.get(p.id)||[]).includes(code));
        const nameRank=firstNames.indexOf(String(p.name).trim().toLowerCase());
        ranks.set(v?.id||p.id,codeRank>=0?codeRank:nameRank>=0?nameRank:firstCodes.length);
        const available = uncredited
          ? v
            ? v.track_stock===false?100000:v.stock - v.committed
            : 100000
          : balances.find((b) => b.variant_id === v?.id)?.available || 0;
        if (!uncredited && available < 1) return [];
        const variantLabel = v?.name && v.name !== "Default" ? v.name : variantsForProduct.length > 1 ? v?.sku : "";
        const name = `${prefix ? prefix + " · " : ""}${p.name}${variantLabel ? " \u00b7 " + variantLabel : ""}`;
        if (!`${name} ${(byProduct.get(p.id) || []).join(" ")} ${v?.sku || ""}`.toLowerCase().includes(query)) return [];
        return [{ id: v?.id || p.id, name, available, stockTracked: !!v && v.track_stock!==false }];
      });
    })
    .sort((a, b) => (ranks.get(a.id)!-ranks.get(b.id)!)||a.name.localeCompare(b.name, undefined, { numeric: true }));
}
