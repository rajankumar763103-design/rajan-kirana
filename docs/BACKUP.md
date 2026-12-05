# Backup and recovery

## myDiary v2 CSV

Use **Settings → Import / Export** as owner or admin. Downloads are private and include one active independent entry per row. Use **Download v2 template** for new entries. Select the UTF-8 CSV, choose **Preview CSV**, and check the counts, sample and any reported issues before selecting **Import new entries**. The same file and folder revisions must still match. A rejected row cancels the complete batch. Existing or archived keys are protected even when a name or unit changes.

- Use `version=2` and a stable, unique lowercase `entry_key` for each independent entry. A UUID or a key such as `shop-entry-001` works. Same-name and same-unit entries are allowed and receive a review hint. Keep the same key on subsequent copies to prevent replay.
- Keep free-text units and names as entered. Use stable category keys from the Settings page, such as `rashan` or `mrp/<folder-uuid>`, with `|` between placements. A custom folder UUID must exist in the target. If it differs, review and map it explicitly before importing. Set `rakesh_confirmed=true` only for genuinely confirmed items in that folder. Aliases are a JSON list of strings. A size must travel with its unit.
- Use a plain decimal rate, including explicit zero. For a dated purchase, enter its date as `YYYY-MM-DD` and supply `mode=direct` with `direct_rate`, or `mode=discount` with `purchase_mrp` and `discount`. Leave `current_rate` blank to calculate it, or supply the exact unrounded value as a check. Leave unknown rates and dates blank. When an existing rate is known but its date is unknown, it can be a legacy observation. The optional `legacy_rate_at` records the historic update time, and the observed rate never gets an invented purchase date. `verified_mrp` and `remembered_mrp` have separate meanings from a particular purchase's MRP.
- v1 conversion is available in the same preview. It follows the approved category map, creates one entry per variant or variantless product, keeps names and applicable labels as aliases, and leaves purchase dates unknown. Review a row separately if its recorded quantity is other than one in the base unit, its packing or supplier field is populated, or its verified MRP is in another unit. Keep the original legacy file and the existing legacy CSV workflow. The converter maps the old MRP category to the main MRP category and requires separate confirmation before assigning a product to Rakesh Masala.
- The export represents the active catalogue and effective pricing at export time. Full purchase and correction history, archived records, original legacy evidence, membership, functions, grants, and migration history require a full database backup. The import limit is 750 KB and 2,000 data rows. Split larger uploads into independently reviewed batches.

## Daily-use CSV

