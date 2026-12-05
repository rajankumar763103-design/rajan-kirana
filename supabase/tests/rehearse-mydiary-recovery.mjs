// Isolated Phase 05.5 rehearsal. Uses only the existing PGlite package and macOS disk images.
import assert from "node:assert/strict";
import { Blob, Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import process from "node:process";
import console from "node:console";
import { URL } from "node:url";
import { startPreviewDatabase } from "./mydiary-preview.mjs";

import { writeTable } from "../../app/_backup/csv.ts";
import { columns, parseNotebookCsv } from "../../app/mydiary/_csv/format.ts";

const packageDir = process.argv[2];
assert(
  packageDir && isAbsolute(packageDir),
  "Pass an existing absolute PGlite package path.",
);
const require = createRequire(join(packageDir, "package.json"));
const { PGlite } = require("@electric-sql/pglite");
const { pg_trgm } = require("@electric-sql/pglite/contrib/pg_trgm");
const fixture = await startPreviewDatabase(packageDir);
const { db } = fixture;
const temporary = await mkdtemp(join(tmpdir(), "mydiary-encrypted-rehearsal-"));
const tables = [
  "auth.users",
  "public.shop_members",
  "public.products",
  "public.variants",
  "public.unit_prices",
  "public.purchase_rates",
  "public.price_history",
  "public.diary_entries",
  "public.diary_locations",
  "public.diary_purchases",
  "public.diary_roots",
  "public.diary_folders",
  "private.diary_legacy_map",
  "private.diary_csv_keys",
  "private.diary_legacy_write_control",
  "private.diary_write_control",
  "supabase_migrations.schema_migrations",
];
const rows = async (database, sql, args) =>
  (await database.query(sql, args)).rows;
const value = async (database, sql, args) =>
  Object.values((await rows(database, sql, args))[0])[0];
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const fingerprint = async (database) =>
  Promise.all(
    tables.map((table) =>
      value(
        database,
        "select md5(coalesce(string_agg(to_jsonb(t)::text,'|' order by to_jsonb(t)::text collate \"C\"),'')) from " +
          table +
          " t",
      ),
    ),
  );
const open = (archive) =>
  PGlite.create({ extensions: { pg_trgm }, loadDataDir: archive });
async function as(database, actor, run) {
  return database.transaction(async (tx) => {
    await tx.exec(
      actor ? "set local role authenticated" : "set local role anon",
    );
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
      actor ?? "",
    ]);
    return run(tx);
  });
}
const rejects = (run, code) =>
  assert.rejects(run, (error) => error.code === code);

function disk(args, passphrase) {
  const result = spawnSync("/usr/bin/hdiutil", args, {
    input: passphrase
      ? Buffer.concat([passphrase, Buffer.from([0])])
      : undefined,
    encoding: "utf8",
  });
  if (result.status !== 0)
    throw new Error(
      "hdiutil " + args[0] + ": " + (result.stderr || result.error),
    );
  return result.stdout;
}

async function encryptedRestore(archive) {
  const password = Buffer.from(randomBytes(32).toString("hex"));
  const image = join(temporary, "fictional.sparseimage");
  const mount = join(temporary, "mount");
  await mkdir(mount);
  let attached = false;
  try {
    disk(
      [
        "create",
        "-size",
        "64m",
        "-type",
        "SPARSE",
        "-fs",
        "APFS",
        "-volname",
        "myDiaryFixture",
        "-encryption",
        "AES-256",
        "-stdinpass",
        image,
      ],
      password,
    );
    assert.match(
      disk(["isencrypted", "-plist", image]),
      /<key>encrypted<\/key>\s*<true\/>/,
    );
    const attach = [
      "attach",
      "-nobrowse",
      "-mountpoint",
      mount,
      "-stdinpass",
      image,
    ];
    disk(attach, password);
    attached = true;
    const data = Buffer.from(await archive.arrayBuffer());
    await writeFile(join(mount, "fictional.tar.gz"), data, { mode: 0o600 });
    await writeFile(join(mount, "SHA256"), hash(data), { mode: 0o600 });
    disk(["detach", mount]);
    attached = false;
    const receipt = hash(await readFile(image));
    assert.throws(() =>
      disk(
        ["attach", "-readonly", ...attach.slice(1)],
        Buffer.from("wrong fixture password"),
      ),
    );
    assert.equal(hash(await readFile(image)), receipt);
    disk(["attach", "-readonly", ...attach.slice(1)], password);
    attached = true;
    await assert.rejects(writeFile(join(mount, "must-not-write"), "fixture"), {
      code: "EROFS",
    });
    const restored = await readFile(join(mount, "fictional.tar.gz"));
    assert.equal(hash(restored), await readFile(join(mount, "SHA256"), "utf8"));
    return await open(new Blob([restored]));
  } finally {
    if (attached) disk(["detach", mount]);
    password.fill(0);
  }
}

