/* global Buffer, fetch, AbortSignal, document, innerWidth, window, navigator, caches, getComputedStyle */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import console from "node:console";
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { once } from "node:events";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { createServer as httpServer, request as httpRequest } from "node:http";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import process from "node:process";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath, URL } from "node:url";
import {
  previewKey,
  previewPassword,
  startPreviewDatabase,
} from "../supabase/tests/mydiary-preview.mjs";

const [pglite, playwright, output, mode] = process.argv.slice(2);
assert(
  [pglite, playwright, output].every((path) => path && isAbsolute(path)),
  "Pass absolute paths for installed PGlite, installed Playwright, and screenshot output",
);
const { chromium } = createRequire(join(playwright, "package.json"))(
  "playwright",
);
const root = fileURLToPath(new URL("../", import.meta.url));
const buildDir = await mkdtemp(join(tmpdir(), "mydiary-browser-"));
let server, browser, fixture, front;
const hosted = mode === "--hosted-routes";
const fixtureSite = "https://notebook.fixture.invalid";
const fixtureProject = "https://abcdefghijklmnopqrst.supabase.co";
const fixtureSiteId = "10000000-0000-4000-8000-000000000001";

function start(args, env, stdio = "inherit") {
  return spawn(
    process.execPath,
    [join(root, "node_modules", "next", "dist", "bin", "next"), ...args],
    { cwd: buildDir, env, stdio },
  );
}

async function getPort() {
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const value = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  return value;
}

async function buildAndStart() {
  const include = [
    "app",
    "public",
    "package.json",
    "package-lock.json",
    "tsconfig.json",
    "next.config.mjs",
    "postcss.config.mjs",
    "proxy.ts",
  ];
  for (const item of include)
    await cp(join(root, item), join(buildDir, item), { recursive: true });
  await symlink(
    join(root, "node_modules"),
    join(buildDir, "node_modules"),
    "dir",
  );
  // Use an allowlist and an empty build directory. Never load the checkout's .env.local.
  const env = Object.fromEntries(
    ["PATH", "HOME", "TMPDIR", "LANG", "USER"]
      .filter((key) => process.env[key])
      .map((key) => [key, process.env[key]]),
  );
  Object.assign(env, {
    NEXT_TELEMETRY_DISABLED: "1",
    MYDIARY_PREVIEW: "1",
    NEXT_PUBLIC_SUPABASE_URL: fixture.url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: previewKey,
  });
  if (hosted) {
    // Keep a real hosted-style URL in the app, while forcing every provider call
    // to the disposable loopback Auth/Data fixture before it reaches the network.
    const hook = join(buildDir, "fixture-fetch.cjs");
    await writeFile(
      hook,
      [
        "const forward = globalThis.fetch;",
        "globalThis.fetch = (input, init) => {",
        "  const req = new Request(input, init);",
        "  const url = new URL(req.url);",
        "  if (url.origin === " + JSON.stringify(fixtureProject) + ") {",
        "    return forward(new Request(" +
          JSON.stringify(fixture.url) +
          " + url.pathname + url.search, req));",
        "  }",
        '  if (url.hostname !== "127.0.0.1") throw new Error("Non-fixture network request");',
        "  return forward(req);",
        "};",
      ].join("\n"),
    );
    delete env.MYDIARY_PREVIEW;
    Object.assign(env, {
      NETLIFY: "true",
      CONTEXT: "production",
      MYDIARY_HOSTED: "1",
      MYDIARY_HOSTED_SITE_URL: fixtureSite,
      MYDIARY_HOSTED_SUPABASE_URL: fixtureProject,
      MYDIARY_HOSTED_NETLIFY_SITE_ID: fixtureSiteId,
      SHOP_APP_URL: fixtureSite,
      URL: fixtureSite,
      SITE_ID: fixtureSiteId,
      NEXT_PUBLIC_SUPABASE_URL: fixtureProject,
      NODE_OPTIONS: "--require=" + hook,
    });
  }
  const build = start(["build", "--webpack"], env);
  const [exit] = await once(build, "exit");
  assert.equal(exit, 0);
  const port = await getPort();
  const base = "http://127.0.0.1:" + port;
  server = start(
    ["start", "--hostname", "127.0.0.1", "--port", String(port)],
    env,
    "inherit",
  );
  for (let i = 0; i < 70 && server.exitCode === null; i++) {
    try {
      if (
        (await fetch(base + "/sign-in", { signal: AbortSignal.timeout(800) }))
          .ok
      )
        return base;
    } catch {
      /* startup */
    }
    await setTimeout(150);
  }
  throw new Error("Isolated Next server did not start");
}

function heading(page, name) {
  return page.getByRole("heading", { name, exact: true });
}
function rateOf(page, name, unit) {
  return page
    .locator("a.md-rate, button.md-rate")
    .and(
      page.getByLabel(
        new RegExp("(?:Edit|Add) rate for " + name + ", " + unit, "i"),
      ),
    );
}
async function screenshot(page, name) {
  const folder =
    mode === "--phase04" && !name.startsWith("phase04-")
      ? join(output, "phase03-regression")
      : output;
  await mkdir(folder, { recursive: true });
  await page.screenshot({
    path: join(folder, name.replace(/^phase04-/, "") + ".png"),
    animations: "disabled",
  });
}
async function status(page, text) {
  try {
    await page.getByRole("status").filter({ hasText: text }).waitFor();
  } catch (error) {
    console.error(
      "Expected feedback",
      text,
      "at",
      new URL(page.url()).pathname,
      "alerts",
      await page.getByRole("alert").allTextContents(),
      "invalid fields",
      await page
        .locator(".md-form :invalid")
        .evaluateAll((fields) => fields.map((field) => field.name)),
    );
    throw error;
  }
}
async function noOverflow(page) {
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
}

async function dailyRateFields(page) {
  assert.equal(
    await page.locator('input[type="date"], select[name="mode"]').count(),
    0,
  );
}

async function addSpoofedDate(page) {
  await page.locator(".md-form").evaluate((form) => {
    form.addEventListener("formdata", (event) => {
      event.formData.set("date", "2000-01-01");
    });
  });
}

async function purchaseHistory(name) {
  return (
    await fixture.db.query(
      `select p.id, p.kind, p.replaces_id, p.purchase_date::text as date,
         p.purchase_date = (p.recorded_at at time zone 'Asia/Kolkata')::date as shop_today,
         p.mode, p.amount::text, p.mrp::text, p.discount::text
       from public.diary_purchases p join public.diary_entries e on e.id=p.entry_id
       where e.display_name=$1 order by p.id`,
      [name],
    )
  ).rows;
}

async function rowAppearance(row) {
  return row.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      classes: element.className,
      background: style.backgroundColor,
      columns: style.gridTemplateColumns,
      text: element.innerText,
      targets: Array.from(element.querySelectorAll("a, button"), (target) => [
        target.className,
        target.getAttribute("aria-label"),
      ]),
    };
  });
}

async function signIn(page, base, name) {
  await page.goto(base + "/sign-in");
  await page.locator('input[type="email"]').fill(name + "@fixture.invalid");
  await page.locator('input[type="password"]').fill(previewPassword);
  await page.locator('main button[type="submit"]').click();
  await page.waitForURL("**/mydiary/home*");
  await heading(page, "Home").waitFor();
}

