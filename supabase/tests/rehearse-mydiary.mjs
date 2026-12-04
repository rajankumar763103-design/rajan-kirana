// Run with Node 24 and the path to an existing PGlite package. All databases are in memory.
import assert from "node:assert/strict";
import console from "node:console";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { isAbsolute, join } from "node:path";
import process from "node:process";
import { URL } from "node:url";
import { randomUUID } from "node:crypto";

const packageDir = process.argv[2];
assert(
  packageDir && isAbsolute(packageDir),
  "Pass the absolute path of an existing PGlite package",
);
const require = createRequire(join(packageDir, "package.json"));
const { PGlite } = require("@electric-sql/pglite");
const { pg_trgm } = require("@electric-sql/pglite/contrib/pg_trgm");
const fixture = JSON.parse(
  await readFile(
    new URL("../../tests/fixtures/mydiary-phase-05-1.json", import.meta.url),
  ),
);
assert(fixture.fictional);
const cases = Object.fromEntries(fixture.cases.map((item) => [item.id, item]));

const baseline = [
  ["20261129040100_catalogue_foundation"],
  ["20261129040200_initial_categories"],
  ["20261201050100_catalogue_search"],
  ["20261201060100_mobile_price_register", "catalogue", "mobile_register"],
  ["20261202070100_purchase_rate_diary", "purchase_diary"],
  ["20261202080100_offline_diary", "offline_diary"],
  ["20261202090100_admin_csv_backup", "admin_csv_backup"],
];
const model = await migration("20261204050200_mydiary_model");
const mapping = await migration("20261204050201_mydiary_legacy_mapping");
const actors = Object.fromEntries(
  ["owner", "admin", "staff", "disabled", "nonmember"].map((role) => [
    role,
    randomUUID(),
  ]),
);
const databases = [];

async function migration(name) {
  return readFile(
    new URL("../migrations/" + name + ".sql", import.meta.url),
    "utf8",
  );
}

async function open(archive) {
  const db = await PGlite.create({
    extensions: { pg_trgm },
    loadDataDir: archive,
  });
  databases.push(db);
  return db;
}

async function rows(db, sql, params) {
  return (await db.query(sql, params)).rows;
}

async function scalar(db, sql, params) {
  const result = await rows(db, sql, params);
  assert.equal(result.length, 1, "Expected one database result row");
  return Object.values(result[0])[0];
}

async function as(db, actor, run) {
  await db.exec(
    actor === "anonymous" ? "set role anon" : "set role authenticated",
  );
  try {
    await rows(db, "select set_config('request.jwt.claim.sub',$1,false)", [
      actors[actor] ?? "",
    ]);
    return await run();
  } finally {
    await db.exec("reset role");
    await db.exec("reset request.jwt.claim.sub");
  }
}

function rejects(run, code) {
  return assert.rejects(
    run,
    (error) => error.code === code,
    "Expected SQLSTATE " + code,
  );
}

const legacyTables = [
  "categories",
  "subcategories",
  "products",
  "variants",
  "selling_units",
  "variant_selling_units",
  "unit_prices",
  "purchase_rates",
  "price_history",
  "product_aliases",
  "shop_members",
  "brand_purchase_defaults",
  "auth.users",
];
const newTables = [
  "private.diary_write_control",
  "diary_roots",
  "diary_folders",
  "diary_entries",
  "diary_locations",
  "diary_purchases",
  "private.diary_legacy_map",
  "private.diary_approved_packs",
  "private.diary_approved_rates",
  "private.diary_approved_rakesh",
];

async function fingerprints(db, tables) {
  const result = {};
  for (const table of tables) {
    const qualified = table.includes(".") ? table : "public." + table;
    result[table] = await scalar(
      db,
      `select md5(coalesce(string_agg(to_jsonb(t)::text, '|' order by to_jsonb(t)::text collate "C"),'')) from ${qualified} t`,
    );
  }
  return result;
}

