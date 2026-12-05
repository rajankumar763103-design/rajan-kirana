#!/usr/bin/env python3
"""Rehearse myDiary with a new socket-only PostgreSQL 17 cluster and fictional records."""

import argparse
import errno
import hashlib
import json
import os
from pathlib import Path
import plistlib
import queue
import runpy
import secrets
import subprocess
import tempfile
import threading
import time
import uuid

REPO = Path(__file__).resolve().parents[2]
AUTH = """
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable
  as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to anon,authenticated;
create schema supabase_migrations;
create table supabase_migrations.schema_migrations(version text primary key);
"""
ROLE_IDS = {
    name: str(uuid.UUID(int=number))
    for number, name in enumerate(("owner", "admin", "staff", "disabled", "nonmember"), 1)
}
SOURCE = "md_fixture_source"
RESTORE = "md_fixture_restore"
INIT_ADMIN = "md_fixture_root"
TABLES = (
    "auth.users", "public.shop_members", "supabase_migrations.schema_migrations",
    "public.categories", "public.subcategories", "public.products", "public.variants",
    "public.selling_units", "public.variant_selling_units", "public.unit_prices",
    "public.purchase_rates", "public.price_history", "public.product_aliases",
    "public.brand_purchase_defaults", "public.diary_roots", "public.diary_folders",
    "public.diary_entries", "public.diary_locations", "public.diary_purchases",
    "private.diary_approved_packs", "private.diary_approved_rates", "private.diary_approved_rakesh",
    "private.diary_legacy_map", "private.diary_write_control",
    "private.diary_legacy_write_control", "private.diary_csv_keys",
)


def literal(value):
    return "'" + str(value).replace("'", "''") + "'"


def js(value):
    return literal(json.dumps(value, separators=(",", ":"))) + "::jsonb"


def newid():
    return str(uuid.uuid4())


def actor(role):
    if role == "anon":
        return "set role anon;"
    return f"set role authenticated; set request.jwt.claim.sub={literal(ROLE_IDS[role])};"


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


class PsqlSession:
    def __init__(self, cluster, name):
        self.lines = queue.Queue()
        self.serial = 0
        self.proc = subprocess.Popen(
            cluster.psql_args(SOURCE), stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT, text=True,
            env=cluster.env | {"PGAPPNAME": "md_fixture_" + name},
        )
        self.thread = threading.Thread(target=self._collect, daemon=True)
        self.thread.start()

    def _collect(self):
        for line in self.proc.stdout:
            self.lines.put(line.rstrip("\n"))
        self.lines.put(None)

    def send(self, sql):
        self.serial += 1
        marker = f"md_done_{self.serial}"
        self.proc.stdin.write(f"{sql.rstrip().rstrip(';')};\n\\echo {marker} :SQLSTATE\n")
        self.proc.stdin.flush()
        return marker

    def wait(self, marker, expected="00000"):
        end = time.monotonic() + 15
        output = []
        while time.monotonic() < end:
            line = self.lines.get(timeout=max(0.1, end - time.monotonic()))
            if line is None:
                raise RuntimeError("Isolated psql session exited")
            if line.startswith(marker + " "):
                assert line == f"{marker} {expected}", output
                return "\n".join(output)
            output.append(line)
        raise TimeoutError(f"Timed out waiting for {marker}")

    def command(self, sql, expected="00000"):
        return self.wait(self.send(sql), expected)

    def close(self):
        try:
            self.proc.stdin.close()
            self.proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            self.proc.terminate()
            self.proc.wait(timeout=5)
        self.thread.join(timeout=2)
        self.proc.stdout.close()