async function exercise(base) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    timezoneId: "Pacific/Honolulu",
    serviceWorkers: "block",
  });
  await context.route("**/*", (route) => {
    const origin = new URL(route.request().url()).origin;
    return origin === base || origin === fixture.url
      ? route.continue()
      : route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const signedOut = await fetch(base + "/mydiary", { redirect: "manual" });
  assert.equal(signedOut.status, 307);
  assert.match(signedOut.headers.get("location"), /sign-in/);
  assert.equal(
    (await fetch(base + "/products", { redirect: "manual" })).status,
    307,
  );
  assert.equal((await fetch(base + "/api/diary-snapshot")).status, 401);
  await signIn(page, base, "owner");
  const notebookPage = await page.goto(base + "/mydiary");
  console.log(
    "Signed-in notebook response",
    notebookPage?.status(),
    new URL(page.url()).pathname,
    await page.getByRole("heading", { level: 1 }).allTextContents(),
  );
  await heading(page, "All Products").waitFor();
  assert.match(
    (await fetch(base + "/mydiary", { redirect: "manual" })).headers.get(
      "cache-control",
    ),
    /no-store/,
  );
  assert.equal(
    await page.locator(".md-row").filter({ hasText: "Sarso Tel" }).count(),
    1,
  );
  assert.equal(
    await page.locator(".md-row").filter({ hasText: "Chini" }).count(),
    2,
  );
  assert.match(
    await page.locator(".md-row").filter({ hasText: "Haldi 50g" }).innerText(),
    /Date unknown/,
  );
  assert.match(
    await page.locator(".md-row").filter({ hasText: "Sooji" }).innerText(),
    /₹0/,
  );
  assert.match(
    await rateOf(page, "Haldi 100g", "packet").innerText(),
    /Add Rate/,
  );
  assert.equal(
    await page.getByRole("button", { name: /Remove Product/ }).count(),
    0,
  );
  await screenshot(page, "01-all-products");

  const oil = page.getByRole("link", {
    name: "Sarso Tel, 15 litre tin",
    exact: true,
  });
  const oilRow = page.locator(".md-row").filter({ has: oil });
  const approvedOilRow = await rowAppearance(oilRow);
  assert.deepEqual(
    approvedOilRow.targets.map(([className]) => className),
    ["md-name-link", "md-rate"],
  );
  for (const suffix of [
    "",
    "?place=general",
    "?place=rashan/" + fixture.folder,
    "?q=mustard",
  ]) {
    await page.goto(base + "/mydiary" + suffix);
    assert.deepEqual(await rowAppearance(oilRow), approvedOilRow);
    await oil.tap();
    await heading(page, "Sarso Tel").waitFor();
    assert.equal(new URL(page.url()).pathname, "/mydiary/" + fixture.ids.oil);
    await page.goto(base + "/mydiary" + suffix);
    await rateOf(page, "Sarso Tel", "15 litre tin").tap();
    await page
      .getByRole("textbox", {
        name: "Purchase rate for Sarso Tel, 15 litre tin",
      })
      .waitFor();
    assert.equal(new URL(page.url()).pathname, "/mydiary");
    assert.equal(
      await page
        .getByRole("button", { name: "Save Changes", exact: false })
        .count(),
      0,
    );
  }
  await page.goto(base + "/mydiary");

  await page.getByText("Browse categories", { exact: true }).click();
  await page.getByRole("link", { name: "Rashan", exact: true }).click();
  await heading(page, "Rashan").waitFor();
  await screenshot(page, "02-category-list");
  await page.getByRole("link", { name: "Oil & Refine", exact: true }).click();
  await heading(page, "Oil & Refine").waitFor();
  assert.equal(await page.locator(".md-row").count(), 1);
  await page.getByRole("link", { name: "Add Product", exact: true }).click();
  await heading(page, "Add Product").waitFor();
  await page.getByText("Rashan / Oil & Refine", { exact: true }).waitFor();
  assert.equal(await page.getByLabel("Category or Subcategory").count(), 0);
  await page.getByRole("button", { name: "Change", exact: true }).click();
  assert.equal(
    await page.getByLabel("Category or Subcategory").inputValue(),
    "rashan/" + fixture.folder,
  );
  await page.getByRole("button", { name: "Change", exact: true }).click();
  assert(
    (await page.locator("#mydiary-units option").allTextContents()).length > 0,
  );
  await dailyRateFields(page);
  assert.equal(await page.getByLabel("MRP", { exact: true }).count(), 0);
  await screenshot(page, "03-add-product");
  await page.getByLabel("Product Name").fill("Fixture New Besan");
  await page.getByLabel("Unit", { exact: true }).fill("26 kg sack");
  assert.equal(
    await page.getByText("Additional categories", { exact: true }).count(),
    0,
  );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Product added.");
  assert.match(
    await rateOf(page, "Fixture New Besan", "26 kg sack").innerText(),
    /Add Rate/,
  );
  assert.deepEqual(await purchaseHistory("Fixture New Besan"), []);
  await page.goto(base + "/mydiary/new?place=rashan");
  await page.getByText("Rashan", { exact: true }).waitFor();
  await page.getByLabel("Product Name").fill("Fixture Direct Rice");
  await page.getByLabel("Unit", { exact: true }).fill("kg");
  await page.getByLabel(/Purchase Rate/).fill("52.75");
  await screenshot(page, "03-add-product");
  await addSpoofedDate(page);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Product added.");
  const [newDirect] = await purchaseHistory("Fixture Direct Rice");
  assert.equal(newDirect.shop_today, true);
  assert.equal(newDirect.mode, "direct");
  assert.equal(newDirect.amount, "52.75");
  await page.getByLabel("Search all products").fill("haldi 100");
  await heading(page, "Search results").waitFor();
  assert.equal(await page.locator(".md-row").count(), 1);
  assert.match(await page.locator(".md-row").innerText(), /Haldi 100g/);
  await page.goto(base + "/mydiary?q=mustard+15+litre");
  assert.match(await page.locator(".md-row").innerText(), /Sarso Tel/);
  const duplicates = ["₹38", "₹33", "Add Rate"];
  await page.goto(base + "/mydiary?q=Fixture+Twin");
  assert.deepEqual(
    await page.locator(".md-row .md-rate").allTextContents(),
    duplicates,
  );
  assert.equal(await page.locator(".md-row .md-name-link").count(), 3);
  await page
    .getByRole("button", {
      name: "Edit rate for Fixture Twin, packet, ₹33",
      exact: true,
    })
    .tap();
  await page
    .getByRole("textbox", { name: "Purchase rate for Fixture Twin, packet" })
    .fill("41");
  await page
    .getByRole("button", { name: "Save Changes (1)", exact: true })
    .click();
  await status(page, "Changes saved.");
  await page
    .getByRole("button", {
      name: "Edit rate for Fixture Twin, packet, ₹41",
      exact: true,
    })
    .waitFor();
  assert.deepEqual(await page.locator(".md-row .md-rate").allTextContents(), [
    "₹41",
    "₹38",
    "Add Rate",
  ]);

  const list = base + "/mydiary?q=chini";
  await page.goto(list);
  const bag = rateOf(page, "Chini", "50 kg bag");
  const kg = rateOf(page, "Chini", "kg");
  const bagAmount = page.getByRole("textbox", {
    name: "Purchase rate for Chini, 50 kg bag",
  });
  const kgAmount = page.getByRole("textbox", {
    name: "Purchase rate for Chini, kg",
  });
  await bag.tap();
  assert.equal(
    await bagAmount.evaluate(
      (field) =>
        document.activeElement === field &&
        field.selectionStart === 0 &&
        field.selectionEnd === field.value.length &&
        field.inputMode === "decimal",
    ),
    true,
  );
  const stalePage = await context.newPage();
  await stalePage.goto(list);
  await rateOf(stalePage, "Chini", "kg").tap();
  await stalePage
    .getByRole("textbox", { name: "Purchase rate for Chini, kg" })
    .fill("75");
  await rateOf(stalePage, "Chini", "50 kg bag").tap();
  await stalePage
    .getByRole("textbox", { name: "Purchase rate for Chini, 50 kg bag" })
    .fill("2500");
  await bagAmount.fill("2475");
  await kg.tap();
  await kgAmount.fill("51");
  await screenshot(page, "04-inline-rate-batch");
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await heading(page, "Settings").waitFor();
  await page
    .getByRole("button", { name: "Save Changes (2)", exact: true })
    .waitFor();
  await page.goBack();
  await page.waitForURL("**/mydiary?q=chini");
  await kg.tap();
  assert.equal(await kgAmount.inputValue(), "51");

  await page.getByLabel("Search all products").fill("masala");
  await heading(page, "Search results").waitFor();
  await page
    .getByRole("button", { name: "Save Changes (2)", exact: true })
    .waitFor();
  await page
    .getByRole("button", { name: /Edit MRP for Masala Mix, dozen/ })
    .tap();
  const mrpInput = page.getByRole("textbox", {
    name: "MRP for Masala Mix, dozen",
  });
  assert.equal(
    await mrpInput.evaluate((field) => document.activeElement === field),
    true,
  );
  await mrpInput.fill("invalid");
  await page
    .getByRole("button", { name: "Save Changes (3)", exact: true })
    .click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Check the amounts" })
    .waitFor();
  assert.equal(await mrpInput.inputValue(), "invalid");
  assert.equal((await purchaseHistory("Chini")).length, 2);
  await mrpInput.fill("550");
  await page
    .getByRole("button", { name: /Edit rate for Masala Mix, dozen, ₹440/ })
    .waitFor();
  await screenshot(page, "05-inline-mrp");
  fixture.failNextRateBatch();
  await page
    .getByRole("button", { name: "Save Changes (3)", exact: true })
    .click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Couldn’t confirm the save" })
    .waitFor();
  assert.equal(await mrpInput.inputValue(), "550");
  assert.equal((await purchaseHistory("Chini")).length, 2);
  await page
    .getByRole("button", { name: "Save Changes (3)", exact: true })
    .click();
  await status(page, "Changes saved.");
  await heading(page, "Search results").waitFor();
  assert.equal((await purchaseHistory("Masala Mix")).at(-1).shop_today, true);
  assert.equal(
    Number((await purchaseHistory("Masala Mix")).at(-1).amount),
    440,
  );
  const savedChini = await purchaseHistory("Chini");
  assert.equal(savedChini.length, 4);
  assert(savedChini.slice(-2).every((event) => event.shop_today));
  await stalePage
    .getByRole("button", { name: "Save Changes (2)", exact: true })
    .click();
  await stalePage
    .getByRole("alert")
    .filter({ hasText: "A product changed" })
    .waitFor();
  assert.deepEqual(await purchaseHistory("Chini"), savedChini);
  assert.equal(
    await stalePage
      .getByRole("textbox", { name: "Purchase rate for Chini, kg" })
      .inputValue(),
    "75",
  );
  await stalePage.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.equal(
    await stalePage
      .getByRole("button", { name: "Save Changes", exact: false })
      .count(),
    0,
  );
  await stalePage.close();

  await page.goto(list);
  await bag.tap();
  await bagAmount.fill("2400");
  await page
    .getByRole("button", { name: "Save Changes (1)", exact: true })
    .click();
  await status(page, "Changes saved.");
  await page
    .getByRole("link", { name: "Chini, 50 kg bag", exact: true })
    .click();
  const historyLink = page.getByRole("link", {
    name: "Purchase history",
    exact: true,
  });
  if (await historyLink.isVisible()) await historyLink.click();
  await page
    .getByRole("link", { name: "Correct", exact: true })
    .first()
    .click();
  await heading(page, "Correct Purchase").waitFor();
  await page.getByLabel("Purchase date").fill("2020-01-15");
  await page
    .getByLabel("Reason for correction")
    .fill("Fixture date correction");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Correction saved.");
  assert.match(await bag.innerText(), /₹2,475/);
  const correctedHistory = await purchaseHistory("Chini");
  assert.equal(correctedHistory.at(-1).date, "2020-01-15");
  assert.equal(correctedHistory.at(-1).replaces_id, correctedHistory.at(-2).id);
  assert.equal(correctedHistory.at(-1).amount, correctedHistory.at(-2).amount);
  await page.goto(base + "/mydiary/" + fixture.ids.chiniBag + "/edit");
  await page.getByLabel("Product Name").fill("Chini Sack Fixture");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Product updated.");
  assert.deepEqual(
    await purchaseHistory("Chini Sack Fixture"),
    correctedHistory.filter((event) => Number(event.amount) > 1000),
  );
  await page.goto(base + "/mydiary/" + fixture.ids.chiniBag + "/edit");
  await page.getByLabel("Product Name").fill("Chini");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Product updated.");

  const addMrp = base + "/mydiary/new?place=mrp/" + fixture.rakesh;
  await page.goto(addMrp);
  await page.getByLabel("Product Name").fill("Fixture Rakesh Special");
  await page.getByLabel("Unit", { exact: true }).fill("packet");
  await page.getByLabel("MRP", { exact: true }).fill("499.95");
  await page.getByLabel("Discount (%)").fill("12.5");
  await page.getByLabel("This is a confirmed Rakesh Masala product").check();
  await dailyRateFields(page);
  await page.locator("output").getByText("₹437.46", { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 1000 });
  await screenshot(page, "07-add-mrp-product");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Product added.");
  const [newMrp] = await purchaseHistory("Fixture Rakesh Special");
  assert.equal(newMrp.shop_today, true);
  assert.equal(newMrp.mode, "discount");
  assert.equal(Number(newMrp.mrp), 499.95);
  assert.equal(Number(newMrp.discount), 12.5);
  assert.equal(Number(newMrp.amount), 437.45625);
  await page.goto(base + "/mydiary?q=Fixture+Rakesh+Special");
  assert.match(
    await rateOf(page, "Fixture Rakesh Special", "packet").innerText(),
    /₹437\.46/,
  );
  await page.goto(base + "/mydiary/new?place=mrp");
  await page.getByLabel("Product Name").fill("Fixture MRP Rate Unknown");
  await page.getByLabel("Unit", { exact: true }).fill("packet");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Product added.");
  assert.deepEqual(await purchaseHistory("Fixture MRP Rate Unknown"), []);
  await page.goto(base + "/mydiary/new?place=mrp");
  await page.getByLabel("Product Name").fill("Fixture MRP With Direct Rate");
  await page.getByLabel("Unit", { exact: true }).fill("packet");
  await page.getByLabel(/Purchase Rate/).fill("31");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Product added.");
  const [directMrp] = await purchaseHistory("Fixture MRP With Direct Rate");
  assert.equal(directMrp.shop_today, true);
  assert.equal(directMrp.mode, "direct");
  assert.equal(directMrp.mrp, null);

  await page.goto(base + "/mydiary?q=Sample+Pack");
  const target = rateOf(page, "Sample Pack 14", "packet");
  await target.scrollIntoViewIfNeeded();
  const scroll = await page.evaluate(() => window.scrollY);
  assert(scroll > 200);
  await target.tap();
  await page
    .getByRole("textbox", { name: "Purchase rate for Sample Pack 14, packet" })
    .fill("73");
  await page
    .getByRole("button", { name: "Save Changes (1)", exact: true })
    .click();
  await status(page, "Changes saved.");
  await page.waitForFunction(
    (offset) => Math.abs(window.scrollY - offset) < 8,
    scroll,
  );
  assert.match(page.url(), /q=Sample\+Pack/);

  await page.goto(base + "/mydiary?q=Fixture+New+Besan");
  await page
    .getByRole("link", { name: "Fixture New Besan, 26 kg sack", exact: true })
    .click();
  await page.getByRole("link", { name: "Edit details", exact: true }).click();
  await heading(page, "Edit Product").waitFor();
  await page.getByLabel("Product Name").fill("Fixture New besan");
  await page.getByText("Additional categories", { exact: true }).click();
  await page.getByLabel("General Items", { exact: true }).check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Product updated.");
  await page
    .getByRole("link", { name: "Fixture New besan, 26 kg sack", exact: true })
    .click();
  assert.match(await page.locator(".md-assigned").innerText(), /General Items/);
  if (await historyLink.isVisible()) await historyLink.click();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Remove Product", exact: true })
    .click();
  await status(page, "Product removed");
  assert.equal(await page.locator(".md-row").count(), 0);
  assert.equal(
    (
      await fixture.db.query(
        "select count(*)::int as count from public.diary_entries where display_name='Fixture New besan' and archived_at is not null",
      )
    ).rows[0].count,
    1,
  );

  const staff = await browser.newContext({ serviceWorkers: "block" });
  const staffPage = await staff.newPage();
  await signIn(staffPage, base, "staff");
  await staffPage.goto(base + "/mydiary/" + fixture.ids.chiniKg);
  await heading(staffPage, "Chini").waitFor();
  assert.equal(
    await staffPage
      .getByRole("button", { name: "Remove Product", exact: true })
      .count(),
    0,
  );
  await staff.close();
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of [
      "/mydiary",
      "/mydiary?place=rashan",
      "/mydiary/new?place=rashan",
      "/mydiary/new?place=mrp",
      "/mydiary/" + fixture.ids.chiniBag,
    ]) {
      await page.goto(base + path);
      await page.locator(".md-main h1").waitFor();
      await noOverflow(page);
      assert.equal(
        await page
          .getByRole("searchbox", { name: "Search all products" })
          .count(),
        1,
      );
    }
  }
  assert.deepEqual(pageErrors, []);
  await context.close();
  console.log(
    "PASS: row targets online, automatic shop dates, both pricing methods, history corrections, stale writes, scroll restoration, archive and 320/360/390 px",
  );
  return approvedOilRow;
}

