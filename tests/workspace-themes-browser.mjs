import fs from "node:fs/promises";
const { chromium } = await import(
  process.env.GPOP_PLAYWRIGHT_MODULE || "playwright"
);
const { createServer } =
  await import("../node_modules/vite/dist/node/index.js");
const server = await createServer({
  server: { host: "127.0.0.1", port: 5191, strictPort: true },
});
await server.listen();
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:5191/tests/workspace-themes-browser.html");
  await page.getByRole("button", { name: /Cyber City/ }).click();
  await page.getByRole("combobox", { name: "Color mode" }).selectOption("dark");
  await page.waitForFunction(
    () =>
      document.documentElement.dataset.skin === "cyber" &&
      document.documentElement.dataset.theme === "dark",
  );
  await page.reload();
  await page.waitForFunction(
    () =>
      document.documentElement.dataset.skin === "cyber" &&
      document.documentElement.dataset.theme === "dark",
  );
  for (const name of [
    "GPOP Original",
    "Cyber City",
    "Deep Space",
    "Emerald Club",
    "Solar Flare",
    "Rose Quartz",
    "Carbon Studio",
  ]) {
    await page.getByRole("button", { name: new RegExp(name) }).click();
    for (const mode of ["light", "dark"]) {
      await page
        .getByRole("combobox", { name: "Color mode" })
        .selectOption(mode);
      await page.waitForFunction(
        (mode) => document.documentElement.dataset.theme === mode,
        mode,
      );
      if (
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )
      )
        throw Error(name + " overflows on mobile");
      if (
        !(await page
          .getByRole("button", { name: new RegExp(name) })
          .getAttribute("aria-pressed"))
      )
        throw Error("Missing selection state");
    }
  }
  await page.getByRole("button", { name: /Cyber City/ }).click();
  await fs.mkdir(".local-checks", { recursive: true });
  await page.screenshot({
    path: ".local-checks/workspace-themes-mobile.png",
    fullPage: true,
  });
  const other = await page.context().newPage();
  await other.goto("http://127.0.0.1:5191/tests/workspace-themes-browser.html");
  await other.getByRole("button", { name: /Emerald Club/ }).click();
  await page.waitForFunction(
    () => document.documentElement.dataset.skin === "forest",
  );
  const tools = await browser.newPage();
  await tools.goto("http://127.0.0.1:5191/depop-tools/index.html?theme=dark");
  await tools.waitForFunction(() => !!globalThis.GPOPThemes);
  await tools.evaluate(() =>
    window.postMessage(
      { type: "gpop:theme", theme: "dark", skin: "cyber" },
      location.origin,
    ),
  );
  await tools.waitForFunction(
    () => document.documentElement.dataset.skin === "cyber",
  );
  await tools.getByRole("tab", { name: "Box Label Printer" }).click();
  await tools
    .frameLocator("#box-printer")
    .locator('html[data-skin="cyber"]')
    .waitFor();
  const printer = await (
    await tools.locator("#box-printer").elementHandle()
  ).contentFrame();
  if (!printer) throw Error("No printer frame");
  await printer.waitForFunction(
    () => document.documentElement.dataset.skin === "cyber",
  );
  await tools.emulateMedia({ media: "print" });
  if (
    (await printer.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue("--ink")
        .trim(),
    )) !== "#000"
  )
    throw Error("Print ink was changed by theme");
  await tools.emulateMedia({ media: "screen" });
  const skin = await printer.evaluate(
    () => document.documentElement.dataset.skin,
  );
  if (skin !== "cyber") throw Error("Printer did not receive palette");
  if (errors.length) throw Error(errors.join("\n"));
  console.log(
    JSON.stringify({
      themes: 7,
      modes: 2,
      mobileOverflow: false,
      persistence: true,
      crossTab: true,
      tools: true,
      printer: true,
    }),
  );
} finally {
  await browser.close();
  await server.close();
}
