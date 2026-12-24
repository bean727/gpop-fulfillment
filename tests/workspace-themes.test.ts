import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { it, expect } from "vitest";
const root: any = {};
runInNewContext(
  readFileSync(
    new URL("../public/workspace-themes.js", import.meta.url),
    "utf8",
  ),
  root,
);
function luminance(hex: string) {
  const c = hex
    .match(/[a-f0-9]{2}/gi)!
    .map((x) => parseInt(x, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
}
function contrast(a: string, b: string) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
it("keeps text, accent text and white primary buttons legible in every theme", () => {
  expect(root.GPOPThemes.themes).toHaveLength(7);
  for (const theme of root.GPOPThemes.themes) {
    expect(
      contrast(theme.accent, "#ffffff"),
      theme.name + " primary",
    ).toBeGreaterThanOrEqual(4.5);
    for (const mode of ["light", "dark"]) {
      const c = theme[mode];
      expect(
        contrast(c[3], c[1]),
        theme.name + " " + mode + " text",
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(c[5], c[1]),
        theme.name + " " + mode + " muted",
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(c[8], c[7]),
        theme.name + " " + mode + " selection",
      ).toBeGreaterThanOrEqual(4.5);
    }
  }
});
it("applies allowlisted palettes, resets every variable and falls back for unknown names", () => {
  const vars: any = {},
    meta: any = {};
  const doc = {
    documentElement: {
      dataset: {},
      style: { setProperty: (k: string, v: string) => (vars[k] = v) },
    },
    querySelector: () => ({
      setAttribute: (k: string, v: string) => (meta[k] = v),
    }),
  };
  root.GPOPThemes.apply(doc, "cyber", "dark");
  expect(doc.documentElement.dataset).toEqual({ skin: "cyber" });
  expect(vars["--brand-accent"]).toBe("#6d28d9");
  expect(vars["--page"]).toBe("#100c20");
  root.GPOPThemes.apply(doc, "unknown", "light");
  expect(doc.documentElement.dataset).toEqual({ skin: "classic" });
  expect(vars["--page"]).toBe("#f6f7f9");
  expect(meta.content).toBe("#f6f7f9");
});