async function exerciseHome(base, approvedOilRow) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const shot = (name) => screenshot(page, "phase04-" + name);
  const home = base + "/mydiary/home";
  const settings = base + "/mydiary/settings";
  await signIn(page, base, "owner");
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  const roots = [
    "Rashan",
    "General Items",
    "Pooja Samagri",
    "Snacks & Biscuits",
    "Tobacco Products",
    "MRP Based Products",
  ];
  assert.deepEqual(
    await page.locator(".md-tile strong").allTextContents(),
    roots,
  );
  assert.deepEqual(await page.locator(".md-bottom a").allTextContents(), [
    "Home",
    "Products",
    "Settings",
  ]);
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await noOverflow(page);
    const boxes = await page.locator(".md-tile").evaluateAll((tiles) =>
      tiles.map((tile) => {
        const { x, y } = tile.getBoundingClientRect();
        return { x, y };
      }),
    );
    assert.equal(new Set(boxes.map((tile) => tile.x)).size, 2);
    assert.equal(new Set(boxes.map((tile) => tile.y)).size, 3);
  }
  await shot("01-home");
  await page.getByRole("link", { name: "Products", exact: true }).click();
  await heading(page, "All Products").waitFor();
  await shot("02-all-products");
  await page.goto(base + "/mydiary?place=rashan");
  await page.getByRole("link", { name: "Oil & Refine" }).waitFor();
  await shot("03-main-category");
  await page.goto(base + "/mydiary?place=mrp/" + fixture.rakesh);
  await heading(page, "Rakesh Masala").waitFor();
  await page
    .getByRole("link", { name: "Rakesh Mix, packet", exact: true })
    .waitFor();
  await shot("04-rakesh-masala");
  await page.getByRole("link", { name: "Add Product" }).click();
  await page
    .getByText("MRP Based Products / Rakesh Masala", { exact: true })
    .waitFor();
  await page.goto(settings);
  await status(page, "Ready offline");
  await shot("05-settings");
  const notebook = base + "/mydiary";
  const product = notebook + "/" + fixture.ids.chiniKg;
  for (const origin of [
    home,
    notebook,
    notebook + "?place=rashan",
    notebook + "?place=mrp/" + fixture.rakesh,
    product,
    product + "/edit",
    notebook + "/new",
    settings,
    settings + "/categories",
    settings + "/remove",
    settings + "/import-export",
  ]) {
    await page.goto(origin);
    const globalSearch = page.getByRole("searchbox", {
      name: "Search all products",
    });
    await globalSearch.fill("rakesh");
    await page
      .getByRole("link", { name: "Rakesh Mix, packet", exact: true })
      .waitFor();
  }
  await page.goto(settings);
  await status(page, "Ready offline");
  const manifest = await (await fetch(base + "/mydiary.webmanifest")).json();
  const oldManifest = await (await fetch(base + "/diary.webmanifest")).json();
  assert.equal(manifest.name, "myDiary");
  assert.equal(manifest.short_name, "myDiary");
  assert.equal(manifest.scope, oldManifest.scope);
  assert.equal(manifest.id, oldManifest.id);
  assert.deepEqual(manifest.icons, oldManifest.icons);
  assert.match(
    (
      await fetch(base + manifest.start_url, { redirect: "manual" })
    ).headers.get("location"),
    /mydiary\/home/,
  );
  const before = await page.evaluate(async () => {
    const module = await import("/diary-store.mjs");
    const current = await module.savedDiary(2);
    await module.syncDiary();
    const legacy = await module.savedDiary();
    const retained = await module.savedDiary(2);
    return {
      current,
      legacyVersion: legacy?.version,
      retainedVersion: retained?.version,
    };
  });
  assert.equal(before.legacyVersion, 1);
  assert.equal(before.retainedVersion, 2);
  const fail = (route) => route.fulfill({ status: 503 });
  await context.route("**/api/mydiary/snapshot", fail);
  await page.getByRole("button", { name: "Sync Now" }).click();
  await status(page, "Sync failed");
  await context.unroute("**/api/mydiary/snapshot", fail);
  const old = (route) =>
    route.fulfill({
      json: { ...before.current, generatedAt: "2000-01-01T00:00:00Z" },
    });
  await context.route("**/api/mydiary/snapshot", old);
  await page.getByRole("button", { name: "Sync Now" }).click();
  await status(page, "Sync failed");
  assert.equal(
    await page.evaluate(
      async () =>
        (await (await import("/diary-store.mjs")).savedDiary(2)).generatedAt,
    ),
    before.current.generatedAt,
  );
  await context.unroute("**/api/mydiary/snapshot", old);
  await page.getByRole("button", { name: "Sync Now" }).click();
  await status(page, "Ready offline");
  assert.deepEqual(
    await page.evaluate(async () =>
      (
        await Promise.all(
          (await caches.keys()).map(async (key) =>
            (await (await caches.open(key)).keys()).map(
              (request) => new URL(request.url).pathname,
            ),
          ),
        )
      )
        .flat()
        .filter(
          (path) => path.startsWith("/api/") || path.startsWith("/mydiary/"),
        ),
    ),
    [],
  );

  await context.setOffline(true);
  await page.goto(home);
  await page.locator("#connectivity").waitFor();
  try {
    await page.locator(".md-tile").first().waitFor();
  } catch (error) {
    console.error(
      "Offline at",
      new URL(page.url()).pathname,
      "content",
      await page.locator("main").allTextContents(),
    );
    throw error;
  }
  await shot("08-offline-home");
  await page.getByRole("link", { name: "Rashan", exact: true }).click();
  await page.getByRole("link", { name: "Oil & Refine", exact: true }).click();
  const oil = page.getByRole("link", {
    name: "Sarso Tel, 15 litre tin",
    exact: true,
  });
  await oil.waitFor();
  const oilRow = page.locator(".md-row").filter({ has: oil });
  for (const suffix of [
    "",
    "?place=general",
    "?place=rashan/" + fixture.folder,
    "?q=mustard",
  ]) {
    await page.goto(base + "/mydiary" + suffix);
    assert.deepEqual(await rowAppearance(oilRow), approvedOilRow);
    await oil.tap();
    await heading(page, "Sarso Tel").waitFor();
    await page.goto(base + "/mydiary" + suffix);
    await rateOf(page, "Sarso Tel", "15 litre tin").tap();
    await status(page, "Connect to the internet to edit or sync.");
    assert.equal(new URL(page.url()).pathname, "/mydiary");
  }
  await page.goto(base + "/mydiary?q=Fixture+Twin");
  await heading(page, "Search results").waitFor();
  assert.deepEqual(await page.locator(".md-row .md-rate").allTextContents(), [
    "₹41",
    "₹38",
    "Add Rate",
  ]);
  await page.goto(base + "/mydiary?place=rashan/" + fixture.folder);
  let requests = 0;
  const increment = () => {
    requests++;
  };
  page.on("request", increment);
  const search = page.getByRole("searchbox", { name: "Search all products" });
  await search.pressSequentially("chini");
  await heading(page, "Search results").waitFor();
  assert.equal(await search.inputValue(), "chini");
  await page.waitForFunction(
    () => document.querySelectorAll(".md-row").length === 2,
  );
  assert.deepEqual(
    (
      await page
        .locator(".md-row .md-name-link")
        .evaluateAll((links) =>
          links.map((link) => link.getAttribute("aria-label")),
        )
    ).sort(),
    ["Chini, 50 kg bag", "Chini, kg"],
  );
  assert.equal(requests, 0);
  page.off("request", increment);
  const performance = await page.evaluate(async () => {
    const { indexNotebook, findNotebook } = await import("/mydiary-data.mjs");
    const index = indexNotebook(
      Array.from({ length: 1500 }, (_, i) => ({
        display_name: "Fictional item " + i,
        unit_label: i % 2 ? "kg" : "packet",
        aliases: ["alias" + i],
      })),
    );
    const intervals = Array.from({ length: 100 }, (_, i) => {
      const start = window.performance.now();
      findNotebook(index, "fixture".slice(0, i % 3) || "kg");
      return window.performance.now() - start;
    }).sort((a, b) => a - b);
    return {
      entries: index.length,
      p95ms: intervals[94],
      worstMs: intervals.at(-1),
    };
  });
  console.log("Offline search 100 queries, measured in Chromium:", performance);
  await page.goto(base + "/mydiary/" + fixture.ids.chiniKg + "/rate");
  await heading(page, "Connect to edit").waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Save", exact: true }).count(),
    0,
  );
  await page.clock.install();
  await page.clock.fastForward(72 * 60 * 60 * 1000 + 15000);
  await page.goto(home);
  await page
    .getByText("Offline data is unavailable.", { exact: false })
    .waitFor();
  assert.equal(await page.locator(".md-tile").count(), 0);
  await page.clock.resume();
  await page.goto(settings);
  await context.setOffline(false);
  await page
    .getByRole("status")
    .filter({ hasText: "Ready offline" })
    .waitFor({ timeout: 28000 });
  console.log("PASS: offline fallback released and recovered after expiry");
  await page.goto(settings);
  await status(page, "Ready offline");
  await page.getByRole("button", { name: "Sign Out", exact: true }).click();
  await page.waitForURL("**/sign-in");
  const cleared = await page.evaluate(
    async () =>
      (await (await import("/diary-store.mjs")).savedDiary(2)) === null,
  );
  assert.equal(cleared, true);
  await signIn(page, base, "staff");
  await page.goto(settings);
  console.log("Checking new account's offline scope");
  await status(page, "Ready offline");
  const staffScope = await page.evaluate(
    async () => (await (await import("/diary-store.mjs")).savedDiary(2)).scope,
  );
  assert.notEqual(staffScope, before.current.scope);
  assert.equal(
    await page.getByRole("link", { name: "Manage Categories" }).count(),
    0,
  );
  await page.goto(settings + "/remove");
  assert.equal(await heading(page, "Remove Products").count(), 0);
  await signIn(page, base, "owner");

  await page.goto(settings + "/categories");
  await heading(page, "Manage Categories").waitFor();
  await shot("06-manage-categories");
  const mrpSummary = page
    .locator("summary")
    .filter({ hasText: /^MRP Based Products$/ });
  await mrpSummary.click();
  const mrp = mrpSummary.locator("..");
  const mainForm = mrp.locator("form").first();
  await mainForm.getByLabel("Main category name").fill("MRP Fixture");
  await mainForm.getByLabel("Order").fill("0");
  await mainForm.getByRole("button", { name: "Save" }).click();
  await status(page, "Category saved.");
  await page.goto(home);
  assert.equal(
    await page.locator(".md-tile strong").first().innerText(),
    "MRP Fixture",
  );
  await page.goto(base + "/mydiary?q=Masala+Mix");
  await page
    .getByRole("button", { name: /Edit MRP for Masala Mix, dozen/ })
    .tap();
  await page
    .getByRole("textbox", { name: "MRP for Masala Mix, dozen" })
    .fill("600");
  await page
    .getByRole("button", { name: /Edit rate for Masala Mix, dozen, ₹480/ })
    .waitFor();
  await shot("10-inline-mrp");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.goto(base + "/mydiary?q=Chini");
  await rateOf(page, "Chini", "50 kg bag").tap();
  await shot("09-inline-rate");

  await page.goto(settings + "/categories");
  const rashan = page
    .locator("details")
    .filter({ has: page.getByText("Rashan", { exact: true }) })
    .first();
  await rashan.locator("summary").click();
  const add = rashan.locator("form").last();
  await add.getByLabel("New subcategory").fill("Fixture grains");
  await add.getByRole("button", { name: "Add", exact: true }).click();
  await status(page, "Category saved.");
  if ((await rashan.getAttribute("open")) === null)
    await rashan.locator("summary").click();
  const grainName = rashan
    .getByLabel("Subcategory name")
    .filter({ visible: true });
  const grain = rashan.locator("form").filter({
    has: page.locator('input[value="Fixture grains"]'),
  });
  assert.equal(await grainName.count(), 2);
  await grain.getByLabel("Subcategory name").fill("Fixture flour");
  await grain.getByLabel("Order").fill("0");
  await grain.getByRole("button", { name: "Save" }).click();
  await status(page, "Category saved.");
  await page.goto(notebook + "?place=rashan");
  assert.equal(
    await page.locator(".md-folders a").first().innerText(),
    "Fixture flour",
  );
  await page.goto(settings + "/categories");
  await page.getByText("Remove Subcategories", { exact: true }).click();
  await page.getByRole("checkbox", { name: /Oil & Refine/ }).check();
  await page.getByRole("checkbox", { name: /Fixture flour/ }).check();
  await page.getByRole("button", { name: "Review Removal (2)" }).click();
  await page.getByText("Remove 2 subcategories?", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Confirm Removal" }).click();
  await status(page, "Subcategories removed");
  const kept = await fixture.db.query(
    "select root_key,folder_id from public.diary_active_locations where entry_id=$1 order by root_key",
    [fixture.ids.oil],
  );
  assert.deepEqual(kept.rows, [
    { root_key: "general", folder_id: null },
    { root_key: "rashan", folder_id: null },
  ]);

  await page.goto(settings + "/remove?q=chini");
  await page.getByRole("checkbox", { name: "Chini kg", exact: true }).check();
  await page
    .getByRole("checkbox", { name: "Chini 50 kg bag", exact: true })
    .check();
  await page.getByRole("button", { name: "Review Removal (2)" }).click();
  await page.getByText("Remove 2 products?", { exact: true }).waitFor();
  await shot("07-bulk-remove");
  await page.getByRole("button", { name: "Confirm Removal" }).click();
  await status(page, "Selected products removed");
  assert.equal(
    (
      await fixture.db.query(
        "select count(*)::int as count from public.diary_entries where id=any($1::uuid[]) and archived_at is not null",
        [[fixture.ids.chiniKg, fixture.ids.chiniBag]],
      )
    ).rows[0].count,
    2,
  );
  assert(
    (
      await fixture.db.query(
        "select count(*)::int as count from public.diary_purchases where entry_id=any($1::uuid[])",
        [[fixture.ids.chiniKg, fixture.ids.chiniBag]],
      )
    ).rows[0].count >= 2,
  );
  assert.deepEqual(pageErrors, []);
  await context.close();
  console.log(
    "PASS: Home grid, category settings, batch archive, manifest, offline reopening, failed/stale sync, upgrade, expiry and account isolation",
  );
}

