/* global fetch, AbortSignal, document, innerWidth, window, navigator, caches, getComputedStyle */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import console from "node:console";
import { cp, mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { once } from "node:events";
import { createRequire } from "node:module";
import { createServer } from "node:net";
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
let server, browser, fixture;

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
  return page.getByRole("link", {
    name: new RegExp("(?:Edit|Add) rate for " + name + ", " + unit, "i"),
  });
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
    await heading(page, "Edit Rate").waitFor();
    assert.equal(
      new URL(page.url()).pathname,
      "/mydiary/" + fixture.ids.oil + "/rate",
    );
    await dailyRateFields(page);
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
  assert.equal(
    await page.getByLabel("Category or Subcategory").inputValue(),
    "rashan/" + fixture.folder,
  );
  assert(
    (await page.locator("#mydiary-units option").allTextContents()).length > 0,
  );
  await dailyRateFields(page);
  assert.equal(await page.getByLabel("MRP", { exact: true }).count(), 0);
  await screenshot(page, "03-add-product");
  await page.getByLabel("Product Name").fill("Fixture New Besan");
  await page.getByLabel("Unit", { exact: true }).fill("26 kg sack");
  await page.getByText("Additional categories", { exact: true }).click();
  await page.getByLabel("General Items", { exact: true }).check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Product added.");
  assert.match(
    await rateOf(page, "Fixture New Besan", "26 kg sack").innerText(),
    /Add Rate/,
  );
  assert.deepEqual(await purchaseHistory("Fixture New Besan"), []);
  await page.goto(base + "/mydiary/new?place=rashan");
  assert.equal(
    await page.getByLabel("Category or Subcategory").inputValue(),
    "rashan",
  );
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
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await heading(page, "Search results").waitFor();
  assert.equal(await page.locator(".md-row").count(), 1);
  assert.match(await page.locator(".md-row").innerText(), /Haldi 100g/);
  await page.goto(base + "/mydiary?q=mustard+15+litre");
  assert.match(await page.locator(".md-row").innerText(), /Sarso Tel/);
  await page.goto(base + "/mydiary?q=chini");
  await rateOf(page, "Chini", "50 kg bag").click();
  await heading(page, "Edit Rate").waitFor();
  const rate = page.getByLabel("New purchase rate");
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("name") === "amount",
  );
  assert.equal(
    await rate.evaluate(
      (input) =>
        document.activeElement === input &&
        input.inputMode === "decimal" &&
        input.selectionStart === 0,
    ),
    true,
  );
  await screenshot(page, "04-quick-rate");
  const stalePage = await context.newPage();
  await stalePage.goto(page.url());
  await rate.fill("2475");
  await addSpoofedDate(page);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Purchase saved.");
  assert.match(page.url(), /q=chini/);
  assert.match(await rateOf(page, "Chini", "kg").innerText(), /₹50/);
  assert.match(await rateOf(page, "Chini", "50 kg bag").innerText(), /₹2,475/);
  const bagHistory = async () =>
    (await purchaseHistory("Chini")).filter(
      (event) => Number(event.amount) > 1000,
    );
  const todayBag = (await bagHistory()).at(-1);
  assert.equal(todayBag.shop_today, true);
  await stalePage.getByLabel("New purchase rate").fill("2490");
  await stalePage.getByRole("button", { name: "Save", exact: true }).click();
  await stalePage
    .getByRole("alert")
    .filter({ hasText: "This entry changed" })
    .waitFor();
  assert.equal(
    await stalePage.getByLabel("New purchase rate").inputValue(),
    "2490",
  );
  await stalePage.close({ runBeforeUnload: false });

  await rateOf(page, "Chini", "50 kg bag").click();
  await rate.fill("2400");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Purchase saved.");
  assert.match(await rateOf(page, "Chini", "50 kg bag").innerText(), /₹2,400/);
  const original = (await bagHistory()).at(-1);
  await page
    .getByRole("link", { name: "Chini, 50 kg bag", exact: true })
    .click();
  await heading(page, "Chini").waitFor();
  assert.match(await page.locator(".md-history").innerText(), /₹2,400/);
  await screenshot(page, "06-product-details");
  await page
    .getByRole("link", { name: "Correct", exact: true })
    .first()
    .click();
  await heading(page, "Correct Purchase").waitFor();
  const correctionDate = page.getByLabel("Purchase date");
  assert.equal(await correctionDate.inputValue(), original.date);
  const earlier = "2020-01-15";
  await correctionDate.fill(earlier);
  await page
    .getByLabel("Reason for correction")
    .fill("Fixture date correction");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Correction saved.");
  assert.match(await rateOf(page, "Chini", "50 kg bag").innerText(), /₹2,475/);
  const correctedHistory = await bagHistory();
  assert.deepEqual(correctedHistory.at(-2), original);
  assert.equal(correctedHistory.at(-1).replaces_id, original.id);
  assert.equal(correctedHistory.at(-1).amount, original.amount);
  assert.equal(correctedHistory.at(-1).date, earlier);
  await page
    .getByRole("link", { name: "Chini, 50 kg bag", exact: true })
    .click();
  await page.getByText("Fixture date correction", { exact: true }).waitFor();
  assert.match(await page.locator(".md-history").innerText(), /Corrected/);
  await page.getByRole("link", { name: "Edit details" }).click();
  await page.getByLabel("Product Name").fill("Chini Sack Fixture");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Product updated.");
  assert.deepEqual(
    await purchaseHistory("Chini Sack Fixture"),
    correctedHistory,
  );
  await page.goto(base + "/mydiary/" + fixture.ids.chiniBag + "/edit");
  await page.getByLabel("Product Name").fill("Chini");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Product updated.");

  await page.goto(base + "/mydiary?q=Masala");
  await rateOf(page, "Masala Mix", "dozen").click();
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("name") === "discount",
  );
  assert.equal(
    await page.getByLabel("MRP", { exact: true }).inputValue(),
    "500",
  );
  await dailyRateFields(page);
  assert.equal(await page.getByLabel("Discount (%)").inputValue(), "");
  await page.getByLabel("Discount (%)").fill("20");
  assert.match(await page.locator("output").innerText(), /₹400/);
  await screenshot(page, "05-mrp-editor");
  await page.getByLabel("Discount (%)").fill("101");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Check the purchase rate" })
    .waitFor();
  assert.equal(await page.getByLabel("Discount (%)").inputValue(), "101");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await heading(page, "Edit Rate").waitFor();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await heading(page, "Search results").waitFor();

  const priorMrp = await purchaseHistory("Masala Mix");
  await rateOf(page, "Masala Mix", "dozen").tap();
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("name") === "discount",
  );
  await page.getByLabel("Discount (%)").fill("12.5");
  await page.locator("output").getByText("₹437.5", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Purchase saved.");
  const afterDiscount = await purchaseHistory("Masala Mix");
  assert.deepEqual(afterDiscount.slice(0, -1), priorMrp);
  assert.equal(afterDiscount.at(-1).shop_today, true);
  assert.equal(afterDiscount.at(-1).mode, "discount");
  assert.equal(Number(afterDiscount.at(-1).amount), 437.5);
  await rateOf(page, "Masala Mix", "dozen").tap();
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("name") === "discount",
  );
  await page.getByRole("button", { name: "Enter a direct rate" }).tap();
  await dailyRateFields(page);
  assert.equal(await page.getByLabel("Discount (%)").count(), 0);
  assert.equal(
    await page.getByLabel("MRP", { exact: true }).inputValue(),
    "500",
  );
  await rate.fill("413");
  await screenshot(page, "08-mrp-optional-direct-rate");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Purchase saved.");
  const afterDirect = await purchaseHistory("Masala Mix");
  assert.deepEqual(afterDirect.slice(0, -1), afterDiscount);
  assert.equal(afterDirect.at(-1).mode, "direct");
  assert.equal(Number(afterDirect.at(-1).mrp), 500);
  assert.equal(afterDirect.at(-1).shop_today, true);
  await rateOf(page, "Masala Mix", "dozen").tap();
  assert.equal(
    await page.getByLabel("MRP", { exact: true }).inputValue(),
    "500",
  );
  assert.equal(await page.getByLabel("Discount (%)").inputValue(), "");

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
  assert.equal(
    await rateOf(page, "Fixture Rakesh Special", "packet").innerText(),
    "₹437.46",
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
  await page.getByRole("button", { name: "Enter a direct rate" }).tap();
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
  await heading(page, "Edit Rate").waitFor();
  await rate.fill("73");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Purchase saved.");
  await page.waitForFunction(
    (offset) => Math.abs(window.scrollY - offset) < 8,
    scroll,
  );
  assert.match(page.url(), /q=Sample\+Pack/);

  await page.goto(base + "/mydiary?q=Fixture+New+Besan");
  await page
    .getByRole("link", { name: "Fixture New Besan, 26 kg sack", exact: true })
    .click();
  assert.match(await page.locator(".md-assigned").innerText(), /General Items/);
  await page.getByRole("link", { name: "Edit details", exact: true }).click();
  await heading(page, "Edit Product").waitFor();
  await page.getByLabel("Product Name").fill("Fixture New besan");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Product updated.");
  await page
    .getByRole("link", { name: "Fixture New besan, 26 kg sack", exact: true })
    .click();
  assert.match(await page.locator(".md-assigned").innerText(), /General Items/);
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
      "/mydiary/" + fixture.ids.chiniBag + "/rate",
      "/mydiary/" + fixture.ids.mrp + "/rate",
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
  assert.equal(
    await page.getByLabel("Category or Subcategory").inputValue(),
    "mrp/" + fixture.rakesh,
  );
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
    product + "/rate",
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
    await globalSearch.press("Enter");
    await page.waitForURL((url) => url.searchParams.get("q") === "rakesh");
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
  await page.locator("#connectivity").waitFor();
  await page.goto(home);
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
    await heading(page, "Connect to edit").waitFor();
    assert.equal(
      new URL(page.url()).pathname,
      "/mydiary/" + fixture.ids.oil + "/rate",
    );
  }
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
  await page.goto(base + "/mydiary/" + fixture.ids.mrp + "/rate");
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("name") === "discount",
  );
  await page.getByLabel("Discount (%)").fill("20");
  assert.match(await page.locator("output").innerText(), /₹400/);
  await shot("10-mrp-rate-editor");
  await page.goto(base + "/mydiary/" + fixture.ids.chiniBag + "/rate");
  await heading(page, "Edit Rate").waitFor();
  await shot("09-quick-rate-editor");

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

try {
  await mkdir(output, { recursive: true });
  fixture = await startPreviewDatabase(pglite);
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
    const approvedOilRow = await exercise(base);
    if (mode === "--phase04") await exerciseHome(base, approvedOilRow);
    console.log("Fictional screenshots saved in", output);
  }
} catch (error) {
  console.error(error.stack, error.where ?? "");
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (server && server.exitCode === null && !server.signalCode) {
    server.kill("SIGTERM");
    await once(server, "exit");
  }
  if (fixture) await fixture.close();
  await rm(buildDir, { recursive: true, force: true });
}