class Cluster:
    def __init__(self, binaries, scratch):
        self.binaries = binaries
        self.scratch = scratch
        self.data = scratch / "db"
        self.socket = scratch / "sock"
        self.socket.mkdir()
        self.sessions = []
        # Explicit socket, database and user on every connection. Inherit no connection settings.
        self.env = {key: os.environ[key] for key in ("PATH", "TMPDIR") if key in os.environ}
        self.env.update(LC_ALL="C", TZ="UTC", PGCONNECT_TIMEOUT="5", PGPASSFILE=os.devnull)
        self.addr = ["-h", str(self.socket), "-p", "5432", "-U", INIT_ADMIN]

    def command(self, tool, *args, input=None):
        return subprocess.run(
            [str(self.binaries / tool), *map(str, args)], env=self.env, input=input,
            text=True, check=True, capture_output=True, timeout=65,
        ).stdout

    def start(self):
        assert self.command("postgres", "--version").startswith("postgres (PostgreSQL) 17.")
        self.command("initdb", "-D", self.data, "-A", "trust", "-U", INIT_ADMIN,
                     "--no-locale", "--encoding=UTF8")
        with (self.data / "postgresql.conf").open("a") as conf:
            conf.write(
                "\nlisten_addresses = ''\n"
                f"unix_socket_directories = '{self.socket}'\n"
                "unix_socket_permissions = 0700\nport = 5432\n"
            )
        self.command("pg_ctl", "-D", self.data, "-l", self.scratch / "server.log", "-w", "start")
        self.sql("create role anon; create role authenticated;", "postgres")
        self.command("createdb", *self.addr, SOURCE)
        self.sql(AUTH)
        for migration in sorted((REPO / "supabase/migrations").glob("*.sql")):
            self.command("psql", "-X", *self.addr, "-d", SOURCE, "-v", "ON_ERROR_STOP=1", "-f", migration)
            self.sql("insert into supabase_migrations.schema_migrations values (" +
                     literal(migration.name.split("_", 1)[0]) + ");")
        for role, ident in ROLE_IDS.items():
            self.sql(f"insert into auth.users values ({literal(ident)});")
            if role != "nonmember":
                kind = "staff" if role == "disabled" else role
                disabled = "now()" if role == "disabled" else "null"
                self.sql(f"insert into public.shop_members(user_id,role,disabled_at) "
                         f"values ({literal(ident)},{literal(kind)},{disabled});")
        self.sql("update private.diary_write_control set enabled=true;")

    def psql_args(self, db):
        return [
            str(self.binaries / "psql"), "-X", "-qAt", *self.addr, "-d", db,
            "-v", "ON_ERROR_STOP=0", "-v", "VERBOSITY=verbose",
        ]

    def sql(self, sql, db=SOURCE):
        return self.command("psql", "-X", "-qAt", *self.addr, "-d", db,
                            "-v", "ON_ERROR_STOP=1", input=sql).strip()

    def session(self, name):
        session = PsqlSession(self, name)
        self.sessions.append(session)
        return session

    def wait_blocked(self, waiting, blocking):
        deadline = time.monotonic() + 12
        while time.monotonic() < deadline:
            result = self.sql(f"""
                select exists (
                  select 1 from pg_stat_activity w
                  join pg_stat_activity b on b.pid=any(pg_blocking_pids(w.pid))
                  where w.datname=current_database() and b.datname=current_database()
                    and w.application_name={literal("md_fixture_" + waiting)}
                    and b.application_name={literal("md_fixture_" + blocking)}
                    and w.wait_event_type='Lock'
                );
            """)
            if result == "t":
                return
            time.sleep(0.04)
        raise TimeoutError(f"{waiting} did not wait on {blocking}")

    def stop(self):
        for session in self.sessions:
            session.close()
        if (self.data / "postmaster.pid").is_file():
            self.command("pg_ctl", "-D", self.data, "-w", "-m", "fast", "stop")


def purchase(entry, expected, price):
    return f"select public.diary_record_purchase('{entry}',{expected},'{newid()}',direct_price=>{price});"


def add(entry, label):
    return (f"select public.diary_add_product('{entry}',{literal(label)},'crate',"
            "'[{\"root\":\"rashan\"}]'::jsonb);")


def revision(cluster, entry):
    return int(cluster.sql(f"select revision from public.diary_entries where id='{entry}';"))


def csv(rows, file_hash, token=None):
    suffix = "," + literal(token) if token else ""
    return f"select public.diary_csv_import({js(rows)},'{file_hash}'{suffix});"