In **Settings → Backup and CSV**, owner and admin can download the active catalogue. The UTF-8 CSV has a byte-order mark for Excel and includes product and variant fields, the primary verified MRP and its unit, purchase mode, amount, discount, quantity, packing and Mahajan. The calculated-rate column is a display check. For full history, archived records, aliases, memberships, and all legacy prices, keep a database backup. [Microsoft guidance on UTF-8 CSV](https://support.microsoft.com/en-us/office/opening-csv-utf-8-files-correctly-in-excel-8a935af5-3416-4edd-ba7e-3dfd2bc4a032)

- Keep the export private. In Excel, use **Data → From Text/CSV** and treat names and keys as text if needed. The exporter quotes cells and prefixes spreadsheet formula-like text. Preserve the original export before sharing or editing copies. [CSV formula injection reference](https://owasp.org/www-community/attacks/CSV_Injection)
- For new records only, download the blank template. Keep the header. Use active category and unit codes such as `rasan`, `kg`, `packet` or `tin` from the catalogue or export. Give each product one unique lowercase key. Repeat that product key with consistent product fields for each variant. Give each variant a distinct key within the product. For a product without variants, keep the variant fields blank.
- Enter `direct` with `purchase_amount`, or `discount` with `purchase_mrp` and `discount`. Leave unknown values empty. A recorded zero is valid. Use plain decimal numbers without currency or separators. When editing rate inputs, leave `calculated_rate` blank or enter the exact recomputed value. The database computes the saved rate.
- Save as **CSV UTF-8** with comma separators. Select the file, choose **Preview CSV**, check the item counts and sample, then choose **Import new records**. The app rechecks the same file on confirmation. A duplicate or invalid row stops the batch. Existing and archived matches are protected. Correct an existing record in its product editor. The file limit is 750 KB and 2,000 data rows per batch.

## Weekly full database backup

Use matching PostgreSQL command-line clients for the linked project's major version. The trusted Mac can use `export PATH="/opt/homebrew/opt/libpq@17/bin:$PATH"` after PostgreSQL 17 clients are installed. In Supabase **Connect**, select the **session pooler** connection on port 5432 if the direct IPv6 connection is unavailable. Take the exact host, database and user from that screen. Keep the database password in a password manager. Use the provider's CA certificate and verified TLS. This dashboard credential is for a trusted computer only. [Supabase Postgres connections and SSL](https://supabase.com/docs/guides/database/connecting-to-postgres)

```sh
export PGHOST='<host from Connect>'
export PGPORT=5432
export PGUSER='<user from Connect>'
export PGDATABASE='postgres'
export PGSSLMODE='verify-full'
export PGSSLROOTCERT='/private/path/to/supabase-ca.crt'
./scripts/backup-db.sh '/Volumes/EncryptedBackup/RajanKirana'
```

Enter the password when PostgreSQL prompts. The script makes one PostgreSQL-consistent custom archive across database schemas and records its contents and checksum. It includes every diary table, purchase history, categories, aliases, archived rows, legacy MRP/selling values, and database Auth records and migration history visible to the connection. Choose a Supabase database administrator connection for full coverage and review the archive inventory for those schemas. Auth records can include password hashes or sessions. Treat the entire archive as highly private.

Check the result with `shasum -a 256 -c SHA256SUMS` from inside the new backup folder. Keep the last four weekly copies and a second encrypted copy on a separate device. Back up again before a release, data import or risky correction. Store the release commit, Supabase project settings, Auth email template and provider recovery instructions privately. Database archives cannot recreate dashboard settings, custom SMTP credentials, project API keys or storage objects. The diary uses no Storage buckets.

## Encrypted Mac backup

From the project directory in the owner’s **Mac Terminal**, check the database login first.

```sh
python3 scripts/backup-encrypted-macos.py --check-connection
```

At the hidden prompt, enter the existing Supabase database password as saved. The helper uses the linked session pooler on port 5432 and the project-qualified username with verified TLS. It ignores saved PostgreSQL services and passwords. The test runs only a read-only query and prints `Read-only connection check passed.` on success.

After the check passes, run the full backup.

```sh
python3 scripts/backup-encrypted-macos.py
```

Keep a strong, unique backup recovery passphrase in the owner’s password manager. Enter that passphrase at the disk-image prompts and the existing Supabase database password at the PostgreSQL prompt. The helper creates an AES-256 disk image in `~/RajanKiranaBackups`, writes the dump inside it, ejects and reopens it read-only, checks the internal checksum and required tables, and reads the entire archive. It records and verifies a separate checksum for the encrypted image.

After the v2 schema is present, use `--require-mydiary` for a cutover or incident backup. It requires the full v2 inventory, including import keys, mapping, write controls, sequences and recovery-critical RPCs. With the flag omitted, a legacy-only dump still works, and a dump containing any v2 table is checked for the complete v2 inventory.

Copy the pair of files, `.sparseimage` and `.sparseimage.sha256`, to a second private location. Keep the passphrase separate. To recover, verify the image checksum, then open the image read-only on the trusted Mac with the saved passphrase. Verify the archive checksum inside it and follow the isolated restore drill. The owner runs this backup manually.

The current workspace uses the Git-ignored Supabase root CA in `supabase/.temp/backup-root.crt`. For a new machine or a certificate rotation, obtain the current CA in the linked project’s **Database → SSL Configuration** and pass its path in `PGSSLROOTCERT`. Keep verified TLS enabled. [Supabase SSL configuration](https://supabase.com/docs/guides/platform/ssl-enforcement)

## Isolated recovery drill

Use a disposable PostgreSQL server of the same major version. Provision the same extension set and database roles in it. They are cluster-owned and a per-database archive has references to them. Use a separate connection and a fresh database, and verify its address and name before restoring.

```sh
# Run against a disposable LOCAL server and a new database name.
createdb rajan_restore_drill
pg_restore --dbname=rajan_restore_drill \
  --single-transaction --exit-on-error --no-owner '/private/backup/database.dump'
```

Before restoring an archive, verify its checksum. Compare catalogue, purchase and legacy values, archived rows, rate history, membership relationships, functions and RLS. In a managed Supabase replacement project, provider-owned Auth and extension objects already exist. Rehearse the supported logical-restore procedure on a new project with the recovered app schemas and Auth data, or get help from the maintainer for the archive selection and ACLs. Preserve migration history separately if using the CLI procedure. Test fresh sign-in and reset application credentials before pointing any staff phone at the new project. [Supabase logical backup and restore](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)

The native restore drill in Phase 09 uses fictional records. Recovery to a replacement managed Supabase project also requires checking provider-managed Auth, SMTP, API keys and platform settings. Keep the source project intact until a replacement passes checks.

## Phase 05.5 recovery rehearsal

The fictional rehearsal puts a post-write PostgreSQL data-directory archive into a temporary AES-256 macOS disk image. It verifies the image digest, rejects a wrong passphrase, opens the image read-only, verifies the internal archive checksum and restores into a separate disposable database. Memberships, the migration ledger, the CSV import identifiers, archive state and purchase history are compared with the incident checkpoint. Use a post-write checkpoint when rolling back after v2 writes have started. A pre-cutover backup cannot contain the later entries or purchase events.

The original rehearsal used embedded PostgreSQL and a data-directory archive. The later [native PostgreSQL 17.12 rehearsal](TESTING.md#mydiary-native-postgresql-17-safety-rehearsal) also passed with a `pg_dump` custom archive restored into a fresh isolated database. Roles were provisioned in the isolated cluster first. Managed Supabase restore remains a release check.

## Free automation decision

The simplest reliable free workflow for three phones is a weekly manual backup on the trusted Mac and a second encrypted copy. Supabase recommends making logical exports for Free projects. Its managed customer-accessible daily backups and PITR are paid options. A future local `launchd` schedule can call the same backup script using a private, mode-0600 `PGPASSFILE`. It needs a reliably awake Mac, the encrypted destination mounted and someone to review failures. Off-device CI would add database credentials and storage/access management. Keep backups out of public repository artifacts. [Supabase backup availability](https://supabase.com/docs/guides/platform/backups)
