#!/usr/bin/env python3
"""Run the existing live dump workflow inside a new AES-256 disk image."""

import argparse
import getpass
import hashlib
import os
from pathlib import Path
import plistlib
import re
import subprocess
import sys
from datetime import datetime, timezone
from tempfile import mkdtemp
from urllib.parse import urlsplit

REPO = Path(__file__).resolve().parent.parent
CLIENTS = Path("/opt/homebrew/opt/libpq@17/bin")
REQUIRED_TABLES = (
    ("auth", "users"),
    ("public", "products"),
    ("public", "variants"),
    ("public", "unit_prices"),
    ("public", "purchase_rates"),
    ("public", "price_history"),
    ("public", "shop_members"),
    ("supabase_migrations", "schema_migrations"),
)
MYDIARY_TABLES = (
    *(('public', name) for name in ('diary_roots', 'diary_folders', 'diary_entries',
                                    'diary_locations', 'diary_purchases')),
    *(('private', name) for name in ('diary_approved_packs', 'diary_approved_rates',
                                     'diary_approved_rakesh', 'diary_legacy_map',
                                     'diary_write_control', 'diary_legacy_write_control',
                                     'diary_csv_keys')),
)
MYDIARY_OBJECTS = (
    'SEQUENCE SET public diary_locations_id_seq ',
    'SEQUENCE SET public diary_purchases_id_seq ',
    'FUNCTION public diary_csv_import(',
    'FUNCTION public diary_csv_export(',
    'FUNCTION public diary_record_purchase(',
    'FUNCTION private diary_backfill(',
)


def image_command(args, passphrase=None):
    subprocess.run(
        ["/usr/bin/hdiutil", *args],
        input=None if passphrase is None else passphrase.encode("utf-8") + b"\0",
        check=True,
        stdout=subprocess.DEVNULL,
    )


def backup_connection():
    ref = (REPO / "supabase/.temp/project-ref").read_text().strip()
    if not re.fullmatch(r"[a-z]{20}", ref):
        raise ValueError("The local Supabase project link is invalid.")
    pooler = urlsplit((REPO / "supabase/.temp/pooler-url").read_text().strip())
    if (
        pooler.scheme not in ("postgres", "postgresql")
        or not pooler.hostname
        or not pooler.hostname.endswith(".pooler.supabase.com")
        or pooler.port != 5432
        or pooler.username != f"postgres.{ref}"
        or pooler.password is not None
        or pooler.path != "/postgres"
        or pooler.query
        or pooler.fragment
    ):
        raise ValueError("The session pooler does not match the linked project.")
    downloaded_ca = REPO / "supabase/.temp/backup-root.crt"
    print(f"Linked Supabase project: {ref}")
    # The interactive path uses only the verified endpoint and a fresh password
    # prompt. A libpq service can otherwise override values set in the environment.
    env = {name: value for name, value in os.environ.items() if not name.startswith("PG")}
    return env | {
        "PATH": f"{CLIENTS}:{os.environ.get('PATH', '')}",
        "PGHOST": pooler.hostname,
        "PGPORT": "5432",
        "PGUSER": pooler.username,
        "PGDATABASE": "postgres",
        "PGPASSFILE": os.devnull,
        "PGSSLMODE": "verify-full",
        "PGSSLROOTCERT": os.environ.get("PGSSLROOTCERT", str(downloaded_ca) if downloaded_ca.is_file() else "system"),
        "PGCONNECT_TIMEOUT": "15",
    }


def check_connection(env):
    subprocess.run(
        [
            CLIENTS / "psql",
            "--no-psqlrc",
            "--password",
            "--quiet",
            "--tuples-only",
            "--no-align",
            "--set=ON_ERROR_STOP=1",
            f"--host={env['PGHOST']}",
            f"--port={env['PGPORT']}",
            f"--username={env['PGUSER']}",
            f"--dbname={env['PGDATABASE']}",
            "--command=BEGIN READ ONLY; SELECT 1; ROLLBACK;",
        ],
        env=env,
        check=True,
    )
    print("Read-only connection check passed.")


def missing_archive_items(toc, require_mydiary=False):
    has_mydiary = require_mydiary or any(
        f'TABLE DATA {schema} {table} ' in toc for schema, table in MYDIARY_TABLES
    )
    tables = REQUIRED_TABLES + (MYDIARY_TABLES if has_mydiary else ())
    expected = tuple(f'TABLE DATA {schema} {table} ' for schema, table in tables)
    return [item.strip() for item in expected + (MYDIARY_OBJECTS if has_mydiary else ()) if item not in toc]


