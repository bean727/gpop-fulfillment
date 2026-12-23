import type { Row } from "./domain";
export function moveEntry<T>(items: T[], from: number, to: number) {
  if (
    from < 0 ||
    from >= items.length ||
    to < 0 ||
    to >= items.length ||
    from === to
  )
    return items;
  const next = [...items],
    [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
const words = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
export function similarProducts(
  name: string,
  products: Row[],
  excludedId?: string,
) {
  const tokens = new Set(words(name));
  if (!tokens.size) return [];
  const normalized = [...tokens].join(" ");
  return products
    .filter((product) => !product.merged_into && product.id !== excludedId)
    .map((product) => {
      const other = new Set(words(product.name || ""));
      const intersection = [...tokens].filter((word) => other.has(word)).length;
      const score =
        [...other].join(" ") === normalized
          ? 1
          : intersection / new Set([...tokens, ...other]).size;
      return { product, score };
    })
    .filter((match) => match.score >= 0.65)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}
export function suggestCategory(name: string, categories: string[]) {
  const tokens = words(name);
  const groups = [
    ["Watches", ["watch", "watches", "timepiece", "sildig"]],
    ["Bracelets", ["bracelet", "bracelets", "bangle", "bangles"]],
    ["Necklaces", ["necklace", "necklaces", "chain", "chains", "pendant"]],
    ["Belts", ["belt", "belts"]],
    ["Rings", ["ring", "rings"]],
    ["Hats", ["hat", "hats", "cap", "beanie"]],
    ["Keychains", ["keychain", "keyring"]],
  ] as const;
  for (const [category, clues] of groups)
    if (clues.some((clue) => tokens.includes(clue)))
      return (
        categories.find(
          (value) => value.toLowerCase() === category.toLowerCase(),
        ) || category
      );
  return "";
}
export function missingProductDetails(product: Row, photos: number) {
  const result: string[] = [];
  if (!photos) result.push("photos");
  if (!String(product.description || "").trim()) result.push("description");
  if (!String(product.category || "").trim()) result.push("category");
  if (!String(product.condition || "").trim()) result.push("condition");
  return result;
}
