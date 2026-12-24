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
  expect(root.GPOPThemes.themes).toHaveLength(8);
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
  expect(vars["--design-radius"]).toBe("2px 18px 2px 18px");
  root.GPOPThemes.apply(doc, "unknown", "light");
  expect(doc.documentElement.dataset).toEqual({ skin: "classic" });
  expect(vars["--page"]).toBe("#f6f7f9");
  expect(meta.content).toBe("#f6f7f9");
  expect(vars["--design-radius"]).toBe("10px");
  expect(vars["--design-control"]).toBe("8px");
});
it("keeps the embedded printer designs synchronized with the shared screen stylesheet", () => {
  const html = readFileSync(
    new URL("../public/depop-tools/index.html", import.meta.url),
    "utf8",
  );
  const match = html.match(/const boxPrinterDocument=[^"\n]*"([^"]+)"/)!;
  const printer = Buffer.from(match[1], "base64").toString("utf8");
  expect(printer.match(/root\.GPOPThemes\s*=/g)).toHaveLength(1);
  const normalize = (value: string) => value.replaceAll("\r\n", "\n").trim();
  const embedded = printer.match(
    /<style id="gpop-workspace-designs">([\s\S]*?)<\/style>/,
  )![1];
  expect(
    normalize(embedded),
    "Run node scripts/sync-workspace-themes.mjs after changing the shared designs",
  ).toBe(
    normalize(
      readFileSync(
        new URL("../public/workspace-designs.css", import.meta.url),
        "utf8",
      ),
    ),
  );
  const start = printer.indexOf("<script>(function(root){") + 8;
  expect(
    normalize(printer.slice(start, printer.indexOf("</script>", start))),
  ).toBe(
    normalize(
      readFileSync(
        new URL("../public/workspace-themes.js", import.meta.url),
        "utf8",
      ),
    ),
  );
});