def preview(rows, file_hash, session):
    return json.loads(session.command(csv(rows, file_hash)))["token"]


def csv_row(key, folder=None):
    return {"entry_key": key, "name": "Fictional native CSV", "unit": "12 pouch crate", "line": 2,
            "locations": [{"root": "rashan", "folder": folder}]}


def legacy_add(label):
    row = {"key": label, "nameEn": label, "category": "rasan", "variants": []}
    return f"select public.catalogue_csv_import({js([row])},true);"


def races(cluster):
    a = cluster.session("a")
    b = cluster.session("b")
    maint = cluster.session("maint")
    a.command(actor("staff"))
    b.command(actor("staff"))
    entry = newid()
    a.command(add(entry, "Fictional native rate"))
    a.command("begin;" + purchase(entry, 1, 51))
    pending = b.send(purchase(entry, 1, 53))
    cluster.wait_blocked("b", "a")
    a.command("commit")
    b.wait(pending, "40001")
    assert cluster.sql(f"select amount from public.diary_catalogue where id='{entry}'") == "51"

    low, high = sorted([newid(), newid()])
    a.command(add(low, "Fictional atomic first"))
    a.command(add(high, "Fictional atomic second"))
    a.command("begin;" + purchase(high, 1, 80))
    batch = [
        {"entry": target, "expected": 1, "request": newid(), "rate_mode": "direct",
         "direct_price": value}
        for target, value in [(low, "10"), (high, "81")]
    ]
    pending = b.send(f"select public.diary_save_rates({js(batch)});")
    cluster.wait_blocked("b", "a")
    a.command("commit")
    b.wait(pending, "40001")
    assert revision(cluster, low) == 1
    assert revision(cluster, high) == 2
    print("PASS: native concurrent rate revisions and late-failing inline batch rollback")

    a.command("reset role;" + actor("owner"))
    b.command("reset role;" + actor("owner"))
    file_hash = hashlib.sha256(b"fictional native CSV").hexdigest()
    rows = [csv_row("native-fixture-import")]
    token = preview(rows, file_hash, a)
    assert json.loads(a.command("begin;" + csv(rows, file_hash, token)))["applied"] == 1
    pending = b.send(csv(rows, file_hash, token))
    cluster.wait_blocked("b", "a")
    a.command("commit")
    assert json.loads(b.wait(pending))["problems"][0]["code"] == "existing"

    collision = "00000000-0000-4000-8000-000000000102"
    early = "00000000-0000-4000-8000-000000000101"
    rows = [csv_row(early), csv_row(collision)]
    token = preview(rows, file_hash, b)
    a.command("begin;" + add(collision, "Fictional simultaneous normal add"))
    pending = b.send(csv(rows, file_hash, token))
    cluster.wait_blocked("b", "a")
    a.command("commit")
    b.wait(pending, "23505")
    assert cluster.sql(f"select count(*) from public.diary_entries where id='{early}'") == "0"
    assert cluster.sql(f"select count(*) from private.diary_csv_keys where key in ('{early}','{collision}')") == "0"

    folder = cluster.sql("select id from public.diary_folders where seed_key='oil-refine'")
    rows = [csv_row("native-folder-conflict", folder)]
    token = preview(rows, file_hash, b)
    a.command(f"begin; select public.diary_save_category('rashan','{folder}',1,'Fictional renamed folder',9);")
    pending = b.send(csv(rows, file_hash, token))
    cluster.wait_blocked("b", "a")
    a.command("commit")
    assert json.loads(b.wait(pending))["problems"][0]["code"] == "changed"
    print("PASS: native CSV replay, UUID collision rollback and folder-change serialization")

    # Simulate a migration pause and fence conversion on the disposable cluster.
    maint.command("update private.diary_write_control set enabled=false")
    a.command("begin;" + legacy_add("fictional-legacy-in-flight"))
    pending = maint.send("update private.diary_legacy_write_control set fenced=true")
    cluster.wait_blocked("maint", "a")
    a.command("commit")
    maint.wait(pending)
    a.command(legacy_add("fictional-legacy-blocked"), "55000")
    assert cluster.sql("select count(*) from public.products where name_en='fictional-legacy-in-flight'") == "1"
    maint.command("select private.diary_backfill();")
    assert cluster.sql("select count(*) from private.diary_legacy_map") == "1"
    maint.command("update private.diary_write_control set enabled=true")
    # The post-cutover CSV opening rate, a staff purchase and an archive must survive the incident.
    fresh = "00000000-0000-4000-8000-000000000104"
    row = csv_row(fresh, folder) | {
        "mode": "discount", "purchase_mrp": "499.95", "discount": "12.5",
        "current_rate": "437.45625", "purchase_date": "2025-10-09",
    }
    token = preview([row], file_hash, a)
    assert json.loads(a.command(csv([row], file_hash, token)))["applied"] == 1
    assert cluster.sql(f"select amount from public.diary_catalogue where id='{fresh}'") == "437.45625"
    b.command("reset role;" + actor("staff"))
    b.command(purchase(fresh, 1, 19))
    a.command(f"select public.diary_set_archived(array['{fresh}'::uuid],array[2::bigint],true);")
    a.command("begin;" + purchase(entry, 2, 54))
    pending = maint.send("update private.diary_write_control set enabled=false")
    cluster.wait_blocked("maint", "a")
    a.command("commit")
    maint.wait(pending)
    a.command(purchase(entry, 3, 55), "55000")
    a.command(legacy_add("fictional-legacy-still-blocked"), "55000")
    print("PASS: native cutover and incident fences wait for authorized in-flight writes")
    return entry, fresh


