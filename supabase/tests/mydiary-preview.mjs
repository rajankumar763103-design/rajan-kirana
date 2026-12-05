import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { once } from "node:events";
import { createRequire } from "node:module";
import { join, isAbsolute } from "node:path";
import { Buffer } from "node:buffer";
import console from "node:console";
import { URL } from "node:url";

export const previewKey = "sb_publishable_mydiary_fictional_fixture";
export const previewPassword = "fictional-preview-only";
const rpcNames = new Set([
  "diary_browse",
  "diary_csv_import",
  "diary_csv_export",
  "diary_add_product",
  "diary_save_entry",
  "diary_record_purchase",
  "diary_save_rates",
  "diary_set_archived",
  "diary_purchase_history",
  "diary_unit_suggestions",
  "diary_snapshot",
  "diary_snapshot_v2",
  "diary_save_category",
  "diary_preview_folder_removal",
  "diary_remove_folders",
]);
const tables = new Set([
  "shop_members",
  "selling_units",
  "diary_roots",
  "diary_folders",
  "diary_catalogue",
  "diary_active_locations",
]);
const columns = new Set([
  "id",
  "user_id",
  "role",
  "disabled_at",
  "archived_at",
  "entry_id",
  "sort_order",
]);

async function seed(db, owner, staff) {
  await db.query("insert into auth.users values ($1),($2)", [owner, staff]);
  await db.query(
    "insert into public.shop_members(user_id,role) values ($1,'owner'),($2,'staff')",
    [owner, staff],
  );
  const folder = (
    await db.query(
      "select id from public.diary_folders where seed_key='oil-refine'",
    )
  ).rows[0].id;
  const ids = {};
  const rakesh = (
    await db.query(
      "select id from public.diary_folders where seed_key='rakesh'",
    )
  ).rows[0].id;
  const purchase = async (key, name, unit, location, amount, day = -1) => {
    const id = randomUUID();
    ids[key] = id;
    await db.query(
      "select public.diary_add_product($1,$2,$3,$4,$7,(now() at time zone 'Asia/Kolkata')::date+$5::int,'direct',$6)",
      [
        id,
        name,
        unit,
        JSON.stringify(location),
        day,
        amount,
        location.some((place) => place.folder === rakesh),
      ],
    );
    return id;
  };
  await db.exec("update private.diary_write_control set enabled=true");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
    owner,
  ]);
  const r = [{ root: "rashan" }];
  await purchase("chiniKg", "Chini", "kg", r, "50", -3);
  await purchase("chiniBag", "Chini", "50 kg bag", r, "2450");
  await purchase("atta", "Atta", "30 kg bag", r, "925");
  await purchase("dal", "Arhar Dal", "kg", r, "126");
  await purchase("rice", "Chawal", "26 kg bag", r, "1190");
  await purchase("sooji", "Sooji", "kg", r, "0");
  await purchase("haldi", "Haldi 50g", "packet", [{ root: "general" }], null);
  await purchase(
    "haldi100",
    "Haldi 100g",
    "packet",
    [{ root: "general" }],
    null,
  );
  await purchase(
    "oil",
    "Sarso Tel",
    "15 litre tin",
    [{ root: "rashan", folder }, { root: "general" }],
    "1690",
  );
  await purchase(
    "snacks",
    "Jeera Biscuit",
    "120 piece carton",
    [{ root: "snacks" }],
    "410",
  );
  await purchase("duplicateOld", "Fixture Twin", "packet", r, "33", -3);
  await purchase("duplicateNew", "Fixture Twin", "packet", r, "38", -1);
  await purchase("duplicateUnknown", "Fixture Twin", "packet", r, null);
  const ordered = [ids.duplicateOld, ids.duplicateNew].sort();
  const before = await db.query(
    "select id,revision from public.diary_entries where id=any($1::uuid[]) order by id",
    [ordered],
  );
  const changes = before.rows.map((row, index) => ({
    entry: row.id,
    expected: Number(row.revision) - index,
    request: randomUUID(),
    rate_mode: "direct",
    direct_price: "39",
  }));
  await db.exec("set role authenticated");
  try {
    await assert.rejects(
      db.query("select public.diary_save_rates($1::jsonb)", [
        JSON.stringify(changes),
      ]),
      { code: "40001" },
    );
  } finally {
    await db.exec("reset role");
  }
  assert.deepEqual(
    (
      await db.query(
        "select id,revision from public.diary_entries where id=any($1::uuid[]) order by id",
        [ordered],
      )
    ).rows,
    before.rows,
  );
  const mrp = await purchase(
    "mrp",
    "Masala Mix",
    "dozen",
    [{ root: "mrp" }, { root: "rashan" }],
    null,
  );
  await purchase(
    "rakesh",
    "Rakesh Mix",
    "packet",
    [{ root: "mrp", folder: rakesh }],
    "74",
  );
  await db.query(
    `select public.diary_record_purchase($1,1,$2,
    (now() at time zone 'Asia/Kolkata')::date-4,'discount',null,500,20)`,
    [mrp, randomUUID()],
  );
  await db.query(
    "update public.diary_entries set aliases=array['sarson ka tel','mustard oil'] where id=$1",
    [ids.oil],
  );
  await db.query(
    "update public.diary_entries set legacy_amount=84,legacy_rate_at=now() where id=$1",
    [ids.haldi],
  );
  for (let i = 1; i <= 18; i++) {
    await purchase(
      "extra" + i,
      "Sample Pack " + String(i).padStart(2, "0"),
      "packet",
      r,
      String(i * 2),
    );
  }
  // The SQL wrapper must roll back the product and placements if the first rate fails.
  const rejected = randomUUID();
  await db.exec("set role authenticated");
  try {
    await assert.rejects(
      db.query(
        "select public.diary_add_product($1,'Rejected fixture','kg',$2,false,null,'direct',-1)",
        [rejected, JSON.stringify(r)],
      ),
      { code: "23514" },
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int as count from public.diary_browse('haldi 100','rashan')",
        )
      ).rows[0].count,
      1,
    );
  } finally {
    await db.exec("reset role");
  }
  assert.equal(
    (
      await db.query(
        "select count(*)::int as count from public.diary_entries where id=$1",
        [rejected],
      )
    ).rows[0].count,
    0,
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int as count from public.diary_locations where entry_id=$1",
        [rejected],
      )
    ).rows[0].count,
    0,
  );
  await db.exec("reset request.jwt.claim.sub");
  return { ids, folder, rakesh };
}

