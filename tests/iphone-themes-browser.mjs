import fs from "node:fs/promises";
const { webkit } = await import(
  process.env.GPOP_PLAYWRIGHT_MODULE || "playwright"
);
const { createServer } =
  await import("../node_modules/vite/dist/node/index.js");
const server = await createServer({
  server: { host: "127.0.0.1", port: 5191, strictPort: true },
});
await server.listen();
const browser = await webkit.launch({ headless: true });
const failures = [];
let checks = 0;
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => failures.push("Page: " + e.message));
  await page.goto("http://127.0.0.1:5191/tests/iphone-layout-browser.html");
  await page.getByRole("button", { name: /GPOP Original/ }).waitFor();
  const themes = await page.evaluate(() =>
    globalThis.GPOPThemes.themes.map(({ id, name }) => ({ id, name })),
  );
  for (const { id, name } of themes) {
    await page.getByRole("button", { name: new RegExp(name) }).click();
    for (const mode of ["light", "dark"]) {
      await page
        .getByRole("combobox", { name: "Color mode" })
        .selectOption(mode);
      await page.waitForFunction(
        ({ id, mode }) =>
          document.documentElement.dataset.skin === id &&
          document.documentElement.dataset.theme === mode,
        { id, mode },
      );
      for (const { width, height } of [
        { width: 320, height: 568 },
        { width: 375, height: 667 },
        { width: 390, height: 844 },
        { width: 430, height: 932 },
        { width: 844, height: 390 },
      ]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => scrollTo(0, 0));
        const issues = await page.evaluate(() => {
          const issues = [];
          const visible = (e) => {
            const r = e.getBoundingClientRect(),
              s = getComputedStyle(e);
            return (
              r.width > 0 &&
              r.height > 0 &&
              s.display !== "none" &&
              s.visibility !== "hidden"
            );
          };
          if (document.documentElement.scrollWidth > innerWidth + 1)
            issues.push("page overflow");
          if (!matchMedia(window.phoneQuery).matches)
            issues.push("phone layout not active");
          const nav = document.querySelector(".mobile-tabs");
          if (!visible(nav)) issues.push("bottom navigation hidden");
          if (
            getComputedStyle(document.querySelector(".sidebar")).display !==
            "none"
          )
            issues.push("desktop sidebar occupies phone space");
          for (const b of document.querySelectorAll("button")) {
            if (!visible(b)) continue;
            const r = b.getBoundingClientRect(),
              s = getComputedStyle(b),
              label =
                b.getAttribute("aria-label") ||
                b.textContent.trim().slice(0, 35);
            if (r.height < 43.9 || r.width < 43.9)
              issues.push(
                label + " small tap target " + r.width + "x" + r.height,
              );
            if (
              b.textContent.trim() &&
              !b.closest(".mobile-tabs") &&
              parseFloat(s.fontSize) < 14
            )
              issues.push(label + " small button text");
          }
          for (const label of document.querySelectorAll(".mobile-tab-label")) {
            const r = label.getBoundingClientRect(),
              b = label.closest("button").getBoundingClientRect();
            if (parseFloat(getComputedStyle(label).fontSize) < 12)
              issues.push("small tab label");
            if (Math.abs(r.x + r.width / 2 - (b.x + b.width / 2)) > 1)
              issues.push("uncentered tab");
            if (
              label.scrollHeight > label.clientHeight + 1 ||
              label.scrollWidth > label.clientWidth + 1
            )
              issues.push("clipped tab " + label.textContent);
          }
          for (const e of document.querySelectorAll(
            "input:not([type=checkbox]),select,textarea",
          ))
            if (visible(e) && parseFloat(getComputedStyle(e).fontSize) < 16)
              issues.push("small form text");
          const rgb = (value) => {
            const a = value.match(/[\d.]+/g)?.map(Number);
            return a && a.length >= 3 ? a : null;
          };
          const l = (c) => {
            const x = c.slice(0, 3).map((x) => {
              x /= 255;
              return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
            });
            return x[0] * 0.2126 + x[1] * 0.7152 + x[2] * 0.0722;
          };
          for (const b of document.querySelectorAll("button")) {
            if (!visible(b) || !b.textContent.trim()) continue;
            const text = rgb(getComputedStyle(b).color);
            let el = b,
              bg;
            while (el) {
              const c = rgb(getComputedStyle(el).backgroundColor);
              if (c && (c.length === 3 || c[3] > 0.99)) {
                bg = c;
                break;
              }
              el = el.parentElement;
            }
            if (text && bg) {
              const a = l(text),
                c = l(bg),
                ratio = (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
              if (ratio < 4.5)
                issues.push(
                  "low contrast " +
                    b.textContent.trim().slice(0, 25) +
                    " " +
                    ratio.toFixed(2),
                );
            }
          }
          return issues;
        });
        checks++;
        if (issues.length)
          failures.push(
            name + " " + mode + " " + width + ": " + issues.join("; "),
          );
      }
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /Dr. Green Thumb/ }).click();
  await page.getByRole("combobox", { name: "Color mode" }).selectOption("dark");
  await page.evaluate(() => scrollTo(0, 0));
  if (
    await page.evaluate(() =>
      /Georgia|Cooper|monospace/i.test(
        getComputedStyle(document.querySelector("h1")).fontFamily,
      ),
    )
  )
    failures.push("Green Thumb did not use the regular font");
  await fs.mkdir(".local-checks", { recursive: true });
  await page.screenshot({ path: ".local-checks/iphone-green-thumb.png" });
  await page
    .getByRole("button", { name: "Open navigation", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Close navigation", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Review selected orders", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Review order" });
  await dialog.waitFor();
  await page.getByRole("button", { name: "Close review", exact: true }).click();
  await page.evaluate(
    () => (document.documentElement.dataset.textSize = "larger"),
  );
  if (
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth + 1,
    )
  )
    failures.push("Larger text overflow");
  await page.evaluate(
    () => (document.documentElement.dataset.keyboardOpen = "true"),
  );
  if (await page.locator(".mobile-tabs").isVisible())
    failures.push("Navigation remains over keyboard");
  await page.evaluate(
    () => (document.documentElement.dataset.keyboardOpen = "false"),
  );
  const tools = await context.newPage();
  await tools.goto("http://127.0.0.1:5191/depop-tools/index.html?theme=dark");
  await tools.waitForFunction(() => !!globalThis.GPOPThemes);
  await tools.getByRole("tab", { name: "Box Label Printer" }).click();
  const printer = await (
    await tools.locator("#box-printer").elementHandle()
  ).contentFrame();
  await printer.waitForFunction(() => !!globalThis.GPOPThemes);
  let toolChecks = 0;
  for (const { id, name } of themes)
    for (const mode of ["light", "dark"])
      for (const size of [
        { width: 390, height: 844 },
        { width: 844, height: 390 },
      ]) {
        await tools.setViewportSize(size);
        await tools.evaluate(
          ({ id, mode }) =>
            window.postMessage(
              { type: "gpop:theme", theme: mode, skin: id },
              location.origin,
            ),
          { id, mode },
        );
        await printer.waitForFunction(
          ({ id, mode }) =>
            document.documentElement.dataset.skin === id &&
            document.documentElement.dataset.theme === mode,
          { id, mode },
        );
        const issues = await printer.evaluate(() => {
          const issues = [];
          if (document.documentElement.scrollWidth > innerWidth + 1)
            issues.push("page overflow");
          for (const e of document.querySelectorAll("button")) {
            const r = e.getBoundingClientRect(),
              s = getComputedStyle(e);
            if (!r.width || !r.height || s.visibility === "hidden") continue;
            const name = e.getAttribute("aria-label") || e.textContent.trim();
            if (r.width < 43.9 || r.height < 43.9)
              issues.push(name + " small target");
            if (e.textContent.trim() && parseFloat(s.fontSize) < 14)
              issues.push(name + " small text");
          }
          return issues;
        });
        toolChecks++;
        if (issues.length)
          failures.push(
            "Printer " +
              name +
              " " +
              mode +
              " " +
              size.width +
              ": " +
              issues.join("; "),
          );
      }
  console.log(
    JSON.stringify(
      {
        engine: "WebKit",
        themes: themes.length,
        themeModeViewportChecks: checks,
        toolChecks,
        failures,
      },
      null,
      2,
    ),
  );
  if (failures.length) throw Error("iPhone checks failed");
} finally {
  await browser.close();
  await server.close();
}
