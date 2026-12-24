import path from "node:path";
import fs from "node:fs/promises";
const { webkit } = await import(
  process.env.GPOP_PLAYWRIGHT_MODULE || "playwright"
);
const { createServer } =
  await import("../node_modules/vite/dist/node/index.js");
const mock = `export const configured=true,needsPasswordFlow=false,invitationFunction='isolated';export const authPersistence={choose(){},remembered(){return true;}};
const admin='10000000-0000-0000-0000-000000000001',seller='10000000-0000-0000-0000-000000000002';window.fixtureAccount=admin;window.mutations=[];
const session=()=>({access_token:'fake-access-'+window.fixtureAccount,refresh_token:'fake-refresh',expires_at:9999999999,user:{id:window.fixtureAccount,email:'fixture@example.test',user_metadata:{}}});
export const db={auth:{onAuthStateChange(callback){window.fixtureSignIn=id=>{window.fixtureAccount=id;callback('SIGNED_IN',session());};return{data:{subscription:{unsubscribe(){}}}};},async getSession(){return{data:{session:session()},error:null};}},async rpc(name){if(name!=='account_access_capabilities')window.mutations.push(name);return{data:{remove_sellers:true},error:null};},storage:{from(){return{async createSignedUrls(paths){return{data:paths.map(path=>({path,signedUrl:'/catalog-products/w40/photo-1.jpg'})),error:null};}};}}};
export async function command(action){if(action!=='workspace_capabilities')window.mutations.push(action);return{account_controls:false,auto_approval:false,data_retention:false,order_management:true,credit_request_management:true};}
const products=[{id:'chain',name:'John Pork Chain',category:'Necklaces and chains',description:'Fixture chain',created_at:'2026-11-01T00:00:00Z',archived:false},{id:'watch',name:'Silver Digital Watch',category:'Watches',description:'Fixture watch',created_at:'2026-11-02T00:00:00Z',archived:false},{id:'sold',name:'Sold out bracelet',category:'Bracelets',description:'Fixture bracelet',created_at:'2026-11-03T00:00:00Z',archived:false}];
const orders=[{id:'order-a',reference:'ADMIN-PRIVATE',seller_id:admin,marketplace:'Vinted',marketplace_order_id:'a',status:'pending_review',created_at:'2026-11-01T00:00:00Z',tracking:'',notes:'',deleted_at:null},{id:'order-s',reference:'SELLER-ONLY',seller_id:seller,marketplace:'Depop',marketplace_order_id:'s',status:'accepted',created_at:'2026-11-02T00:00:00Z',tracking:'',notes:'',deleted_at:null}];
export async function read(table){const id=window.fixtureAccount;return structuredClone(({products,product_catalog_codes:[{code:'N3',product_id:'chain'},{code:'W2',product_id:'watch'},{code:'B2',product_id:'sold'}],product_variants:products.map((p,i)=>({id:'v-'+p.id,product_id:p.id,name:'Standard',sku:'SKU-'+i,stock:i===2?0:20,committed:0,track_stock:i===2,wholesale_cents:499,resale_cents:999})),product_images:[{id:'image',product_id:'chain',path:'/catalog-products/w40/photo-1.jpg',position:0}],fulfillment_requests:id===admin?orders:orders.filter(o=>o.seller_id===id),fulfillment_items:[{id:'item-a',request_id:'order-a',product_id:'chain',variant_id:'v-chain',quantity:2,uncredited:true},{id:'item-s',request_id:'order-s',product_id:'watch',variant_id:'v-watch',quantity:1,uncredited:true}],profiles:[{id,name:id===admin?'Fixture Admin':'Fixture Seller',email:'fixture@example.test',role:id===admin?'admin':'seller',suspended:false,allow_uncredited_items:true}],settings:[{id:'settings',payment_instructions:'Fixture only'}]})[table]||[]);}
export async function signedLabel(){return'';}export async function upload(){throw Error('Uploads are outside this test');}`;
const server = await createServer({
  server: { host: "127.0.0.1", port: 5191, strictPort: true },
  plugins: [
    {
      name: "isolated-workspace-api",
      enforce: "pre",
      load(id) {
        if (path.normalize(id) === path.resolve("src/api.ts")) return mock;
      },
    },
  ],
});
await server.listen();
const browser = await webkit.launch({ headless: true });
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await context.addInitScript(() => {
    localStorage.setItem("gpop:comfort-v1", JSON.stringify({ lowData: true }));
    localStorage.setItem("gpop-workspace-theme", "greenthumb");
  });
  const page = await context.newPage();
  const errors = [];
  let photoRequests = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/catalog-products/w40/photo-1.jpg", async (route) => {
    photoRequests++;
    await route.continue();
  });
  await page.goto(
    "http://127.0.0.1:5191/tests/convenience-app-browser.html#Products",
  );
  await page
    .getByRole("button", { name: "View John Pork Chain details", exact: true })
    .waitFor();
  if (photoRequests) throw Error("Low-data catalog fetched a photo");
  await page.getByLabel("Search products", { exact: true }).fill("jhon");
  await page
    .getByText("Search helpers & availability", { exact: true })
    .click();
  await page.getByLabel("Include similar spellings", { exact: true }).check();
  await page
    .getByRole("button", { name: "View John Pork Chain details", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Save search", exact: true }).click();
  await page
    .getByRole("button", { name: "View John Pork Chain details", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "John Pork Chain", exact: true })
    .waitFor();
  await page.waitForFunction(
    () => document.querySelectorAll(".gallery img").length > 0,
  );
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.getByText("Recently viewed products", { exact: true }).click();
  await page
    .locator(".catalog-conveniences")
    .filter({ hasText: "Recently viewed products" })
    .getByRole("button", { name: /John Pork Chain/ })
    .waitFor();
  await page.getByLabel("Search products", { exact: true }).fill("N30");
  await page
    .getByText("No products match these filters", { exact: true })
    .waitFor();
  await page
    .getByRole("button", { name: "Clear product filters", exact: true })
    .click();
  await page.getByLabel("Available products only", { exact: true }).check();
  if (
    await page
      .getByRole("button", {
        name: "View Sold out bracelet details",
        exact: true,
      })
      .count()
  )
    throw Error("Availability filter failed");
  const go = async (route) => {
    await page.evaluate((route) => (location.hash = route), route);
    await page.locator(".page-heading h1").filter({ hasText: route }).waitFor();
  };
  await go("Fulfillment");
  await page.getByRole("button", { name: "Cards", exact: true }).click();
  await page
    .locator(".order-browse-card")
    .filter({ hasText: "ADMIN-PRIVATE" })
    .getByRole("button", { name: "Show items", exact: true })
    .click();
  await page
    .locator(".order-inline-items")
    .getByText(/John Pork Chain/)
    .waitFor();
  await page.getByText("Filter orders & saved views", { exact: true }).click();
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("accepted");
  await page
    .getByRole("button", { name: "Clear status filter", exact: true })
    .click();
  await page.getByRole("button", { name: "Table", exact: true }).click();
  await page.getByText("Visible columns", { exact: true }).click();
  await page.getByLabel("Marketplace", { exact: true }).uncheck();
  if (
    await page
      .getByRole("columnheader", { name: "Marketplace", exact: true })
      .count()
  )
    throw Error("Column preference failed");
  await go("Settings");
  await page
    .getByLabel("Show browsing shortcuts near my thumb", {
      exact: true,
    })
    .check();
  await page
    .getByRole("combobox", { name: "Thumb side", exact: true })
    .selectOption("left");
  await page
    .getByLabel("Simplify decorative backgrounds and shadows", { exact: true })
    .check();
  await page
    .getByLabel("Use stronger text and border contrast", { exact: true })
    .check();
  await page
    .locator(".reachable-actions")
    .getByRole("button", { name: "Search", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Search workspace", exact: true })
    .getByRole("searchbox")
    .fill("ADMIN-PRIVATE");
  await page
    .locator(".workspace-search")
    .getByRole("button", { name: /ADMIN-PRIVATE/ })
    .waitFor();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.getByText("Use a navigation preset", { exact: true }).click();
  await page.getByRole("button", { name: "Packing", exact: true }).click();
  if ((await page.locator(".mobile-tabs button").count()) !== 5)
    throw Error("Preset did not apply");
  await page.evaluate(() =>
    window.fixtureSignIn("10000000-0000-0000-0000-000000000002"),
  );
  await page.waitForFunction(
    () =>
      location.hash === "#Dashboard" &&
      document.body.textContent.includes("Seller workspace"),
  );
  if (
    await page.evaluate(
      () =>
        getComputedStyle(document.querySelector(".welcome"), "::after")
          .display !== "none" ||
        getComputedStyle(document.body).backgroundImage !== "none",
    )
  )
    throw Error("Simpler visuals did not remove decoration");
  await page
    .locator(".reachable-actions")
    .getByRole("button", { name: "Search", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Search workspace", exact: true })
    .getByRole("searchbox")
    .fill("ADMIN-PRIVATE");
  await page.getByText(/No matches in the loaded workspace/).waitFor();
  await page
    .getByRole("dialog", { name: "Search workspace", exact: true })
    .getByRole("searchbox")
    .fill("");
  if (
    await page
      .locator(".workspace-search")
      .getByRole("button", { name: "Fulfillment", exact: true })
      .count()
  )
    throw Error("Admin route leaked");
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await go("My Orders");
  await page
    .getByRole("columnheader", { name: "Marketplace", exact: true })
    .waitFor();
  if (await page.getByText("ADMIN-PRIVATE", { exact: true }).count())
    throw Error("Private admin order leaked into seller view");
  await go("Browse Products");
  if (await page.getByText("Recently viewed products", { exact: true }).count())
    throw Error("Another account viewed-product history leaked");
  if (await page.evaluate(() => window.mutations.length))
    throw Error("A convenience performed a server mutation");
  if (
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  )
    throw Error("Phone layout overflow");
  if (errors.length) throw Error(errors.join("\n"));
  await fs.mkdir(".local-checks", { recursive: true });
  await page.screenshot({
    path: ".local-checks/convenience-phone.png",
    fullPage: true,
  });
  console.log(
    JSON.stringify({
      engine: "WebKit",
      search: true,
      exactCodes: true,
      recentProducts: true,
      lowData: true,
      orderCards: true,
      columns: true,
      filterChips: true,
      comfort: true,
      presets: true,
      accountIsolation: true,
      mutations: 0,
    }),
  );
} finally {
  await browser.close();
  await server.close();
}