export async function startPreviewDatabase(
  packageDir,
  { hostedRoles = false } = {},
) {
  assert(isAbsolute(packageDir), "Pass an existing PGlite package path");
  const require = createRequire(join(packageDir, "package.json"));
  const { PGlite } = require("@electric-sql/pglite");
  const { pg_trgm } = require("@electric-sql/pglite/contrib/pg_trgm");
  const db = await PGlite.create({ extensions: { pg_trgm } });
  let server;
  try {
    await db.exec(`
      create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable
        as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon,authenticated;
    `);
    const migrations = new URL("../migrations/", import.meta.url);
    for (const file of (await readdir(migrations))
      .filter((name) => name.endsWith(".sql"))
      .sort()) {
      await db.exec(await readFile(new URL(file, migrations), "utf8"));
    }
    const owner = randomUUID();
    const staff = randomUUID();
    const seeded = await seed(db, owner, staff);
    const accounts = new Map();
    const secret = randomUUID();
    const users = [
      ["owner", owner],
      ["staff", staff],
      ["outsider", randomUUID()],
    ];
    if (hostedRoles) {
      for (const role of ["admin", "disabled"]) {
        const id = randomUUID();
        await db.query("insert into auth.users values ($1)", [id]);
        await db.query(
          "insert into public.shop_members (user_id,role,disabled_at) values ($1,$2,case when $2='staff' then now() end)",
          [id, role === "admin" ? "admin" : "staff"],
        );
        users.push([role, id]);
      }
    }
    for (const [name, id] of users) {
      const email = name + "@fixture.invalid";
      const user = {
        id,
        email,
        aud: "authenticated",
        role: "authenticated",
        app_metadata: {},
        user_metadata: {},
      };
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const encode = (value) =>
        Buffer.from(JSON.stringify(value)).toString("base64url");
      const header = encode({ alg: "HS256", typ: "JWT" });
      const payload = encode({
        sub: id,
        aud: "authenticated",
        role: "authenticated",
        exp,
        email,
      });
      const unsigned = header + "." + payload;
      const token =
        unsigned +
        "." +
        createHmac("sha256", secret).update(unsigned).digest("base64url");
      accounts.set(email, { token, user, exp });
    }
    let failBatch = false;
    server = createServer(async (request, response) => {
      const send = (status, data) => {
        response.writeHead(status, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        });
        response.end(JSON.stringify(data));
      };
      try {
        if (request.headers.apikey !== previewKey)
          return send(403, { message: "Fixture API only" });
        const url = new URL(request.url, "http://127.0.0.1");
        const path = url.pathname;
        const body =
          request.method === "POST"
            ? JSON.parse((await Array.fromAsync(request)).join("") || "{}")
            : {};
        const actor = [...accounts.values()].find(
          (a) => request.headers.authorization === "Bearer " + a.token,
        );
        if (path === "/auth/v1/token") {
          const account = accounts.get(body.email);
          if (!account || body.password !== previewPassword)
            return send(400, { message: "Invalid fixture account" });
          return send(200, {
            access_token: account.token,
            refresh_token: randomUUID(),
            token_type: "bearer",
            expires_in: 3600,
            expires_at: account.exp,
            user: account.user,
          });
        }
        if (path === "/auth/v1/user")
          return send(
            actor ? 200 : 401,
            actor?.user ?? { message: "No fixture session" },
          );
        if (path === "/auth/v1/logout") return send(200, {});
        const prefix = "/rest/v1/";
        if (!path.startsWith(prefix))
          return send(404, { message: "Unknown fixture route" });
        const resource = path.slice(prefix.length);
        if (resource === "rpc/diary_save_rates" && actor && failBatch) {
          failBatch = false;
          return send(503, { message: "Simulated save outage" });
        }
        const data = await db.transaction(async (tx) => {
          await tx.exec(
            actor ? "set local role authenticated" : "set local role anon",
          );
          await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
            actor?.user.id ?? "",
          ]);
          if (resource.startsWith("rpc/")) {
            const name = resource.slice(4);
            const args = Object.entries(body);
            if (
              !rpcNames.has(name) ||
              args.some(([key]) => !/^[a-z_]+$/.test(key))
            )
              throw new Error("Unsupported fixture RPC");
            const values = args.map(([key, value]) =>
              key === "locations" || key === "changes" || key === "batch"
                ? JSON.stringify(value)
                : value,
            );
            const signature = args
              .map(([key], index) => key + "=>$" + (index + 1))
              .join(",");
            if (name === "diary_browse" || name === "diary_unit_suggestions") {
              return (
                await tx.query(
                  "select to_jsonb(result) as row from public." +
                    name +
                    "(" +
                    signature +
                    ") result",
                  values,
                )
              ).rows.map((result) => result.row);
            }
            return (
              await tx.query(
                "select to_jsonb(public." +
                  name +
                  "(" +
                  signature +
                  ")) as value",
                values,
              )
            ).rows[0].value;
          }
          if (!tables.has(resource))
            throw new Error("Unsupported fixture relation");
          const conditions = [];
          const parameters = [];
          for (const [key, value] of url.searchParams) {
            if (key === "select" || key === "order") continue;
            if (!columns.has(key))
              throw new Error("Unsupported fixture filter: " + key);
            if (value === "is.null") conditions.push(key + " is null");
            else if (value.startsWith("eq.")) {
              parameters.push(value.slice(3));
              conditions.push(key + "=$" + parameters.length);
            } else if (key === "id" && /^in\.\([a-f0-9,-]+\)$/.test(value)) {
              parameters.push(value.slice(4, -1).split(","));
              conditions.push("id=any($" + parameters.length + "::uuid[])");
            } else throw new Error("Unsupported fixture comparison");
          }
          const ordered = [
            ...(url.searchParams.get("order") ?? "").matchAll(
              /(?:^|,)([a-z_]+)\.asc/g,
            ),
          ]
            .map((match) => match[1])
            .filter((name) => columns.has(name));
          const where = conditions.length
            ? " where " + conditions.join(" and ")
            : "";
          const order = ordered.length ? " order by " + ordered.join(",") : "";
          const result = (
            await tx.query(
              "select to_jsonb(t) as row from (select * from public." +
                resource +
                where +
                order +
                ") t",
              parameters,
            )
          ).rows.map((item) => item.row);
          return String(request.headers.accept).includes("vnd.pgrst.object")
            ? (result[0] ?? null)
            : result;
        });
        send(200, data);
      } catch (error) {
        console.error("Isolated API error", error.code, error.message);
        send(error.code === "42501" ? 403 : 400, {
          code: error.code,
          message: error.message,
        });
      }
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    return {
      ...seeded,
      url: "http://127.0.0.1:" + server.address().port,
      close: async () => {
        await new Promise((resolve) => server.close(resolve));
        await db.close();
      },
      failNextRateBatch: () => {
        failBatch = true;
      },
      db,
    };
  } catch (error) {
    server?.close();
    await db.close();
    throw error;
  }
}
