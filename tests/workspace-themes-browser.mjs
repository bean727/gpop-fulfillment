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
  await page.goto("http://127.0.0.1:5191/tests/workspace-designs-browser.html");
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
  const structureSignatures = new Set();
  for (const name of [
    "GPOP Original",
    "Cyber City",
    "Deep Space",
    "Emerald Club",
    "Solar Flare",
    "Rose Quartz",
    "Carbon Studio",
    "Dr. Green Thumb",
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
      for (const width of [320, 390, 820, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        if (
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          )
        )
          throw Error(name + " " + mode + " overflows at " + width);
      }
      if (mode === "dark")
        structureSignatures.add(
          await page.evaluate(() => {
            const card = getComputedStyle(document.querySelector(".stat")),
              button = getComputedStyle(
                document.querySelector(".button-row .primary"),
              ),
              heading = getComputedStyle(document.querySelector("h1"));
            return JSON.stringify([
              card.borderRadius,
              card.boxShadow,
              button.borderRadius,
              heading.fontFamily,
              heading.fontStyle,
              getComputedStyle(document.querySelector(".stats")).gap,
            ]);
          }),
        );
      if (
        !(await page
          .getByRole("button", { name: new RegExp(name) })
          .getAttribute("aria-pressed"))
      )
        throw Error("Missing selection state");
    }
  }
  if (structureSignatures.size !== 8)
    throw Error("Themes do not have distinct structural designs");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /Cyber City/ }).click();
  await fs.mkdir(".local-checks", { recursive: true });
  await page.screenshot({
    path: ".local-checks/workspace-themes-mobile.png",
    fullPage: true,
  });
  for (const name of [
    "Cyber City",
    "Emerald Club",
    "Solar Flare",
    "Carbon Studio",
  ]) {
    await page.getByRole("button", { name: new RegExp(name) }).click();
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({
      path:
        ".local-checks/design-" +
        name.replaceAll(" ", "-").toLowerCase() +
        ".png",
    });
  }
  await page.getByRole("button", { name: /Cyber City/ }).click();
  const other = await page.context().newPage();
  await other.goto(
    "http://127.0.0.1:5191/tests/workspace-designs-browser.html",
  );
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
  await printer.locator(".item input[type=checkbox]").first().check();
  await printer.locator(".preview-area .sheet").first().waitFor();
  const sheetMetrics = () =>
    printer.evaluate(() => {
      const element = document.querySelector(".preview-area .sheet"),
        style = getComputedStyle(element);
      return [
        style.width,
        style.height,
        style.fontFamily,
        style.color,
        style.padding,
        document.querySelector(".strip-name")?.textContent,
      ];
    });
  const originalSheet = await sheetMetrics();
  // Physical units can round by hundredths of a pixel between screen and print.
  const sameSheet = (actual) =>
    [0, 1, 4].every(
      (i) =>
        Math.abs(parseFloat(actual[i]) - parseFloat(originalSheet[i])) < 0.05,
    ) && [2, 3, 5].every((i) => actual[i] === originalSheet[i]);
  for (const skin of [
    "classic",
    "cyber",
    "ocean",
    "forest",
    "solar",
    "rose",
    "mono",
    "greenthumb",
  ]) {
    await tools.evaluate(
      (skin) =>
        window.postMessage(
          { type: "gpop:theme", theme: "dark", skin },
          location.origin,
        ),
      skin,
    );
    await printer.waitForFunction(
      (skin) => document.documentElement.dataset.skin === skin,
      skin,
    );
    if (
      skin !== "classic" &&
      !(await printer.evaluate(() => {
        const normalize = (value) =>
          value.replace(/["']/g, "").replace(/\s+/g, " ").trim();
        const expected = getComputedStyle(
          document.documentElement,
        ).getPropertyValue("--design-font");
        return (
          !!expected &&
          normalize(getComputedStyle(document.body).fontFamily) ===
            normalize(expected)
        );
      }))
    )
      throw Error(skin + " printer typography did not apply");
    if (!sameSheet(await sheetMetrics()))
      throw Error(skin + " changed label preview geometry or font");
  }
  await tools.evaluate(() =>
    window.postMessage(
      {
        type: "gpop:theme",
        theme: "dark",
        skin: "greenthumb",
        comfort: { simpleVisuals: true, highContrast: true },
      },
      location.origin,
    ),
  );
  await printer.waitForFunction(
    () =>
      document.documentElement.dataset.simpleVisuals === "true" &&
      document.documentElement.dataset.highContrast === "true",
  );
  await tools.emulateMedia({ media: "print" });
  if (!sameSheet(await sheetMetrics()))
    throw Error(
      "Optional visual preferences changed printed labels " +
        JSON.stringify({ originalSheet, actual: await sheetMetrics() }),
    );
  await tools.emulateMedia({ media: "screen" });
  if (errors.length) throw Error(errors.join("\n"));
  console.log(
    JSON.stringify({
      themes: 8,
      modes: 2,
      mobileOverflow: false,
      persistence: true,
      crossTab: true,
      tools: true,
      printer: true,
      distinctDesigns: structureSignatures.size,
      unchangedLabels: true,
    }),
  );
} finally {
  await browser.close();
  await server.close();
}