async function init(db) {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to anon,authenticated;
    alter default privileges in schema public grant all on tables to anon,authenticated;
    alter default privileges in schema public grant all on sequences to anon,authenticated;
    alter default privileges in schema public grant execute on functions to anon,authenticated;
  `);
  for (const [file, ...suites] of baseline) {
    await db.exec(await migration(file));
    for (const suite of suites) {
      await db.exec(
        await readFile(new URL(suite + ".sql", import.meta.url), "utf8"),
      );
      console.log("PASS existing SQL suite", suite);
    }
  }
  for (const [role, id] of Object.entries(actors)) {
    await rows(db, "insert into auth.users values ($1)", [id]);
    if (role !== "nonmember") {
      await rows(
        db,
        "insert into public.shop_members(user_id,role,disabled_at) values ($1,$2,case when $3 then now() end)",
        [id, role === "disabled" ? "staff" : role, role === "disabled"],
      );
    }
  }
}

async function seedLegacy(db) {
  const product = (slug, name, category) =>
    scalar(
      db,
      "insert into public.products(category_id,slug,name_en) select id,$1,$2 from public.categories where slug=$3 returning id",
      [slug, name, category],
    );
  const variant = (
    id,
    code,
    unit,
    label = null,
    size = null,
    archived = false,
  ) =>
    scalar(
      db,
      `
    insert into public.variants(product_id,code,base_unit_id,label_en,size_value,size_unit_id,archived_at)
    select $1,$2,b.id,$3,$4,s.id,case when $5 then now() end
    from public.selling_units b left join public.selling_units s on s.code='g' and $4::numeric is not null
    where b.code=$6 returning id`,
      [id, code, label, size, archived, unit],
    );
  const direct = (id, amount, quantity, unit, packing = null) =>
    rows(
      db,
      `
    insert into public.purchase_rates(variant_id,mode,direct_amount,quantity,quantity_unit_id,packing_id)
    values ($1,'direct',$2,$3,(select id from public.selling_units where code=$4),
      (select id from public.selling_units where code=$5))`,
      [id, amount, quantity, unit, packing],
    );
  await db.exec(`insert into public.selling_units(code,name_en,name_hi)
    values ('fixture-bag-50','50 kg bag','Fixture bag'),('fixture-crate','crate','Fixture crate')`);
  const chini = await product(
    "fixture-chini",
    cases.F01.input.display_name,
    "rasan",
  );
  const kg = await variant(chini, "fixture-kg", "kg");
  const bag = await variant(chini, "fixture-bag", "fixture-bag-50");
  await direct(kg, "50.00", 1, "kg");
  await direct(bag, "2400.00", 1, "fixture-bag-50");
  await rows(
    db,
    "update public.purchase_rates set direct_amount=2450 where variant_id=$1",
    [bag],
  );

  const haldi = await product("fixture-haldi", "Fixture Haldi", "rasan");
  for (const alias of cases.F02.input.source_aliases) {
    await rows(
      db,
      "insert into public.product_aliases(product_id,alias) values ($1,$2)",
      [haldi, alias],
    );
  }
  for (const item of cases.F02.input.variants) {
    const id = await variant(
      haldi,
      "fixture-" + item.size,
      "packet",
      item.size + "g",
      item.size,
      item.archived,
    );
    await direct(id, item.purchase_amount, 1, "packet");
  }
  const variantless = await product(
    "fixture-loose-spice",
    "Fixture Loose Spice",
    "general-items",
  );
  const confirmed = await product(
    "fixture-rakesh-blend",
    "Fixture Rakesh Blend",
    "rakesh-masala",
  );
  const broad = await product(
    "fixture-other-blend",
    "Fixture Other Blend",
    "rakesh-masala",
  );
  const zero = await variant(broad, "fixture-zero", "packet");
  await direct(zero, "0.00", 1, "packet");
  const dozen = await scalar(
    db,
    `insert into public.variant_selling_units(variant_id,base_unit_id,unit_id)
    select v.id,v.base_unit_id,u.id from public.variants v cross join public.selling_units u
    where v.id=$1 and u.code='dozen' returning id`,
    [zero],
  );
  await rows(
    db,
    "update public.unit_prices set mrp=900 where variant_selling_unit_id=$1",
    [dozen],
  );
  await rows(
    db,
    `update public.unit_prices q set mrp=60 from public.variant_selling_units s
    where q.variant_selling_unit_id=s.id and s.variant_id=$1 and s.unit_id=s.base_unit_id`,
    [kg],
  );

  const legacy = await variant(
    await product("fixture-legacy-crate", "Fixture Crate", "daily-use"),
    "fixture-crate",
    "packet",
  );
  await direct(
    legacy,
    cases.F06.input.legacy_total,
    null,
    null,
    "fixture-crate",
  );
  const box = await scalar(
    db,
    `
    insert into public.variant_selling_units(variant_id,base_unit_id,unit_id,pack_slot,packing_explicit)
    select v.id,v.base_unit_id,u.id,gen_random_uuid(),true from public.variants v cross join public.selling_units u
    where v.id=$1 and u.code='box' returning id`,
    [legacy],
  );
  const carton = await scalar(
    db,
    `
    insert into public.variant_selling_units(variant_id,base_unit_id,unit_id,pack_slot,packing_explicit,packing_quantity,packing_unit_id)
    select v.id,v.base_unit_id,u.id,gen_random_uuid(),true,120,p.id from public.variants v
    cross join public.selling_units u cross join public.selling_units p
    where v.id=$1 and u.code='carton' and p.code='piece' returning id`,
    [legacy],
  );
  await rows(
    db,
    "update public.unit_prices set wholesale_price=1100 where variant_selling_unit_id=$1",
    [box],
  );
  await rows(
    db,
    "update public.unit_prices set wholesale_price=900 where variant_selling_unit_id=$1",
    [carton],
  );
  const held = await product(
    "fixture-placement-review",
    "Fixture Placement Review",
    "daily-use",
  );
  // A leaf on a moved root cannot be automatically nested under the new folder.
  await rows(
    db,
    `with leaf as (
    insert into public.subcategories(category_id,slug,name_en,name_hi)
    select category_id,'fixture-nested','Fixture legacy leaf','Fixture legacy leaf' from public.products where id=$1
    returning id)
    update public.products set subcategory_id=(select id from leaf) where id=$1`,
    [held],
  );
  return {
    kg,
    bag,
    haldi,
    variantless,
    confirmed,
    zero,
    legacy,
    box,
    carton,
    held,
  };
}

function mapped(db, kind, source) {
  return scalar(
    db,
    "select entry_id from private.diary_legacy_map where source_key=$1",
    [kind + ":" + source],
  );
}

async function rehearsal() {
  const db = await open();
  console.log(await scalar(db, "show server_version"));
  await init(db);
  const source = await seedLegacy(db);
  const legacyBefore = await fingerprints(db, legacyTables);
  const v1Read = () =>
    as(db, "owner", async () => [
      await scalar(db, "select public.diary_snapshot()-'generatedAt'"),
      await scalar(db, "select public.catalogue_csv_export()"),
    ]);
  const v1Before = await v1Read();
  const failureDb = await open(await db.dumpDataDir("gzip"));
  await failureDb.exec(
    "update public.categories set archived_at=now() where slug='rasan'",
  );
  await rejects(() => failureDb.exec(model), "P0001");
  await failureDb.exec("rollback");
  assert.equal(
    await scalar(failureDb, "select to_regclass('public.diary_roots')"),
    null,
  );
  await failureDb.exec(
    "update public.categories set archived_at=null where slug='rasan'",
  );
  await failureDb.exec(model);
  assert.equal(
    await scalar(failureDb, "select count(*)::int from public.diary_roots"),
    6,
  );
  console.log("PASS failed schema migration rolls back and can be retried");

  await db.exec(model);
  await db.exec(mapping);
  assert.equal(
    await scalar(db, "select count(*)::int from public.diary_entries"),
    0,
  );
  const approveSources = async (database) => {
    await rows(
      database,
      "insert into private.diary_approved_packs values ($1,'120 piece carton','Fixture approved carton')",
      [source.carton],
    );
    await rows(
      database,
      "insert into private.diary_approved_rakesh values ($1,'Fixture approved identity')",
      ["product-only:" + source.confirmed],
    );
  };
  await approveSources(db);
  const first = await scalar(db, "select private.diary_backfill()");
  assert.equal(first.checked, 11);
  assert.equal(first.created, first.checked);
  const after = await fingerprints(db, newTables);
  assert.deepEqual(await scalar(db, "select private.diary_backfill()"), {
    ...first,
    created: 0,
  });
  assert.deepEqual(await fingerprints(db, newTables), after);
  assert.deepEqual(await fingerprints(db, legacyTables), legacyBefore);
  assert.deepEqual(await v1Read(), v1Before);
  await failureDb.exec(mapping);
  await approveSources(failureDb);
  await scalar(failureDb, "select private.diary_backfill()");
  const identifiers = (target) =>
    rows(
      target,
      "select source_key,entry_id from private.diary_legacy_map order by source_key",
    );
  assert.deepEqual(await identifiers(failureDb), await identifiers(db));

  await db.exec("begin");
  await db.exec(`insert into public.products(category_id,slug,name_en)
    select id,'fixture-rollback','Fixture Rollback' from public.categories where slug='rasan'`);
  await rows(
    db,
    "update public.purchase_rates set direct_amount=49 where variant_id=$1",
    [source.kg],
  );
  await db.exec("savepoint before_backfill");
  await rejects(() => scalar(db, "select private.diary_backfill()"), "40001");
  await db.exec("rollback to before_backfill");
  assert.deepEqual(await fingerprints(db, newTables), after);
  await db.exec("rollback");
  console.log(
    "PASS populated backfill, rerun, mid-backfill rollback, legacy fingerprints and v1 read compatibility",
  );

  await as(db, "owner", async () => {
    await rejects(
      () =>
        scalar(
          db,
          "select public.diary_save_category('mrp',null,1,'Fixture closed gate',6)",
        ),
      "55000",
    );
    await rejects(
      () => db.exec("update private.diary_write_control set enabled=true"),
      "42501",
    );
  });
  await db.exec("update private.diary_write_control set enabled=true");
  await rejects(() => scalar(db, "select private.diary_backfill()"), "55000");
  console.log(
    "PASS expansion stays read-only and backfill requires the write gate closed",
  );
  await runCases(db, source);
  assert.deepEqual(await fingerprints(db, legacyTables), legacyBefore);
  const restore = await open(await db.dumpDataDir("gzip"));
  assert.deepEqual(
    await fingerprints(restore, [...legacyTables, ...newTables]),
    await fingerprints(db, [...legacyTables, ...newTables]),
  );
  const readV2 = (target) =>
    as(target, "staff", () =>
      scalar(target, "select public.diary_snapshot_v2()-'generatedAt'"),
    );
  assert.deepEqual(await readV2(restore), await readV2(db));
  await as(restore, "anonymous", () =>
    rejects(
      () => scalar(restore, "select public.diary_snapshot_v2()"),
      "42501",
    ),
  );
  console.log(
    "PASS disposable data-directory restore, row fingerprints, snapshot and grants",
  );
}

async function runCases(db, source) {
  const kg = await mapped(db, "variant", source.kg);
  const bag = await mapped(db, "variant", source.bag);
  const variantless = await mapped(db, "product-only", source.variantless);
  const confirmed = await mapped(db, "product-only", source.confirmed);
  const zero = await mapped(db, "variant", source.zero);
  const ambiguous = await mapped(db, "variant", source.legacy);
  const carton = await mapped(db, "confirmed-pack", source.carton);
  const held = await mapped(db, "product-only", source.held);
  const folder = (key) =>
    scalar(db, "select id from public.diary_folders where seed_key=$1", [key]);
  const rakesh = await folder("rakesh");
  const daily = await folder("daily-use");
  const cosmetics = await folder("cosmetics");
  const revision = (id) =>
    scalar(db, "select revision::int from public.diary_entries where id=$1", [
      id,
    ]);
  const read = (id) =>
    rows(
      db,
      "select id,amount::text,purchase_date::text,mrp_enabled,remembered_mrp::text from public.diary_catalogue where id=$1",
      [id],
    );
  const countHistory = (id) =>
    scalar(
      db,
      "select count(*)::int from public.diary_purchases where entry_id=$1",
      [id],
    );
  const save = (
    id,
    name,
    unit,
    locations,
    expected = null,
    confirmation = false,
  ) =>
    scalar(db, "select public.diary_save_entry($1,$2,$3,$4,$5,$6)", [
      id,
      expected,
      name,
      unit,
      locations ? JSON.stringify(locations) : null,
      confirmation,
    ]);
  const write = (id, expected, options = {}) =>
    scalar(
      db,
      "select public.diary_record_purchase($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",
      [
        id,
        expected,
        options.request ?? randomUUID(),
        options.date ?? null,
        options.mode ?? "direct",
        options.amount ?? null,
        options.mrp ?? null,
        options.discount ?? null,
        options.kind ?? "purchase",
        options.target ?? null,
        options.reason ?? null,
        options.confirm ?? false,
      ],
    );
  const make = async (
    name,
    unit = "packet",
    locations = [{ root: "rashan" }],
    confirmation = false,
  ) => {
    const id = randomUUID();
    assert.equal(
      Number(await save(id, name, unit, locations, null, confirmation)),
      1,
    );
    return id;
  };
  const day = (n) =>
    scalar(
      db,
      "select (((statement_timestamp() at time zone 'Asia/Kolkata')::date)+$1::int)::text",
      [n],
    );
  const [today, yesterday, earlier, earliest, future] = await Promise.all(
    [0, -1, -2, -3, 1].map(day),
  );

  await as(db, "staff", async () => {
    assert.notEqual(kg, bag);
    const chini = await rows(
      db,
      "select id,unit_label,amount::text from public.diary_search('Fixture Chini') order by unit_label",
    );
    assert.deepEqual(
      chini.map((row) => [row.id, row.unit_label, Number(row.amount)]),
      [
        [bag, "50 kg bag", 2450],
        [kg, "kg", 50],
      ],
    );
    await write(bag, 1, { amount: "2475.00", confirm: true });
    assert.equal(Number((await read(kg))[0].amount), 50);
    assert.equal(Number((await read(bag))[0].amount), 2475);
    assert.equal(await countHistory(kg), 0);
    assert.equal(await countHistory(bag), 1);
    const bagHistory = await scalar(
      db,
      "select public.diary_purchase_history($1)",
      [bag],
    );
    assert.equal(bagHistory.events.length, 1);
    assert.equal(bagHistory.legacyChanges.length, 1);
    assert.equal(bagHistory.legacyChanges[0].previous.amount, "2400.00");
    assert.equal(bagHistory.legacyChanges[0].next.amount, "2450");
    assert(!Object.hasOwn(bagHistory.legacyChanges[0].next, "purchaseDate"));
    assert.equal(
      Number(
        await scalar(
          db,
          "select verified_mrp from public.diary_catalogue where id=$1",
          [kg],
        ),
      ),
      60,
    );
    await rejects(
      () => save(bag, "Fixture Chini", "30 kg bag", null, 2),
      "22023",
    );
    for (const term of ["hal", "फिक्चर हल्दी"]) {
      const sizes = await rows(
        db,
        "select display_name,amount::text from public.diary_search($1)",
        [term],
      );
      assert.deepEqual(
        sizes.map((row) => [row.display_name, Number(row.amount)]),
        [
          ["Fixture Haldi 100g", 39],
          ["Fixture Haldi 50g", 22],
        ],
      );
    }
    assert.equal((await read(variantless))[0].amount, null);
    assert.equal(
      await scalar(
        db,
        "select unit_label from public.diary_entries where id=$1",
        [variantless],
      ),
      null,
    );
    assert.equal(await countHistory(variantless), 0);
    for (const unit of cases.F03.input.unit_labels) {
      const created = await make("Fixture Custom Unit", unit);
      assert.equal(
        await scalar(
          db,
          "select unit_label from public.diary_entries where id=$1",
          [created],
        ),
        unit,
      );
    }
    const suggestions = await rows(
      db,
      "select unit_label from public.diary_unit_suggestions()",
    );
    assert.equal(
      suggestions.filter(
        (row) =>
          row.unit_label.toLowerCase().replace(/\s+/g, " ").trim() ===
          "26 kg bag",
      ).length,
      1,
    );
    assert.equal(
      (
        await rows(
          db,
          "select id from public.diary_search('Fixture Custom Unit')",
        )
      ).length,
      6,
    );
  });
  console.log(
    "PASS F01–F03 independent legacy entries, aliases, unknown fields, and unit suggestions",
  );

  const mrpRoot = await scalar(
    db,
    "select id from public.diary_roots where root_key='mrp'",
  );
  assert.equal(
    mrpRoot,
    await scalar(
      db,
      "select id from public.categories where slug='rakesh-masala'",
    ),
  );
  await as(db, "admin", async () => {
    await save(
      confirmed,
      "Fixture Rakesh Blend",
      "packet",
      [{ root: "mrp", folder: rakesh }, { root: "rashan" }],
      1,
    );
    assert.equal(
      await scalar(db, "select public.diary_save_category('mrp',null,1,$1,6)", [
        cases.F04.input.rename_mrp_root_to,
      ]),
      mrpRoot,
    );
  });
  await as(db, "staff", async () => {
    const matches = await rows(
      db,
      "select id,mrp_enabled from public.diary_search('Blend')",
    );
    assert.deepEqual(matches, [
      { id: zero, mrp_enabled: true },
      { id: confirmed, mrp_enabled: true },
    ]);
    assert.deepEqual(
      await rows(
        db,
        "select entry_id from public.diary_active_locations where folder_id=$1",
        [rakesh],
      ),
      [{ entry_id: confirmed }],
    );
    await rejects(
      () =>
        make("Fixture Unconfirmed", "packet", [
          { root: "mrp", folder: rakesh },
        ]),
      "42501",
    );
    await make(
      "Fixture Confirmed New",
      "packet",
      [{ root: "mrp", folder: rakesh }],
      true,
    );
    assert.equal(Number((await read(zero))[0].amount), 0);
    assert.equal((await read(zero))[0].purchase_date, null);
    assert.equal((await read(zero))[0].remembered_mrp, null);
    assert.equal(
      await scalar(
        db,
        `select e.legacy_rate_at is not distinct from p.rate_at
      from public.diary_entries e join public.purchase_rates p on p.variant_id=$2 where e.id=$1`,
        [kg, source.kg],
      ),
      true,
    );
    await write(kg, 1, { date: earliest, amount: "47.00" });
    assert.equal(Number((await read(kg))[0].amount), 50);
    assert.equal(
      await scalar(
        db,
        "select eligible from public.diary_purchases where entry_id=$1",
        [kg],
      ),
      false,
    );
    assert.equal((await read(ambiguous))[0].amount, null);
    assert.equal((await read(carton))[0].amount, null);
    assert.equal(
      (
        await scalar(db, "select public.diary_purchase_history($1)", [
          ambiguous,
        ])
      ).legacyObservation,
      null,
    );
    assert.equal(
      (await scalar(db, "select public.diary_purchase_history($1)", [carton]))
        .legacyObservation,
      null,
    );
    assert.equal(
      await scalar(
        db,
        "select unit_label from public.diary_entries where id=$1",
        [carton],
      ),
      "120 piece carton",
    );
    assert.equal((await read(held)).length, 0);
    assert.deepEqual(
      await rows(db, "select * from public.diary_legacy_reviews()"),
      [],
    );
  });
  await as(db, "owner", async () => {
    const review = (
      await rows(db, "select * from public.diary_legacy_reviews()")
    ).find((x) => x.entry_id === ambiguous);
    assert(review.review_reasons.includes("uncertain_purchase_basis"));
    assert.deepEqual(review.pack_candidates, [source.box]);
    assert.equal(
      (
        await scalar(db, "select public.diary_purchase_history($1)", [
          ambiguous,
        ])
      ).legacyObservation.amount,
      "760.00",
    );
  });
  console.log(
    "PASS F04–F06 stable MRP identity, approved Rakesh placement, undated baseline and ambiguous packaging",
  );

  await as(db, "staff", async () => {
    const mrp = await make("Fixture Exact MRP", "packet", [
      { root: "general" },
      { root: "mrp" },
    ]);
    for (const [
      index,
      example,
    ] of cases.F07.input.discount_examples.entries()) {
      const id = await write(mrp, 1 + index, {
        mode: "discount",
        mrp: example.mrp,
        discount: example.discount,
      });
      assert.equal(
        await scalar(
          db,
          "select amount=$2::numeric from public.diary_purchases where id=$1",
          [id, example.expected_exact],
        ),
        true,
      );
    }
    let rev = await revision(mrp);
    for (const discount of cases.F07.input.invalid_discounts) {
      await rejects(
        () => write(mrp, rev, { mode: "discount", mrp: "500", discount }),
        "23514",
      );
    }
    for (const amount of cases.F07.input.invalid_direct_amounts) {
      await rejects(() => write(mrp, rev, { amount }), "23514");
    }
    // An older purchase with a different remembered MRP does not change the current terms.
    await write(mrp, rev, {
      date: earlier,
      mode: "discount",
      mrp: "9",
      discount: "20",
    });
    assert.equal(Number((await read(mrp))[0].remembered_mrp), 500);
    rev = await revision(mrp);
    await save(mrp, "Fixture Exact MRP", "packet", [{ root: "general" }], rev);
    assert.equal((await read(mrp))[0].mrp_enabled, false);
    await rejects(
      () =>
        write(mrp, rev + 1, { mode: "discount", mrp: "500", discount: "20" }),
      "22023",
    );
    assert.equal(await countHistory(mrp), 5);

    const dated = await make("Fixture Dated");
    assert(Number(await write(dated, 1, { amount: "54.00" })) > 0);
    assert.equal((await read(dated))[0].purchase_date, today);
    await write(dated, 2, { amount: "47.00", date: earlier });
    assert.equal(Number((await read(dated))[0].amount), 54);
    await write(dated, 3, { amount: "55.00" });
    assert.equal(Number((await read(dated))[0].amount), 55);
    await write(dated, 4, { amount: "55.00" });
    assert.equal(await countHistory(dated), 3);
    await rejects(
      () => write(dated, 4, { amount: "56.00", date: future }),
      "22023",
    );

    const corrected = await make("Fixture Corrected");
    const prior = await write(corrected, 1, {
      amount: "50.00",
      date: yesterday,
    });
    const req = { request: randomUUID(), amount: "55.00" };
    const wrong = await write(corrected, 2, req);
    assert.equal(await write(corrected, 2, req), wrong);
    await rejects(
      () => write(corrected, 2, { ...req, amount: "56.00" }),
      "22023",
    );
    await rejects(() => write(corrected, 2, { amount: "56.00" }), "40001");
    await write(corrected, 3, {
      kind: "correction",
      target: wrong,
      reason: "Fixture date correction",
      amount: "52.00",
      date: earliest,
    });
    assert.equal(Number((await read(corrected))[0].amount), 50);
    await rejects(
      () =>
        write(corrected, 4, {
          kind: "correction",
          target: wrong,
          reason: "Second correction",
          amount: "52.00",
        }),
      "40001",
    );
    await rejects(
      () =>
        write(dated, 4, { kind: "void", target: wrong, reason: "Cross entry" }),
      "40001",
    );
    await write(corrected, 4, {
      kind: "void",
      target: prior,
      reason: "Fixture incorrect purchase",
    });
    assert.equal(Number((await read(corrected))[0].amount), 52);
    assert.equal(await countHistory(corrected), 4);
  });
  console.log(
    "PASS F07–F09 exact discounts, backdates, no-op and retry protection, stale writes, correction and void",
  );

  const [only, multi, archived] = await as(db, "staff", async () => [
    await make("Fixture Folder Only", "packet", [
      { root: "general", folder: daily },
    ]),
    await make("Fixture More Places", "packet", [
      { root: "general", folder: daily },
      { root: "general", folder: cosmetics },
      { root: "general" },
      { root: "rashan" },
    ]),
    await make("Fixture Archived", "packet", [
      { root: "general", folder: cosmetics },
    ]),
  ]);
  const preview = (folders) =>
    scalar(db, "select public.diary_preview_folder_removal($1)", [folders]);
  const remove = (ids, token) =>
    scalar(db, "select public.diary_remove_folders($1,$2)", [ids, token]);
  const archive = (ids, revisions, value) =>
    scalar(db, "select public.diary_set_archived($1,$2,$3)", [
      ids,
      revisions,
      value,
    ]);
  await as(db, "admin", async () => {
    await archive([archived], [1], true);
    const stale = await preview([daily, cosmetics]);
    await save(only, "Fixture Folder Only Renamed", "packet", null, 1);
    await rejects(() => remove([daily, cosmetics], stale.token), "40001");
    await rejects(() => preview([mrpRoot]), "22023");
    assert.equal((await read(only)).length, 1);
    const fresh = await preview([daily, cosmetics]);
    assert.equal(fresh.activeEntryCount, 4); // Includes the migrated crate and its confirmed carton.
    assert.equal(await remove([daily, cosmetics], fresh.token), 2);
    const locations = (entry) =>
      rows(
        db,
        `select root_key,folder_id from public.diary_active_locations
      where entry_id=$1 order by root_key`,
        [entry],
      );
    assert.deepEqual(await locations(only), [
      { root_key: "general", folder_id: null },
    ]);
    assert.deepEqual(await locations(multi), [
      { root_key: "general", folder_id: null },
      { root_key: "rashan", folder_id: null },
    ]);
    assert.equal((await read(archived)).length, 0);
    await archive([archived], [await revision(archived)], false);
    assert.deepEqual(await locations(archived), [
      { root_key: "general", folder_id: null },
    ]);
    const onlyRevision = await revision(only);
    await rejects(
      () => archive([only, multi], [onlyRevision, 1], true),
      "40001",
    );
    assert.equal((await read(only)).length, 1);
  });
  console.log(
    "PASS F10 stale folder previews, bulk promotion, permanent roots and restoration",
  );

  await as(db, "anonymous", async () => {
    await rejects(
      () => rows(db, "select * from public.diary_catalogue"),
      "42501",
    );
    await rejects(
      () => scalar(db, "select public.diary_snapshot_v2()"),
      "42501",
    );
  });
  for (const actor of ["nonmember", "disabled"])
    await as(db, actor, async () => {
      assert.equal(await scalar(db, "select public.diary_snapshot_v2()"), null);
      assert.deepEqual(
        await rows(db, "select * from public.diary_catalogue"),
        [],
      );
      await rejects(() => make("Fixture Forbidden"), "42501");
    });
  await as(db, "staff", async () => {
    await rejects(() => archive([bag], [2], true), "42501");
    await rejects(() => preview([rakesh]), "42501");
    await rejects(
      () =>
        scalar(
          db,
          "select public.diary_save_category('mrp',null,2,'Bad rename',1)",
        ),
      "42501",
    );
    await rejects(
      () => rows(db, "delete from public.diary_entries where id=$1", [bag]),
      "42501",
    );
    await rejects(
      () =>
        rows(
          db,
          "update public.diary_purchases set purchase_date=current_date where entry_id=$1",
          [bag],
        ),
      "42501",
    );
    await rejects(
      () => rows(db, "select recorded_by from public.diary_purchases"),
      "42501",
    );
    await rejects(() => scalar(db, "select private.diary_backfill()"), "42501");
  });
  await as(db, "owner", async () => {
    const before = await countHistory(bag);
    await archive([bag], [await revision(bag)], true);
    assert.equal((await read(bag)).length, 0);
    assert.equal(await countHistory(bag), before);
    await archive([bag], [await revision(bag)], false);
    assert.equal(Number((await read(bag))[0].amount), 2475);
  });
  console.log(
    "PASS F11 RLS and grants for six role states, denied direct writes, archive history",
  );

  await as(db, "staff", async () => {
    const snapshot = await scalar(db, "select public.diary_snapshot_v2()");
    assert.equal(snapshot.version, 2);
    for (const key of ["roots", "folders", "entries", "locations"])
      assert.equal(snapshot.counts[key], snapshot[key].length);
    assert.equal(
      new Set(snapshot.entries.map((e) => e.id)).size,
      snapshot.entries.length,
    );
    assert(
      snapshot.entries.some(
        (e) => e.id === zero && e.amount === "0.00" && e.purchase_date === null,
      ),
    );
    assert(
      snapshot.entries.some((e) => e.id === variantless && e.amount === null),
    );
    assert(!Object.hasOwn(snapshot, "scope"));
    assert(!/source_rate|mahajan|recorded_by/.test(JSON.stringify(snapshot)));
    for (const loc of snapshot.locations) {
      assert(snapshot.entries.some((e) => e.id === loc.entry_id));
      assert(snapshot.roots.some((r) => r.root_key === loc.root_key));
      assert(
        loc.folder_id === null ||
          snapshot.folders.some(
            (f) => f.id === loc.folder_id && f.root_key === loc.root_key,
          ),
      );
    }
  });
  console.log(
    "PASS F12 database payload and v1 CSV compatibility; app and v2 CSV scenarios remain future checks",
  );
}

try {
  await rehearsal();
} catch (error) {
  console.error(error.code, error.message, error.where ?? error.stack);
  process.exitCode = 1;
} finally {
  for (const database of databases.reverse()) await database.close();
}
