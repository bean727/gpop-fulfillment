import type { Row } from "./domain";
export const categoryPrefixes: Record<string, string> = {
  watch: "W",
  watches: "W",
  bracelet: "B",
  bracelets: "B",
  bangle: "B",
  bangles: "B",
  "bracelets and bangles": "B",
  necklace: "N",
  necklaces: "N",
  chain: "N",
  chains: "N",
  "necklaces and chains": "N",
  ring: "R",
  rings: "R",
  belt: "BL",
  belts: "BL",
  keychain: "K",
  keychains: "K",
  hat: "H",
  hats: "H",
  "card holders and wallets": "C",
  "card holders": "C",
  wallets: "C",
  shirt: "S",
  shirts: "S",
  "plush toys": "P",
  "plush toy": "P",
  "shoe charms": "SC",
  "shoe charm": "SC",
  shoelaces: "L",
  "multipacks and bundles": "M",
  bundles: "M",
  multipacks: "M",
  "unidentified and test listings": "U",
};
export function categoryCodePrefix(category: string): string {
  return (
    categoryPrefixes[
      category
        .trim()
        .toLowerCase()
        .replace(/[\s_-]+/g, " ")
    ] || "U"
  );
}
export function nextProductCode(category: string, codes: Row[]): string {
  const prefix = categoryCodePrefix(category);
  const highest = codes.reduce((max, row) => {
    const match = String(row.code || "").match(/^([A-Z]{1,3})([0-9]{1,4})$/);
    return match?.[1] === prefix ? Math.max(max, Number(match[2])) : max;
  }, 0);
  return highest >= 9999 ? "" : prefix + (highest + 1);
}