def disk(args, password=None):
    result = subprocess.run(
        ["/usr/bin/hdiutil", *map(str, args)], input=password + b"\0" if password else None,
        capture_output=True, check=True, timeout=45,
    )
    return result.stdout


def compare(cluster, entry, archived):
    source = fingerprint(cluster, SOURCE)
    restored = fingerprint(cluster, RESTORE)
    assert source == restored, [table for table in source if source[table] != restored[table]]
    def view(db, role, expression):
        return cluster.sql(actor(role) + f"select {expression};", db)
    for role, expression in (("owner", "public.diary_csv_export()"),
                             ("staff", "public.diary_snapshot_v2()-'generatedAt'"),
                             ("owner", "public.catalogue_csv_export()"),
                             ("owner", f"public.diary_purchase_history('{archived}')")):
        assert json.loads(view(SOURCE, role, expression)) == json.loads(view(RESTORE, role, expression))
    assert cluster.sql(f"select amount from public.diary_catalogue where id='{entry}'", RESTORE) == "54"
    assert cluster.sql(f"select count(*) from public.diary_purchases where entry_id='{archived}'", RESTORE) == "2"
    assert cluster.sql(f"select archived_at is not null from public.diary_entries where id='{archived}'", RESTORE) == "t"
    assert cluster.sql("select fenced from private.diary_legacy_write_control", RESTORE) == "t"
    assert cluster.sql("select enabled from private.diary_write_control", RESTORE) == "f"
    assert cluster.sql("select count(*) from private.diary_legacy_map", RESTORE) == "1"
    for role, rejected, code in (
        ("owner", purchase(entry, 3, 55), "55000"),
        ("owner", legacy_add("fictional-legacy-after-restore"), "55000"),
        ("staff", "select public.diary_csv_export();", "42501"),
        ("anon", "select public.diary_csv_export();", "42501"),
    ):
        # Assert the expected exception inside this independent restored-database session.
        statement = rejected.replace("select ", "perform ", 1)
        cluster.sql(actor(role) + f"""
            do $fixture$ begin
              begin {statement} exception when sqlstate '{code}' then return; end;
              raise exception 'Restored database accepted an operation that should be blocked';
            end $fixture$;
        """, RESTORE)
    assert cluster.sql(
        actor("staff") + "select has_function_privilege(current_user,'public.diary_csv_export()','EXECUTE'),"
        " private.has_shop_permission('manage_catalogue')", RESTORE,
    ) == "t|f"
    assert cluster.sql("select has_function_privilege('anon','public.diary_csv_export()','EXECUTE')", RESTORE) == "f"
    for db in (SOURCE, RESTORE):
        assert cluster.sql("select count(*) from pg_policies where tablename='diary_entries'", db) == "1"
    for sequence in ("diary_purchases_id_seq", "diary_locations_id_seq"):
        check = f"select last_value,is_called from public.{sequence}"
        assert cluster.sql(check, RESTORE) == cluster.sql(check, SOURCE)


