/* global fetch, AbortSignal, document, innerWidth, window */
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

const [pglite, playwright, output] = process.argv.slice(2);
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
  await page.screenshot({
    path: join(output, name + ".png"),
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

async function signIn(page, base, name) {
  await page.goto(base + "/sign-in");
  await page.locator('input[type="email"]').fill(name + "@fixture.invalid");
  await page.locator('input[type="password"]').fill(previewPassword);
  await page.locator('main button[type="submit"]').click();
  await page.waitForURL("**/diary.html*");
}

async function exercise(base) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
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
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Purchase saved.");
  assert.match(page.url(), /q=chini/);
  assert.match(await rateOf(page, "Chini", "kg").innerText(), /₹50/);
  assert.match(await rateOf(page, "Chini", "50 kg bag").innerText(), /₹2,475/);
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
  await page
    .getByLabel("Purchase date")
    .fill(new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10));
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Purchase saved.");
  assert.match(await rateOf(page, "Chini", "50 kg bag").innerText(), /₹2,475/);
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
  await rate.fill("2405");
  await page.getByLabel("Reason for correction").fill("Fixture correction");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await status(page, "Correction saved.");
  assert.match(await rateOf(page, "Chini", "50 kg bag").innerText(), /₹2,475/);
  await page
    .getByRole("link", { name: "Chini, 50 kg bag", exact: true })
    .click();
  await page.getByText("Fixture correction", { exact: true }).waitFor();
  assert.match(await page.locator(".md-history").innerText(), /Corrected/);

  await page.goto(base + "/mydiary?q=Masala");
  await rateOf(page, "Masala Mix", "dozen").click();
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("name") === "amount",
  );
  assert.equal(
    await page.getByLabel("MRP", { exact: true }).inputValue(),
    "500",
  );
  await page.getByLabel("Rate type").selectOption("discount");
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

  await page.goto(base + "/mydiary?q=Sample+Pack");
  const target = rateOf(page, "Sample Pack 14", "packet");
  await target.scrollIntoViewIfNeeded();
  const scroll = await page.evaluate(() => window.scrollY);
  assert(scroll > 200);
  await target.click();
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
    "PASS: signed-out routes, daily flows, archive, stale/failure handling, scroll restoration and 320/360/390 px",
  );
}

try {
  await mkdir(output, { recursive: true });
  fixture = await startPreviewDatabase(pglite);
  const base = await buildAndStart();
  browser = await chromium.launch({
    executablePath:
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
    chromiumSandbox: true,
  });
  await exercise(base);
  console.log("Fictional screenshots saved in", output);
} catch (error) {
  console.error(error.message, error.where ?? "");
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