async function exerciseCsv(base) {
  const signedOut = await fetch(base + "/api/mydiary/csv");
  assert.equal(signedOut.status, 401);
  assert.match(signedOut.headers.get("cache-control"), /no-store/);
  const context = await browser.newContext({
    viewport: { width: 320, height: 844 },
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const target = base + "/mydiary/settings/import-export";
  await signIn(page, base, "staff");
  assert.equal(
    (await context.request.get(base + "/api/mydiary/csv")).status(),
    403,
  );
  await page.goto(target);
  assert.equal(await heading(page, "Import / Export").count(), 0);
  await signIn(page, base, "owner");
  await page.goto(target);
  await heading(page, "Import / Export").waitFor();
  const template = await context.request.get(
    base + "/api/mydiary/csv?template=1",
  );
  assert.equal(template.status(), 200);
  const header = (await template.text()).trim().split(",");
  const makeCsv = (rows) =>
    Buffer.from(
      header.join(",") +
        "\n" +
        rows
          .map((row) =>
            header
              .map((key) => '"' + (row[key] ?? "").replaceAll('"', '""') + '"')
              .join(","),
          )
          .join("\n"),
    );
  const a = {
    version: "2",
    entry_key: "fictional-http-a",
    name: "CSV Fixture Twin",
    unit: "3 kg bag",
    locations: "rashan|general",
    mode: "direct",
    direct_rate: "0",
    purchase_date: "2025-10-09",
  };
  const b = {
    version: "2",
    entry_key: "fictional-http-b",
    name: "CSV Fixture Twin",
    unit: "3 kg bag",
    locations: "mrp",
    mode: "discount",
    purchase_mrp: "499.95",
    discount: "12.5",
    purchase_date: "2025-10-09",
  };
  const file = page.getByLabel("CSV file");
  const upload = (buffer) =>
    file.setInputFiles({ name: "fictional.csv", mimeType: "text/csv", buffer });
  const count = async () =>
    (
      await fixture.db.query(
        "select count(*)::int n from public.diary_entries where display_name='CSV Fixture Twin'",
      )
    ).rows[0].n;
  await upload(makeCsv([a, b]));
  await page.getByRole("button", { name: "Preview CSV" }).click();
  await status(page, "2 entries ready");
  assert.equal(await count(), 0);
  assert.equal(await noOverflow(page), undefined);
  await screenshot(page, "csv-preview");
  await page.getByRole("button", { name: "Import new entries" }).click();
  await status(page, "Imported 2 entries");
  assert.equal(await count(), 2);
  const exported = await context.request.get(base + "/api/mydiary/csv");
  assert.equal(exported.status(), 200);
  assert.match(exported.headers()["cache-control"], /no-store/);
  assert((await exported.text()).includes('"437.45625"'));
  await upload(makeCsv([a, b]));
  await page.getByRole("button", { name: "Preview CSV" }).click();
  await page
    .getByRole("alert")
    .getByText("A key already belongs", { exact: false })
    .first()
    .waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Import new entries" }).count(),
    0,
  );
  const legacy = Buffer.from(
    "product_key,category,name_en,name_hi,brand_en,brand_hi,variant_key,variant_en,variant_hi,size,size_unit,base_unit,verified_mrp,verified_mrp_unit,mode,purchase_amount,purchase_mrp,discount,quantity,quantity_unit,packing,mahajan,calculated_rate\n" +
      "http-legacy,rasan,Fictional Legacy,,,,piece,,,,,kg,,,direct,27,,,1,kg,,,27\n",
  );
  await upload(legacy);
  await page.getByRole("button", { name: "Preview CSV" }).click();
  await status(page, "1 entries ready");
  await page
    .getByText("Purchase dates will stay unknown.", { exact: false })
    .waitFor();
  await page.getByRole("button", { name: "Import new entries" }).click();
  await status(page, "Imported 1 entries");
  const legacyResult = (
    await fixture.db.query(
      "select amount::text,purchase_date from public.diary_catalogue where display_name='Fictional Legacy'",
    )
  ).rows[0];
  assert.equal(Number(legacyResult.amount), 27);
  assert.equal(legacyResult.purchase_date, null);
  assert.deepEqual(pageErrors, []);
  await context.close();
  console.log(
    "PASS: CSV access, v2 preview and import, replay denial, exact export and legacy conversion at 320 px",
  );
}

async function hostedFront(base) {
  const upstream = new URL(base);
  const approvedHost = new URL(fixtureSite).host;
  front = httpServer((incoming, outgoing) => {
    const headers = { ...incoming.headers, host: approvedHost };
    delete headers["x-forwarded-host"];
    if (headers.origin === "http://" + incoming.headers.host)
      headers.origin = fixtureSite;
    const request = httpRequest(
      {
        hostname: upstream.hostname,
        port: upstream.port,
        path: incoming.url,
        method: incoming.method,
        headers,
      },
      (response) => {
        const responseHeaders = { ...response.headers };
        if (responseHeaders.location?.startsWith(fixtureSite + "/")) {
          responseHeaders.location = responseHeaders.location.slice(
            fixtureSite.length,
          );
        }
        outgoing.writeHead(response.statusCode, responseHeaders);
        response.pipe(outgoing);
      },
    );
    request.on("error", () => outgoing.writeHead(502).end());
    incoming.pipe(request);
  });
  front.listen(0, "127.0.0.1");
  await once(front, "listening");
  return "http://127.0.0.1:" + front.address().port;
}

async function exerciseHostedRoutes(base) {
  const spoofed = await fetch(base + "/mydiary/home?notebook=1", {
    headers: { "x-forwarded-host": new URL(fixtureSite).host },
    redirect: "manual",
  });
  assert.equal(spoofed.status, 404);
  assert.match(spoofed.headers.get("cache-control"), /private, no-store/);
  const addressed = await hostedFront(base);
  for (const endpoint of ["/api/mydiary/csv", "/api/mydiary/snapshot"]) {
    const denial = await fetch(addressed + endpoint);
    assert.equal(denial.status, 401);
    assert.match(denial.headers.get("cache-control"), /private, no-store/);
  }
  const shell = await fetch(addressed + "/diary.html", { redirect: "manual" });
  assert.equal(shell.status, 200);
  assert.match(await shell.text(), /diary\.mjs/);
  const launch = await fetch(addressed + "/diary.html?notebook=1", {
    redirect: "manual",
  });
  assert.equal(launch.status, 307);
  assert.equal(launch.headers.get("location"), "/mydiary/home");
  assert.match(launch.headers.get("cache-control"), /private, no-store/);

  await fixture.db.exec(
    "update private.diary_write_control set enabled=false; update private.diary_legacy_write_control set fenced=true;",
  );
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  await page.goto(addressed + "/diary.html");
  await page.waitForURL("**/sign-in");
  await signIn(page, addressed, "owner");
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.goto(addressed + "/");
  await page.waitForURL("**/mydiary/home");
  await page.goto(addressed + "/diary.html");
  await page.waitForURL("**/mydiary/home");
  const original = await page.evaluate(async () => {
    const cache = await caches.open("rajan-diary-shell-9.5");
    return (await cache.match("/diary.html"))?.text();
  });
  assert.match(original, /diary\.mjs/);
  assert.equal(
    (await context.request.get(addressed + "/api/mydiary/csv")).status(),
    200,
  );
  assert.equal(
    (await context.request.get(addressed + "/api/mydiary/snapshot")).status(),
    200,
  );
  await page.goto(addressed + "/mydiary/new?place=rashan");
  await page
    .getByLabel("Product name", { exact: false })
    .fill("Fictional hosted fence");
  await page.getByLabel("Unit", { exact: true }).fill("crate");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "read-only" }).waitFor();

  await context.clearCookies();
  await signIn(page, addressed, "staff");
  assert.equal(
    (await context.request.get(addressed + "/api/mydiary/csv")).status(),
    403,
  );
  assert.equal(
    (await context.request.get(addressed + "/api/mydiary/snapshot")).status(),
    200,
  );
  await context.clearCookies();
  await signIn(page, addressed, "admin");
  assert.equal(
    (await context.request.get(addressed + "/api/mydiary/csv")).status(),
    200,
  );
  for (const account of ["outsider", "disabled"]) {
    await context.clearCookies();
    await page.goto(addressed + "/sign-in");
    await page
      .locator('input[type="email"]')
      .fill(account + "@fixture.invalid");
    await page.locator('input[type="password"]').fill(previewPassword);
    await page.locator('main button[type="submit"]').click();
    await page.waitForURL("**/staff");
    assert.equal(
      (await context.request.get(addressed + "/api/mydiary/snapshot")).status(),
      403,
    );
    assert.equal(
      (await context.request.get(addressed + "/api/mydiary/csv")).status(),
      403,
    );
  }
  await context.close();
  console.log(
    "PASS: hosted-mode origin, private APIs, legacy PWA launch, public shell cache, membership and closed write gate (fictional)",
  );
}