def fingerprint(cluster, name):
    return {table: cluster.sql(
        f"select md5(coalesce(string_agg(to_jsonb(t)::text,'|' order by to_jsonb(t)::text collate \"C\"),'')) from {table} t;",
        name,
    ) for table in TABLES}


def encrypted_restore(cluster, entry, archived):
    password = secrets.token_hex(32).encode()
    mount = cluster.scratch / "mount"
    image = cluster.scratch / "fixture.sparseimage"
    mount.mkdir()
    verify = runpy.run_path(str(REPO / "scripts/backup-encrypted-macos.py"))["missing_archive_items"]
    disk(["create", "-size", "64m", "-type", "SPARSE", "-fs", "APFS", "-volname", "myDiaryNativeFixture",
          "-encryption", "AES-256", "-stdinpass", image], password)
    assert plistlib.loads(disk(["isencrypted", "-plist", image]))["encrypted"] is True
    attach = ["-nobrowse", "-mountpoint", mount, "-stdinpass", image]
    mounted = False
    try:
        disk(["attach", *attach], password)
        mounted = True
        archive = mount / "database.dump"
        cluster.command("pg_dump", *cluster.addr, "-d", SOURCE, "--format=custom", "--file", archive)
        expected = digest(archive)
        (mount / "SHA256SUMS").write_text(expected + "  database.dump\n")
        disk(["detach", mount])
        mounted = False
        receipt = digest(image)
        try:
            disk(["attach", "-readonly", *attach], b"fictional wrong passphrase")
        except subprocess.CalledProcessError:
            pass
        else:
            mounted = True
            raise AssertionError("Incorrect passphrase unexpectedly opened the fixture image")
        assert digest(image) == receipt
        disk(["attach", "-readonly", *attach], password)
        mounted = True
        try:
            (mount / "must-not-write").write_text("fictional read-only probe")
        except OSError as error:
            assert error.errno == errno.EROFS
        else:
            raise AssertionError("Encrypted incident image reopened writable")
        assert digest(archive) == (mount / "SHA256SUMS").read_text().split()[0]
        toc = cluster.command("pg_restore", "--list", archive)
        assert verify(toc, require_mydiary=True) == []
        cluster.command("createdb", *cluster.addr, RESTORE)
        cluster.command("pg_restore", *cluster.addr, "-d", RESTORE,
                        "--single-transaction", "--exit-on-error", "--no-owner", archive)
        compare(cluster, entry, archived)
        print("PASS: native custom-format archive, AES-256 read-only recovery, fresh database restore and reconciliation")
    finally:
        if mounted:
            disk(["detach", mount])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pg17_bin", type=Path, help="Absolute directory of installed PostgreSQL 17 binaries.")
    options = parser.parse_args()
    assert options.pg17_bin.is_absolute(), "An absolute PostgreSQL 17 binary path is required."
    for executable in ("postgres", "initdb", "pg_ctl", "createdb", "psql", "pg_dump", "pg_restore"):
        assert (options.pg17_bin / executable).is_file(), f"Missing {executable} in the PostgreSQL 17 directory"
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix="md17-", dir="/private/tmp") as directory:
        cluster = Cluster(options.pg17_bin.resolve(), Path(directory))
        try:
            cluster.start()
            encrypted_restore(cluster, *races(cluster))
        except subprocess.CalledProcessError as error:
            print("Isolated tool failed:", Path(error.cmd[0]).name,
                  (error.stderr or b"").decode(errors="replace") if isinstance(error.stderr, bytes)
                  else error.stderr)
            raise
        finally:
            cluster.stop()


if __name__ == "__main__":
    main()