let before;
let recovered;
try {
  await db.exec(
    "create schema supabase_migrations; create table supabase_migrations.schema_migrations(version text primary key)",
  );
  for (const migration of await readdir(
    new URL("../migrations/", import.meta.url),
  )) {
    if (migration.endsWith(".sql"))
      await db.query(
        "insert into supabase_migrations.schema_migrations values ($1)",
        [migration.split("_")[0]],
      );
  }
  const owner = await value(
    db,
    "select user_id from public.shop_members where role='owner'",
  );
  const staff = await value(
    db,
    "select user_id from public.shop_members where role='staff'",
  );
  const v1Import = (tx, key) =>
    value(tx, "select public.catalogue_csv_import($1::jsonb,true)", [
      JSON.stringify([{ key, category: "rasan", nameEn: key, variants: [] }]),
    ]);
  assert.equal(
    (await as(db, owner, (tx) => v1Import(tx, "fixture-legacy-before")))
      .applied,
    true,
  );
  const v1Export = (database) =>
    as(database, owner, (tx) =>
      value(tx, "select public.catalogue_csv_export()"),
    );
  const oldExport = await v1Export(db);
  const baseline = await db.dumpDataDir("gzip");
  const legacyBefore = await fingerprint(db);
  const batch = [
    {
      entry_key: "recovery-1",
      line: 2,
      name: "Fictional recovery pair",
      unit: "12 pouch crate",
      locations: [{ root: "rashan" }, { root: "general" }],
      aliases: ["test-only"],
      mode: "direct",
      current_rate: "0",
      direct_rate: "0",
      purchase_date: "2025-10-09",
    },
    {
      entry_key: "recovery-2",
      line: 3,
      name: "Fictional recovery pair",
      unit: "12 pouch crate",
      locations: [{ root: "mrp" }],
      mode: "discount",
      purchase_mrp: "499.95",
      discount: "12.5",
      current_rate: "437.45625000",
      legacy_rate_at: "2025-10-09T13:45:23.123456Z",
    },
    {
      entry_key: "recovery-3",
      line: 4,
      name: null,
      unit: null,
      locations: [{ root: "pooja" }],
    },
  ];
  const fileHash = hash("fictional exact bytes");
  const importOn = (tx, input = batch, token = null, digest = fileHash) =>
    value(tx, "select public.diary_csv_import($1::jsonb,$2,$3)", [
      JSON.stringify(input),
      digest,
      token,
    ]);
  await rejects(() => as(db, null, (tx) => importOn(tx)), "42501");
  await rejects(() => as(db, staff, (tx) => importOn(tx)), "42501");
  await rejects(
    () => as(db, staff, (tx) => value(tx, "select public.diary_csv_export()")),
    "42501",
  );
  const preview = await as(db, owner, (tx) => importOn(tx));
  assert.equal(preview.similar, 2);
  assert.deepEqual(await fingerprint(db), legacyBefore);
  assert.equal(
    (
      await as(db, owner, (tx) =>
        importOn(tx, batch, preview.token, hash("different bytes")),
      )
    ).problems[0].code,
    "changed",
  );
  const wrong = batch.map((item) => ({ ...item }));
  wrong[1].current_rate = "437.46";
  assert.equal(
    (await as(db, owner, (tx) => importOn(tx, wrong))).problems[0].code,
    "rate",
  );
  // Fail inside the final insert loop after the first row passed all preview checks.
  await db.exec(
    "create function private.fixture_reject_import() returns trigger language plpgsql as $$ begin if new.key='recovery-2' then raise exception 'fictional failure'; end if; return new; end $$; create trigger fixture_reject before insert on private.diary_csv_keys for each row execute function private.fixture_reject_import()",
  );
  await rejects(
    () => as(db, owner, (tx) => importOn(tx, batch, preview.token)),
    "P0001",
  );
  assert.deepEqual(await fingerprint(db), legacyBefore);
  await db.exec(
    "drop trigger fixture_reject on private.diary_csv_keys; drop function private.fixture_reject_import()",
  );
  await db.exec("update private.diary_legacy_write_control set fenced=true");
  assert.deepEqual(
    await as(db, owner, (tx) => importOn(tx, batch, preview.token)),
    { applied: 3 },
  );
  assert.equal(
    (await as(db, owner, (tx) => importOn(tx, batch, preview.token)))
      .problems[0].code,
    "existing",
  );
  await rejects(
    () =>
      as(db, owner, (tx) =>
        tx.exec("update public.products set name_en=name_en where false"),
      ),
    "55000",
  );
  await rejects(
    () => as(db, owner, (tx) => v1Import(tx, "fixture-legacy-after")),
    "55000",
  );
  assert.deepEqual(await v1Export(db), oldExport);
  const exportOn = (database) =>
    as(database, owner, (tx) => value(tx, "select public.diary_csv_export()"));
  const csv = (await exportOn(db)).filter((entry) =>
    entry.entry_key.startsWith("recovery-"),
  );
  assert.equal(csv[0].current_rate, "0");
  assert.equal(csv[1].purchase_date, null);
  assert.equal(csv[1].discount, "12.5");
  assert.equal(csv[1].legacy_rate_at, "2025-10-09T13:45:23.123456Z");
  assert.equal(csv[2].name, null);
  const id = await value(
    db,
    "select entry_id from private.diary_csv_keys where key='recovery-1'",
  );
  const revision = await value(
    db,
    "select revision from public.diary_entries where id=$1",
    [id],
  );
  await as(db, staff, (tx) =>
    tx.query("select public.diary_record_purchase($1,$2,$3,direct_price=>19)", [
      id,
      revision,
      randomUUID(),
    ]),
  );
  await as(db, owner, (tx) =>
    tx.query(
      "select public.diary_set_archived(array[$1::uuid],array[$2::bigint],true)",
      [id, Number(revision) + 1],
    ),
  );
  await db.exec("update private.diary_write_control set enabled=false");
  const frozen = await fingerprint(db);

  before = await open(baseline);
  assert.equal(
    await value(before, "select count(*)::int from private.diary_csv_keys"),
    0,
  );
  const roundTrip = parseNotebookCsv(writeTable(columns, csv)).batch;
  const roundTripHash = hash("separate fixture");
  const copied = await as(before, owner, (tx) =>
    importOn(tx, roundTrip, null, roundTripHash),
  );
  assert.deepEqual(
    await as(before, owner, (tx) =>
      importOn(tx, roundTrip, copied.token, roundTripHash),
    ),
    { applied: 3 },
  );
  assert.deepEqual(
    (await exportOn(before)).filter((entry) =>
      entry.entry_key.startsWith("recovery-"),
    ),
    csv,
  );
  // Restore the incident checkpoint under the compatible read-only v2 application contract.
  recovered = await encryptedRestore(await db.dumpDataDir("gzip"));
  assert.deepEqual(await fingerprint(recovered), frozen);
  assert.deepEqual(await exportOn(recovered), await exportOn(db));
  const snapshot = (database) =>
    as(database, staff, (tx) =>
      value(tx, "select public.diary_snapshot_v2()-'generatedAt'"),
    );
  assert.deepEqual(await snapshot(recovered), await snapshot(db));
  assert.equal(
    await value(
      recovered,
      "select count(*)::int from public.diary_purchases where entry_id=$1",
      [id],
    ),
    2,
  );
  assert.equal(
    await value(
      recovered,
      "select archived_at is not null from public.diary_entries where id=$1",
      [id],
    ),
    true,
  );
  const restorePreview = await as(recovered, owner, (tx) =>
    importOn(tx, [{ ...batch[0], entry_key: "fenced-new" }]),
  );
  await rejects(
    () =>
      as(recovered, owner, (tx) =>
        importOn(
          tx,
          [{ ...batch[0], entry_key: "fenced-new" }],
          restorePreview.token,
        ),
      ),
    "55000",
  );
  await rejects(
    () =>
      as(recovered, owner, (tx) =>
        tx.exec("update public.products set name_en=name_en where false"),
      ),
    "55000",
  );
  await rejects(
    () =>
      as(recovered, null, (tx) =>
        value(tx, "select public.diary_csv_export()"),
      ),
    "42501",
  );
  assert.deepEqual(await fingerprint(recovered), frozen);
  console.log(
    "PASS: permissions, dry-run, changed bytes, exact prices, replay and late-insert rollback",
  );
  console.log(
    "PASS: AES-256 read-only reopen, wrong passphrase rejection, checksums and fresh isolated restore",
  );
  console.log(
    "PASS: post-cutover import, staff rate, archive, history, ledger, legacy compatibility and both write fences",
  );
} finally {
  await before?.close();
  await recovered?.close();
  await fixture.close();
  await rm(temporary, { recursive: true, force: true });
}
