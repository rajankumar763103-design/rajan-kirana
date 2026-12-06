import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import process from "node:process";
import { URL } from "node:url";
import { resolveNotebookMode } from "../app/_supabase/notebook-mode.ts";

const site = "https://notebook.fixture.invalid";
const host = "notebook.fixture.invalid";
const project = "https://abcdefghijklmnopqrst.supabase.co";
const siteId = "10000000-0000-4000-8000-000000000001";
const config = { url: project, publishableKey: "sb_publishable_fixture" };
const approved = {
  hosted: "1",
  productionBuild: true,
  approvedSite: site,
  recoveryOrigin: site,
  approvedProject: project,
  approvedSiteId: siteId,
  buildSite: site,
  buildSiteId: siteId,
  platformSite: site,
  platformSiteId: siteId,
};

test("hosted access requires a production artifact, explicit opt-in and exact trusted bindings", () => {
  assert.deepEqual(resolveNotebookMode(config, approved, host), {
    kind: "hosted",
    siteOrigin: site,
  });
  for (const invalid of [
    { hosted: undefined },
    { hosted: "true" },
    { productionBuild: false },
    { preview: "1" },
    { approvedSite: undefined },
    { approvedProject: undefined },
    { approvedSiteId: undefined },
    { approvedSiteId: "arbitrary", platformSiteId: "arbitrary" },
    { buildSite: undefined },
    { buildSite: "https://another.fixture.invalid" },
    { buildSiteId: undefined },
    { buildSiteId: "20000000-0000-4000-8000-000000000002" },
    { platformSiteId: "20000000-0000-4000-8000-000000000002" },
    { platformSiteId: undefined },
    { platformSite: undefined },
    { platformSite: "https://preview--notebook.fixture.invalid" },
    { recoveryOrigin: undefined },
    { recoveryOrigin: "https://another.fixture.invalid" },
    { approvedSite: site + "/redirect" },
    { approvedSite: site + "?allow=1" },
    { approvedSite: "https://name@" + host },
    { approvedProject: project + "/rest/v1" },
  ])
    assert.equal(
      resolveNotebookMode(config, { ...approved, ...invalid }, host).kind,
      "disabled",
    );
  for (const wrong of [
    null,
    "preview--" + host,
    host + ":443",
    host + ",other.fixture.invalid",
  ])
    assert.equal(resolveNotebookMode(config, approved, wrong).kind, "disabled");
  for (const invalid of [
    null,
    { ...config, url: "https://other.fixture.invalid" },
    { ...config, url: project + "/?allow=1" },
    { ...config, publishableKey: "sb_secret_fixture" },
  ])
    assert.equal(resolveNotebookMode(invalid, approved, host).kind, "disabled");
});

test("Netlify Proxy recognizes the bound artifact without Functions runtime metadata", () => {
  const edge = {
    ...approved,
    platformSite: undefined,
    platformSiteId: undefined,
  };
  assert.equal(resolveNotebookMode(config, edge, host, false).kind, "hosted");
  assert.equal(resolveNotebookMode(config, edge, host).kind, "disabled");
  assert.equal(
    resolveNotebookMode(
      config,
      { ...edge, buildSiteId: undefined },
      host,
      false,
    ).kind,
    "disabled",
  );
});

test("loopback preview remains opt-in, and mixed mode cannot enable it", () => {
  const fixture = { ...config, url: "http://127.0.0.1:3210" };
  const preview = { preview: "1", productionBuild: false };
  assert.equal(
    resolveNotebookMode(fixture, preview, "127.0.0.1:3000").kind,
    "preview",
  );
  for (const url of [
    project,
    "http://localhost:3210",
    "http://127.0.0.1",
    "http://127.0.0.1:3210?x=1",
  ])
    assert.equal(
      resolveNotebookMode({ ...fixture, url }, preview, host).kind,
      "disabled",
    );
  assert.equal(
    resolveNotebookMode(fixture, { ...preview, hosted: "1" }, host).kind,
    "disabled",
  );
  assert.equal(
    resolveNotebookMode(fixture, { ...preview, productionBuild: true }, host)
      .kind,
    "disabled",
  );
});

test("Netlify build seal ignores externally set overrides and preview contexts", () => {
  for (const [settings, expected] of [
    [{}, "0"],
    [{ NETLIFY: "true", CONTEXT: "production" }, "1"],
    [{ NETLIFY: "true", CONTEXT: "deploy-preview" }, "0"],
    [{ NETLIFY: "true", CONTEXT: "branch-deploy" }, "0"],
    [
      {
        NETLIFY: "true",
        CONTEXT: "production",
        NETLIFY_PREVIEW_SERVER: "true",
      },
      "0",
    ],
    [{ CONTEXT: "production" }, "0"],
  ]) {
    const run = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        "import config from './next.config.mjs'; console.log(JSON.stringify(config.env))",
      ],
      {
        env: {
          MYDIARY_NETLIFY_PRODUCTION_BUILD: "1",
          MYDIARY_NETLIFY_BUILD_SITE_URL: "https://ignored.fixture.invalid",
          MYDIARY_NETLIFY_BUILD_SITE_ID: "ignored",
          URL: site,
          SITE_ID: siteId,
          ...settings,
        },
        encoding: "utf8",
      },
    );
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(JSON.parse(run.stdout), {
      MYDIARY_NETLIFY_PRODUCTION_BUILD: expected,
      MYDIARY_NETLIFY_BUILD_SITE_URL: expected === "1" ? site : "",
      MYDIARY_NETLIFY_BUILD_SITE_ID: expected === "1" ? siteId : "",
    });
  }
});

test("worker precaches public assets and never replaces a navigation denial", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const handlers = new Map();
  const cached = [];
  let updated = false;
  let status = 404;
  const FakeRequest = class {
    constructor(url, options) {
      this.url = url;
      Object.assign(this, options);
    }
  };
  runInNewContext(
    await readFile(new URL("../public/diary-sw.js", import.meta.url), "utf8"),
    {
      URL,
      Request: FakeRequest,
      self: {
        location: { origin: site },
        addEventListener: (name, handler) => handlers.set(name, handler),
        skipWaiting: async () => {
          assert(cached.length > 0);
          updated = true;
        },
      },
      caches: {
        open: async () => ({ addAll: (requests) => cached.push(...requests) }),
        match: async (path) => ({ path }),
      },
      fetch: async () => ({ status }),
    },
  );
  let installation;
  handlers.get("install")({
    waitUntil: (pending) => {
      installation = pending;
    },
  });
  await installation;
  assert(updated);
  assert(cached.some((request) => request.url === "/diary.html"));
  assert(
    cached.every(
      (request) =>
        request.credentials === "same-origin" && request.redirect === "error",
    ),
  );
  async function navigate(path) {
    let response;
    handlers.get("fetch")({
      request: { method: "GET", mode: "navigate", url: site + path },
      respondWith: (pending) => {
        response = pending;
      },
    });
    return response;
  }
  for (const path of ["/mydiary", "/diary.html", "/diary.html?notebook=1"]) {
    for (const denial of [401, 403, 404]) {
      status = denial;
      assert.equal((await navigate(path)).status, denial);
    }
  }
  status = 503;
  assert.equal((await navigate("/diary.html")).path, "/diary.html");
  assert.equal((await navigate("/mydiary/home")).path, "/mydiary-offline.html");
  assert.equal(
    (await navigate("/diary.html?notebook=1")).path,
    "/mydiary-offline.html",
  );
});