async function exerciseLoopbackRoutes(base) {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  await signIn(page, base, "owner");
  await page.goto(base + "/");
  await page.waitForURL("**/mydiary/home");
  const legacy = await page.goto(base + "/diary.html");
  assert.equal(legacy.status(), 200);
  assert.equal(new URL(page.url()).pathname, "/diary.html");
  await page.goto(base + "/diary.html?notebook=1");
  await page.waitForURL("**/mydiary/home");
  await context.close();
  console.log("PASS: loopback sign-in, root, legacy shell and v2 start URL");
}

async function exerciseLocalBrowse(base) {
  const context = await browser.newContext({
    viewport: { width: 320, height: 844 },
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    await page.goto(base + "/mydiary.webmanifest");
    const reset = await page.evaluate(async () => {
      const database = "rajan-private-diary";
      const open = (version) => window.indexedDB.open(database, version);
      const old = open(1);
      old.onupgradeneeded = () => {
        const store = old.result.createObjectStore("diary");
        const validUntil = Date.now() + 3600_000;
        store.put({ validUntil }, "state");
        store.put({ validUntil, block: "denied" }, "state-v2");
        store.put({ validUntil, products: ["Before reset"] }, "snapshot");
        store.put({ validUntil, entries: ["Before reset"] }, "snapshot-v2");
      };
      await new Promise((resolve, reject) => {
        old.onsuccess = () => resolve();
        old.onerror = () => reject(old.error);
      });
      const store = await import("/diary-store-v3.mjs");
      const blocked = await store.savedDiary(2).then(
        () => false,
        () => true,
      );
      old.result.close();
      if (!blocked)
        throw new Error("An obstructed storage upgrade did not settle");
      await store.savedDiary(2);
      return await new Promise((resolve, reject) => {
        const current = open(2);
        current.onsuccess = () => {
          const db = current.result;
          const transaction = db.transaction("diary", "readonly");
          const records = transaction.objectStore("diary");
          const legacy = records.get("snapshot");
          const notebook = records.get("snapshot-v2");
          const access = records.get("state-v2");
          transaction.oncomplete = () => {
            resolve([
              legacy.result ?? null,
              notebook.result ?? null,
              access.result.block,
            ]);
            db.close();
          };
          transaction.onerror = () => reject(transaction.error);
        };
        current.onerror = () => reject(current.error);
      });
    });
    assert.deepEqual(reset, [null, null, "denied"]);
    let snapshotRequests = 0;
    await page.route("**/api/mydiary/snapshot", async (route) => {
      snapshotRequests++;
      if (snapshotRequests !== 1) return route.continue();
      const response = await route.fetch();
      const snapshot = await response.json();
      await route.fulfill({
        response,
        json: {
          ...snapshot,
          entries: [],
          locations: [],
          counts: { ...snapshot.counts, entries: 0, locations: 0 },
        },
      });
    });
    await signIn(page, base, "owner");
    const modeButton = page.getByRole("button", { name: "Online mode" });
    assert.equal(await modeButton.getAttribute("aria-pressed"), "false");
    await page.waitForFunction(async () => {
      const store = await import("/diary-store-v2.mjs");
      return Boolean(await store.savedDiary(2));
    });
    await page.getByRole("link", { name: "Settings", exact: true }).tap();
    await status(page, "Ready offline");
    const empty = await page.evaluate(async () => {
      const store = await import("/diary-store-v3.mjs");
      return (await store.savedDiary(2)).counts.entries;
    });
    assert.equal(empty, 0);
    assert.equal(snapshotRequests, 1);
    await modeButton.click();
    await page.waitForFunction(async () => {
      const store = await import("/diary-store-v3.mjs");
      return (await store.savedDiary(2))?.counts.entries > 0;
    });
    assert(
      snapshotRequests <= 2,
      "Activation should not duplicate snapshot requests",
    );
    assert.equal(await modeButton.getAttribute("aria-pressed"), "true");
    await modeButton.click();
    await page.getByRole("link", { name: "Home", exact: true }).tap();
    await heading(page, "Home").waitFor();
    const search = page.getByRole("searchbox", { name: "Search all products" });
    assert.equal(
      await page.getByRole("button", { name: "Search", exact: true }).count(),
      0,
    );
    let requests = 0;
    const count = (request) => {
      if (["fetch", "xhr", "document"].includes(request.resourceType()))
        requests++;
    };
    page.on("request", count);
    await search.pressSequentially("rAk");
    await heading(page, "Search results").waitFor();
    await page.getByRole("link", { name: "Rakesh Mix, packet" }).waitFor();
    await search.fill("");
    await page
      .getByRole("link", { name: "MRP Based Products", exact: true })
      .tap();
    await heading(page, "MRP Based Products").waitFor();
    const folder = page.getByRole("link", {
      name: "Rakesh Masala",
      exact: true,
    });
    await folder.waitFor();
    assert.deepEqual(
      await page.locator(".md-name-link strong").allTextContents(),
      ["Masala Mix", "Rakesh Mix"],
    );
    await folder.tap();
    await heading(page, "Rakesh Masala").waitFor();
    assert.deepEqual(
      await page.locator(".md-name-link strong").allTextContents(),
      ["Rakesh Mix"],
    );
    await page.goBack();
    await heading(page, "MRP Based Products").waitFor();
    await page.getByRole("link", { name: "Masala Mix, dozen" }).tap();
    await heading(page, "Masala Mix").waitFor();
    await page.goBack();
    await heading(page, "MRP Based Products").waitFor();
    assert.equal(requests, 0);
    page.off("request", count);

    await search.fill("MASALA");
    await heading(page, "Search results").waitFor();
    const card = page.locator(".md-row").filter({ hasText: "Masala Mix" });
    const mrp = card.getByRole("button", { name: /Edit MRP/ });
    const editMrp = card.getByRole("textbox", {
      name: "MRP for Masala Mix, dozen",
    });
    const amount = card.getByRole("textbox", {
      name: "Purchase rate for Masala Mix, dozen",
    });
    const save = page.getByRole("button", {
      name: "Save Changes (1)",
      exact: true,
    });
    assert.match(await mrp.innerText(), /₹500/);
    await mrp.tap();
    await editMrp.fill("550");
    await card.getByRole("button", { name: /₹440/ }).waitFor();
    assert.equal(await modeButton.getAttribute("aria-pressed"), "true");
    await noOverflow(page);
    await context.setOffline(true);
    await save.click();
    await page
      .getByRole("alert")
      .filter({ hasText: "Connect to the internet" })
      .waitFor();
    assert.equal(await editMrp.inputValue(), "550");
    await context.setOffline(false);
    fixture.failNextRateBatch();
    await save.click();
    await page
      .getByRole("alert")
      .filter({ hasText: "Couldn’t confirm the save" })
      .waitFor();
    assert.equal(await editMrp.inputValue(), "550");
    assert.equal((await purchaseHistory("Masala Mix")).length, 1);
    await save.click();
    await status(page, "Changes saved.");
    await page
      .locator('button[aria-label="Online mode"][aria-pressed="false"]')
      .waitFor();
    assert.equal(
      Number((await purchaseHistory("Masala Mix")).at(-1).amount),
      440,
    );
    await modeButton.click();
    await card.getByRole("button", { name: /Edit rate for/ }).tap();
    await amount.fill("385");
    await save.click();
    await status(page, "Changes saved.");
    await page.waitForFunction(async () => {
      const store = await import("/diary-store-v2.mjs");
      const saved = await store.savedDiary(2);
      return saved?.entries.some(
        (entry) =>
          entry.display_name === "Masala Mix" &&
          Number(entry.remembered_discount) === 30,
      );
    });
    assert.equal(await modeButton.getAttribute("aria-pressed"), "true");
    await mrp.tap();
    await editMrp.fill("");
    await save.click();
    await status(page, "Changes saved.");
    await mrp.filter({ hasText: "—" }).waitFor();
    const dated = await purchaseHistory("Masala Mix");
    assert.equal(dated.length, 3);
    await card.getByRole("button", { name: /Edit rate for/ }).tap();
    await amount.fill("");
    await save.click();
    await status(page, "Changes saved.");
    await card.getByRole("button", { name: /Add rate for/ }).waitFor();
    assert.deepEqual(await purchaseHistory("Masala Mix"), dated);
    await modeButton.click();

    await search.fill("");
    await page.getByRole("link", { name: "Add Product", exact: true }).tap();
    await heading(page, "Add Product").waitFor();
    await page.getByText("MRP Based Products", { exact: true }).waitFor();
    await page.unroute("**/api/mydiary/snapshot");
    await page.route("**/api/mydiary/snapshot", (route) => route.abort());
    await page.getByLabel("Product Name").fill("Rakesh Fictional");
    await page.getByRole("button", { name: "Save", exact: true }).tap();
    await status(page, "Product added.");
    const [entry] = (
      await fixture.db.query(
        "select unit_label,amount,remembered_mrp,remembered_discount from diary_catalogue where display_name=$1",
        ["Rakesh Fictional"],
      )
    ).rows;
    assert.deepEqual(entry, {
      unit_label: null,
      amount: null,
      remembered_mrp: null,
      remembered_discount: null,
    });
    assert.deepEqual(await purchaseHistory("Rakesh Fictional"), []);
    await search.fill("rAk");
    await page
      .getByRole("link", { name: "Rakesh Fictional, unit unknown" })
      .waitFor();
    await noOverflow(page);
    // The product form response updates search even when the background snapshot GET fails.
    await page
      .getByRole("link", { name: "Rakesh Fictional, unit unknown" })
      .tap();
    await page.getByRole("link", { name: "Edit details", exact: true }).tap();
    await page.getByLabel("Product Name").fill("Rakesh Fictional Updated");
    await page.getByRole("button", { name: "Save", exact: true }).tap();
    await page
      .getByRole("link", { name: "Rakesh Fictional Updated, unit unknown" })
      .waitFor();
    await page
      .getByRole("link", { name: "Rakesh Fictional Updated, unit unknown" })
      .tap();
    await page.getByRole("link", { name: "Edit details", exact: true }).tap();
    await page.getByLabel("Product Name").fill("Rakesh Fictional");
    await page.getByRole("button", { name: "Save", exact: true }).tap();
    await page
      .getByRole("link", { name: "Rakesh Fictional, unit unknown" })
      .waitFor();
    await page.unroute("**/api/mydiary/snapshot");
    await search.fill("");
    await page.getByRole("link", { name: "Home", exact: true }).tap();
    await page
      .getByRole("link", { name: "MRP Based Products", exact: true })
      .tap();
    await page.getByRole("link", { name: "Add Product", exact: true }).tap();
    await page.getByLabel("Product Name").fill("Rakesh Fictional");
    await page.getByLabel("Purchase Rate", { exact: true }).fill("0");
    await context.setOffline(true);
    await page.getByRole("button", { name: "Save", exact: true }).tap();
    assert.equal(
      await page.getByLabel("Product Name").inputValue(),
      "Rakesh Fictional",
    );
    assert.equal(
      await page.getByLabel("Purchase Rate", { exact: true }).inputValue(),
      "0",
    );
    await context.setOffline(false);
    await page.getByRole("button", { name: "Save", exact: true }).tap();
    await status(page, "Product added.");
    assert.equal(
      Number((await purchaseHistory("Rakesh Fictional"))[0].amount),
      0,
    );

    await page.getByRole("link", { name: "Settings", exact: true }).tap();
    await page
      .getByRole("link", { name: "Manage Categories", exact: true })
      .tap();
    const mainCategory = page.locator("details").filter({
      has: page.locator("summary", {
        hasText: /^(MRP Fixture|MRP Based Products)$/,
      }),
    });
    await mainCategory.locator("summary").tap();
    const categoryForm = mainCategory.locator("form").first();
    for (const name of ["MRP Fixture", "MRP Based Products"]) {
      await categoryForm.getByLabel("Main category name").fill(name);
      assert.equal(await modeButton.getAttribute("aria-pressed"), "true");
      await categoryForm
        .getByRole("button", { name: "Save", exact: true })
        .tap();
      await page
        .locator('button[aria-label="Online mode"][aria-pressed="false"]')
        .waitFor();
      assert.equal(
        await categoryForm.getByLabel("Main category name").inputValue(),
        name,
      );
    }

    await context.setOffline(true);
    await page.goto(base + "/mydiary/home");
    await page.locator("#connectivity").waitFor();
    await search.pressSequentially("Rakesh");
    const duplicates = page.getByRole("link", {
      name: "Rakesh Fictional, unit unknown",
    });
    await duplicates.first().waitFor();
    assert.equal(await duplicates.count(), 2);
    await noOverflow(page);
    console.log(
      "PASS: request-free search and navigation, folder rollup, MRP edits and cleared prices, save retry, optional creation and offline reopen at 320 px.",
    );
  } finally {
    await context.close();
  }
}

async function exerciseStalledStorage(base) {
  const context = await browser.newContext({
    viewport: { width: 360, height: 800 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    const page = await context.newPage();
    await signIn(page, base, "owner");
    await page.waitForFunction(async () =>
      Boolean(await (await import("/diary-store-v3.mjs")).savedDiary(2)),
    );
    await page.addInitScript(() => {
      // A suspended request does not emit success, error, or onblocked.
      window.indexedDB.open = () => ({});
    });
    let requests = 0;
    page.on("request", (request) => {
      if (request.url() === base + "/api/mydiary/snapshot") requests++;
    });
    await page.goto(base + "/mydiary/home");
    const search = page.getByRole("searchbox", { name: "Search all products" });
    await search.fill("Rakesh");
    await page
      .getByRole("link", { name: "Rakesh Mix, packet" })
      .waitFor({ timeout: 8500 });
    assert.equal(requests, 1);
    const refreshed = page.waitForResponse(base + "/api/mydiary/snapshot");
    await page.getByRole("button", { name: "Online mode" }).click();
    assert.equal((await refreshed).status(), 200);
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await status(page, "Catalogue loaded. Offline storage is unavailable.");
    assert.equal(requests, 2);
    await context.setOffline(true);
    await page.getByRole("link", { name: "Home", exact: true }).click();
    await search.fill("Rakesh");
    await page.getByRole("link", { name: "Rakesh Mix, packet" }).waitFor();
    assert.equal(requests, 2);
    console.log(
      "PASS: stalled storage settles, authorized catalogue loads once, Online refreshes, and search keeps working without storage.",
    );
  } finally {
    await context.close();
  }
}

async function exerciseLocalPerformance(base) {
  await fixture.db.exec(`
    with added as (
      insert into public.diary_entries(display_name,unit_label)
      select 'Fixture Mobile ' || lpad(n::text,4,'0'), 'packet'
      from generate_series(1,1950) n returning id
    )
    insert into public.diary_locations(entry_id,root_key)
    select id,'rashan' from added
  `);
  const context = await browser.newContext({
    viewport: { width: 360, height: 800 },
    hasTouch: true,
    isMobile: true,
    serviceWorkers: "block",
  });
  try {
    const page = await context.newPage();
    await signIn(page, base, "owner");
    await page.waitForFunction(async () => {
      const store = await import("/diary-store-v2.mjs");
      return (await store.savedDiary(2))?.counts.entries >= 1950;
    });
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    let navigationRequests = 0;
    await page.route(
      (url) => /^\/mydiary(?:\/|$)/.test(url.pathname),
      async (route) => {
        if (!route.request().isNavigationRequest()) {
          navigationRequests++;
          await setTimeout(250);
        }
        await route.continue();
      },
    );
    const timings = {};
    async function measure(label, title, query) {
      const ms = await page.evaluate(
        ({ label, title, query }) =>
          new Promise((resolve, reject) => {
            const main = document.querySelector("#main");
            const started = window.performance.now();
            const observer = new window.MutationObserver(() => {
              if (
                !Array.from(main.querySelectorAll("h1")).some(
                  (h) => !h.closest("[hidden]") && h.textContent === title,
                ) ||
                (query && !main.querySelector(".md-row"))
              )
                return;
              observer.disconnect();
              window.clearTimeout(timeout);
              resolve(window.performance.now() - started);
            });
            const timeout = window.setTimeout(() => {
              observer.disconnect();
              reject(new Error("Timed out opening " + title));
            }, 5000);
            observer.observe(main, {
              childList: true,
              subtree: true,
              characterData: true,
              attributes: true,
            });
            if (query) {
              const search = document.querySelector(
                '[aria-label="Search all products"]',
              );
              Object.getOwnPropertyDescriptor(
                window.HTMLInputElement.prototype,
                "value",
              ).set.call(search, query);
              search.dispatchEvent(
                new window.Event("input", { bubbles: true }),
              );
            } else {
              const link = Array.from(
                document.querySelectorAll("a[href]"),
              ).find(
                (a) =>
                  !a.closest("[hidden]") &&
                  (a.getAttribute("aria-label") ??
                    a.querySelector("strong")?.textContent ??
                    a.textContent.trim()) === label,
              );
              if (!link) reject(new Error("Missing " + label));
              else link.click();
            }
          }),
        { label, title, query },
      );
      (timings[label] ??= []).push(ms);
    }
    for (let sample = 0; sample < 5; sample++) {
      if (sample) await page.goto(base + "/mydiary/home");
      await page.getByRole("link", { name: "Rashan", exact: true }).waitFor();
      await page.locator(".md-sync-warning").waitFor({ state: "hidden" });
      await measure("Products", "All Products");
      await measure("Settings", "Settings");
      await measure("Home", "Home");
      await measure("Rashan", "Rashan");
      await measure("Oil & Refine", "Oil & Refine");
      await measure("Sarso Tel, 15 litre tin", "Sarso Tel");
      await measure("Search", "Search results", "Fixture Mobile 1");
    }
    const summary = Object.fromEntries(
      Object.entries(timings).map(([name, samples]) => [
        name,
        Math.round(samples.sort((a, b) => a - b)[2]),
      ]),
    );
    console.log(
      "Local performance median ms at 360 px and 4× CPU throttling:",
      JSON.stringify(summary),
      "route requests:",
      navigationRequests,
    );
    if (process.env.MYDIARY_PERF_ENFORCE === "1") {
      assert.equal(navigationRequests, 0);
      for (const [name, ms] of Object.entries(summary))
        assert(
          ms < (name === "Search" ? 50 : 100),
          name + " took " + ms + " ms",
        );
    }
  } finally {
    await context.close();
  }
}

try {
  await mkdir(output, { recursive: true });
  fixture = await startPreviewDatabase(pglite, { hostedRoles: hosted });
  const base = await buildAndStart();
  if (mode === "--serve") {
    console.log("Owner preview:", base + "/mydiary/home");
    await Promise.race([
      once(process, "SIGTERM"),
      once(process, "SIGINT"),
      once(server, "exit"),
    ]);
  } else {
    browser = await chromium.launch({
      executablePath:
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      headless: true,
      chromiumSandbox: true,
    });
    if (hosted) {
      await exerciseHostedRoutes(base);
    } else if (mode === "--local-routes") {
      await exerciseLoopbackRoutes(base);
    } else if (mode === "--stalled-storage") {
      await exerciseStalledStorage(base);
    } else if (mode === "--sync-acceptance") {
      await exerciseLocalPerformance(base);
      await exerciseLocalBrowse(base);
    } else if (mode === "--local-performance") {
      await exerciseLocalPerformance(base);
    } else if (mode === "--local-browse") {
      await exerciseLocalBrowse(base);
    } else {
      const approvedOilRow = await exercise(base);
      if (mode === "--phase04" || mode === "--phase05")
        await exerciseHome(base, approvedOilRow);
      if (mode === "--phase05") await exerciseCsv(base);
      console.log("Fictional screenshots saved in", output);
    }
  }
} catch (error) {
  console.error(error.stack, error.where ?? "");
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (front) await new Promise((resolve) => front.close(resolve));
  if (server && server.exitCode === null && !server.signalCode) {
    server.kill("SIGTERM");
    await once(server, "exit");
  }
  if (fixture) await fixture.close();
  await rm(buildDir, { recursive: true, force: true });
}