def verify_archive(mount, env, require_mydiary=False):
    directories = list(mount.glob("rajan-*"))
    if len(directories) != 1 or not (directories[0] / "database.dump").is_file():
        raise ValueError("The decrypted image does not contain one complete backup.")
    backup = directories[0]
    subprocess.run(["shasum", "-a", "256", "-c", "SHA256SUMS"], cwd=backup, check=True)
    archive = backup / "database.dump"
    toc = subprocess.check_output(["pg_restore", "--list", archive], env=env, text=True)
    missing = missing_archive_items(toc, require_mydiary)
    if missing:
        raise ValueError(f"The backup is missing required archive items: {', '.join(missing)}.")
    subprocess.run(
        ["pg_restore", "--exit-on-error", "--file=/dev/null", archive], env=env, check=True
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check-connection", action="store_true", help="Test the database login without creating a backup."
    )
    parser.add_argument("--require-mydiary", action="store_true", help="Require the complete myDiary v2 archive inventory.")
    options = parser.parse_args()
    if sys.platform != "darwin" or not (sys.stdin.isatty() and sys.stdout.isatty()):
        raise ValueError("Run the backup locally in the Mac Terminal.")
    os.umask(0o077)
    env = backup_connection()
    if options.check_connection:
        check_connection(env)
        return
    if not all((CLIENTS / name).is_file() for name in ("pg_dump", "pg_restore")):
        raise ValueError("PostgreSQL 17 backup clients are unavailable on this Mac.")

    destination = Path.home() / "RajanKiranaBackups"
    if destination.exists() and destination.is_symlink():
        raise ValueError("Use a regular folder for the local encrypted backup.")
    if (destination.resolve() == REPO or destination.resolve().is_relative_to(REPO)):
        raise ValueError("Select a backup location outside the repository.")
    destination.mkdir(mode=0o700, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    image = destination / f"rajan-kirana-{stamp}.sparseimage"
    print("Save a unique 20-character or longer recovery passphrase in your password manager.")
    passphrase = getpass.getpass("New backup recovery passphrase: ")
    if len(passphrase) < 20 or "\0" in passphrase:
        raise ValueError("The passphrase must have at least 20 characters.")
    if passphrase != getpass.getpass("Confirm backup recovery passphrase: "):
        raise ValueError("The passphrases differ.")

    print("Creating the encrypted backup image…", flush=True)
    image_command(
        ["create", "-size", "2g", "-type", "SPARSE", "-fs", "APFS",
         "-volname", "RajanKiranaBackup", "-encryption", "AES-256", "-stdinpass", image],
        passphrase,
    )
    properties = plistlib.loads(subprocess.check_output(["/usr/bin/hdiutil", "isencrypted", "-plist", image]))
    if properties.get("encrypted") is not True or properties.get("passphrase-count") != 1:
        raise ValueError("The disk image did not pass the encryption check.")
    mount = Path(mkdtemp(prefix="rajan-encrypted-mount-"))
    mounted = False
    try:
        attach = ["attach", "-nobrowse", "-mountpoint", mount, "-stdinpass", image]
        image_command(attach, passphrase)
        mounted = True
        print("Enter the existing Supabase database password at the PostgreSQL prompt.", flush=True)
        subprocess.run([REPO / "scripts/backup-db.sh", "--prompt-password", mount], env=env, check=True)
        image_command(["detach", mount])
        mounted = False

        print("Reopening the encrypted image read-only and checking its archive…", flush=True)
        image_command([*attach[:1], "-readonly", *attach[1:]], passphrase)
        mounted = True
        verify_archive(mount, env, options.require_mydiary)
    finally:
        if mounted:
            image_command(["detach", mount])
        if mount.exists():
            mount.rmdir()

    with image.open("rb") as encrypted:
        digest = hashlib.file_digest(encrypted, "sha256").hexdigest()
    receipt = image.with_suffix(".sparseimage.sha256")
    receipt.write_text(f"{digest}  {image.name}\n")
    subprocess.run(["shasum", "-a", "256", "-c", receipt.name], cwd=destination, check=True)
    print(f"Encrypted backup verified: {image}")
    print("Copy the encrypted image and its .sha256 file to a second private location.")
    print("Keep the passphrase in the owner's password manager, separate from the image.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError, KeyboardInterrupt) as error:
        if "--check-connection" in sys.argv[1:]:
            print(f"Connection check failed: {error}", file=sys.stderr)
        else:
            print(f"Backup incomplete: {error}. Use only an image with a verified checksum receipt.", file=sys.stderr)
        sys.exit(1)
