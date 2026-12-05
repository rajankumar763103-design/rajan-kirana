# Database

Phase 04.1 defines the PostgreSQL foundation for the staff catalogue. Phase 05 uses this schema for the signed-in catalogue. The migrations are under [supabase/migrations](../supabase/migrations).

## myDiary Phase 05.2 additive model

[Model migration](../supabase/migrations/20261204050200_mydiary_model.sql) adds independent entries, permanent roots, one-level folders, many-to-many placements, and append-only purchase events. Root IDs match the six retained legacy category IDs. The new names and order live separately, so renaming a myDiary root does not affect the existing app. Removing a folder archives its placements and preserves one direct parent placement per affected entry, including entries later restored from archive. Search and snapshots return one row per entry ID.

[Mapping migration](../supabase/migrations/20261204050201_mydiary_legacy_mapping.sql) creates maintainer-only inputs, durable source links, review reasons, and the separate `private.diary_backfill()` function. Applying either migration does not copy, update, or archive legacy business rows. The backfill must be invoked explicitly while v2 writes are closed. It maps every persisted variant, variantless product, and separately confirmed pack to a deterministic UUID, preserving source IDs, archived status, and lookup evidence. It stops on a stale, changed, or missing input. Rakesh placement requires a reviewed source decision. Hierarchy, name, and ambiguous rate cases can remain held for review. [Mapping and unresolved decisions](MYDIARY_MIGRATION_MAPPING.md)

Only a confirmed legacy purchase basis contributes a current amount. Explicit single-quantity buys in the matching base unit with no separate packing qualify automatically. Other bases require confirmation against the exact source rate revision. Historic timestamps remain labeled as changes. New dates default to today in `Asia/Kolkata`. A backdated purchase cannot displace a newer dated event. When an undated legacy amount remains current, a dated event stays in history pending explicit confirmation of relative order. Same-day purchases use recording order as the proposed tiebreaker. Corrections and voids append records, and only an authorized owner or admin can correct another member's event under the current implementation.

### SQL interfaces and security

| Operation | Interface and enforcement |
| --- | --- |
| Catalogue and units | `diary_catalogue`, `diary_active_locations`, `diary_search`, and `diary_unit_suggestions` read through active member RLS. Search is global and partial, including original aliases. A normalized unit key deduplicates suggestions while leaving entered units intact. |
| Entry and rate writes | `diary_save_entry` uses a stable caller-supplied UUID and expected revision. `diary_record_purchase` uses an entry revision and request UUID, with exact decimal calculation, server-authoritative dates and stable MRP category membership. Corrections name an event on that same entry. No-change saves and request replays do not add events. |
| History | `diary_purchase_history` separates dated events from legacy rate changes. Historical amounts use decimal strings. Ambiguous legacy totals are visible only to authorized administrators in this projection. An independently mapped alternate pack does not inherit a variant's purchase history. |
| Administration | `diary_save_category`, `diary_set_archived`, `diary_preview_folder_removal`, `diary_remove_folders`, and `diary_legacy_reviews` require owner/admin rights for their administrative actions. Batch writes recheck revisions or a preview token before changes. Active staff can add entries and record rates. New Rakesh placement requires explicit identity confirmation, and assigning an existing entry to that folder requires owner/admin access. |

The new tables use RLS and explicit grants. Ordinary clients have no direct write grant, audit mutation or hard-delete path. Anonymous users cannot execute the new read or write functions. Disabled accounts and nonmembers cannot browse or write. The separate private v2 write gate defaults closed and can only be changed by a trusted database maintainer. The existing app, role policies, v1 APIs, CSV functions and legacy writers remain in service. Fencing v1 writes belongs to the separately approved production cutover.

### Offline, CSV, and backup compatibility

- `diary_snapshot_v2()` is a private database payload for a future authenticated route. It returns version, timestamp, counts, stable roots, active folders, entries and placement edges. Money and revisions are strings and unknown fields are null. The future HTTP wrapper must authenticate the account, add an opaque shop/account scope, set private/no-store headers, and preserve the 72-hour expiry and account-change behavior. Keep v1 and v2 contracts distinct and test worker/response version mismatch before enabling v2 on devices.
- The v1 preview, export and confirm remain available during expansion. Phase 05.5 adds the v2 format and reviewed v1 conversion. See the [CSV and recovery guide](BACKUP.md).
- Extend the encrypted backup inventory before release to cover all diary public/private tables, their id sequences, functions, grants and legacy mapping/evidence. Keep the old tables, Auth, and ledger in the same full dump. The disposable PGlite data-directory restore exercises expanded data and permissions, while native custom-format dump/restore and the encrypted macOS workflow still need an isolated rehearsal before cutover. [Backup guide](BACKUP.md)

### Isolated rehearsal

On Node.js 24, pass the absolute root of an existing PGlite package with its bundled `pg_trgm` extension. The script creates only in-memory PostgreSQL databases with simulated Auth roles and fictional records.

```sh
node supabase/tests/rehearse-mydiary.mjs /absolute/path/to/existing/@electric-sql/pglite
```

It runs the five existing SQL suites at the appropriate schema checkpoints, exercises schema and backfill rollback, compares legacy rows and v1 reads, checks deterministic IDs in a second database, covers the database portions of F01–F12, and restores a data-directory archive into a fresh disposable database. Native concurrent sessions, live Supabase Auth/Data API, the separate Phase 05.5 CSV route, and installed PWA handover are outside this rehearsal. [Verification matrix](MYDIARY_VERIFICATION_MATRIX.md)

## myDiary Phase 05.3 daily workflow

The [daily workflow migration](../supabase/migrations/20261205050300_mydiary_daily_workflow.sql) adds two invoker RPCs. A nonempty term in `diary_browse` searches name, unit and aliases across the active catalogue. With an empty term it can show a direct category or folder listing. Both paths paginate in stable alphabetical order and deduplicate by entry ID. `diary_add_product` calls the existing entry and purchase operations in one transaction. A rejected first rate rolls back the entry and all its placements. Existing grants, RLS, and the default-closed write gate remain in effect. This migration was applied only to the disposable browser fixture. [Browser rehearsal](TESTING.md#mydiary-phase-053-browser-rehearsal)

## myDiary Phase 05.5 CSV and recovery

[The additive migration](../supabase/migrations/20261205050500_mydiary_csv_recovery.sql) adds owner/admin export and append-only import, a private stable-key registry and a default-open legacy compatibility fence. Confirmation rechecks the file digest, its validated database payload, and current root and folder revisions. It locks those categories and serializes import-key confirmation in the same transaction as entry and opening purchase inserts. Entry UUID uniqueness also protects against a concurrent normal add. The v2 write gate must be open for confirmation. A preview does not write records.

For a future approved cutover, close the legacy writer fence before making v2 authoritative. Keep one writer during transition. For rollback after any v2 write, close v2 writes and keep the legacy writer fence closed. Use the current compatible read-only v2 build or a forward repair so new records stay visible. Rehearse a restore from an incident checkpoint and compare its fingerprints. An old legacy-only app can omit new entries and is unsuitable as the ordinary rollback target after v2 writes. [Backup guide](BACKUP.md#phase-055-recovery-rehearsal)

## Phase 07 purchase diary

The migration adds `purchase_rates` with one current rate per variant and `brand_purchase_defaults` with an optional discount per brand. A direct entry stores its exact INR amount. A discount entry stores the MRP and percentage actually used. PostgreSQL calculates `MRP × (100 − discount) ÷ 100` with decimal arithmetic. Brand settings prefill new entries and saved entries keep their original inputs.

The existing `price_history` table also records previous and new purchase snapshots on amount or purchase-basis changes. Supplier edits stay on the current rate and never move the date of a prior price. The purchase view exposes the most recent prior snapshot. It calculates unit costs only for a known positive quantity and derives a litre cost only from a known count and known volume per variant. A verified MRP can be selected by the user in the discount editor. Enter the MRP for the full purchase quantity.

The purchase view and transaction run with the signed-in user's database role. Active members can view and edit current products and rates. Changing archive state or administering defaults, categories and units requires owner or admin permission. Existing MRP, retail and wholesale rows are untouched by purchase edits. The Phase 07 migration seeds only the Tin unit vocabulary and leaves purchase rates and discounts empty.

## Phase 08 snapshot and categories

`diary_snapshot()` runs one read-only PostgreSQL statement under the member's RLS permissions. It returns active categories, products and aliases, and variant purchase details with their counts. The API adds an opaque account and shop scope. The snapshot excludes legacy selling prices.

The migration renames the existing Rakesh category in place and creates Oil & Refine. The category keeps its stable identity, and the MRP category sets an editable initial rate mode in the purchase form. Reviewed product moves use original source evidence or an explicitly saved purchase discount mode. The movement records stay in the ignored private validation directory.

## Phase 09 admin CSV

Owner and admin can export the active catalogue or preview new records for import. Confirmation checks the same file again and waits for an exclusive catalogue write lock before duplicate checks. Ordinary product writes and simultaneous imports cannot pass that check at the same time. The append-only transaction uses existing MRP and purchase functions, maintains database history and rolls back on any failure. See [backup and restore](BACKUP.md) for whole-database recovery.

## What the tables hold

| Table | Purpose |
| --- | --- |
| `categories`, `subcategories` | Editable English and Hindi category names, display order and archive dates. A subcategory belongs to one main category. |
| `products` | One row for each product, with names, optional brands and category. Its optional subcategory must belong to the same main category. |
| `product_aliases` | Alternate spellings and local names linked to a product. Duplicate aliases for one product are rejected regardless of case. |
| `variants` | A distinct pack or size of a product. A known size has a value and a unit. Each variant has one known base selling unit. |
| `selling_units` | The editable list of units and their English and Hindi labels. The future owner can define the units used in the shop. |
| `variant_selling_units` | The selling options for one variant. A regular option can store a base-unit conversion. A dedicated wholesale option can store its own optional quantity and quantity unit. |
| `unit_prices` | The current MRP, retail price and wholesale price for one variant and selling unit. |
| `price_history` | Old and new prices, timestamp, account ID, base conversion and any wholesale quantity and unit at the time of a price change. |
| `shop_members` | One link per approved Supabase Auth account, with a role, optional staff permissions and a disable date. |

## How selling units and prices fit together

A **product** can have several **variants**. Each variant gets a base sale option automatically. For a variant with packet as its base unit, one packet equals one base unit by definition. A separate carton option can record the verified number of packets in a carton. A bag can likewise be defined in kilograms, and a box in pieces. An unknown conversion stays `NULL`.

Each sale option automatically gets one row with three blank prices. Editing any price changes only that field for that option. The schema never multiplies a packet price to set a carton price. A product can have no variants until the owner confirms its packs. A variant may have an unknown net size even when its base selling unit is known.

Amounts use exact decimals in INR. The database accepts zero and rejects negative amounts or amounts with more than two decimal places. Size and conversion quantities must be positive, with up to six decimal places. Where an amount is unknown or conflicting, keep it blank. Pack denominations and untyped amounts stay in the private source audit until verified.

The database records a history entry when at least one price actually changes. Clearing a price is a change. The snapshot preserves the conversion in effect and the user ID, if the write has a signed-in user. This ID remains in history after an account is removed. Keep sale option identity stable. If a packaging change makes it a different product pack, use a new variant or sale option and archive the old record where applicable.

## Phase 06 selling price register (historical)

The original products, variants, options, prices and history keep their IDs. Phase 06 adds optional packing quantity fields to existing selling options and permits multiple dedicated wholesale options with the same packaging type and different quantities. Regular sale options remain unique per variant and unit. An explicit blank packing quantity stays blank. Existing known base conversions can still be displayed for older wholesale options.

The editor uses one MRP and one retail price per variant. Each price points to its original unit or an intentionally selected replacement unit. Legacy rates on other options remain available. Wholesale has one independently priced row per pack configuration. The write function saves the product, variant and changed prices in one transaction. It compares the previously shown values to the current database values before applying edits. A stale bulk price cancels the entire submitted page. Quick and bulk actions write price amounts only.

The price RPCs use the signed-in account’s existing permissions and RLS policies. Creating a new selling option or changing the packaging requires catalogue permission as well as price permission. Direct database grants keep the same separation. The schema includes a shared unit vocabulary and contains no sample product records.

## Access and archiving

Row Level Security, or RLS, is a database check that runs even if a caller bypasses the future interface and uses the data API directly. Explicit SQL grants also restrict which operations and columns a request can use. [Supabase RLS guide](https://supabase.com/docs/guides/database/postgres/row-level-security)

| Access | Allowed operations |
| --- | --- |
| Signed out, signed in without membership, or disabled | No catalogue or price access. A signed-in disabled member can still read their own membership row. |
| Active staff | Read active categories, products, variants and all three current prices. |
| Staff with catalogue permission | Add or edit catalogue data and selling-unit conversions, archive or restore records, and view archived catalogue rows. |
| Staff with price permission | Update the three price fields for sale options visible to them. |
| Staff with history permission | Read price history, including changes to archived items. |
| Admin | Manage catalogue data and prices and read history. |
| Owner | Admin access plus managing staff and admin membership and permissions. |

The first owner must be provisioned by a trusted database administrator after a real Auth account exists. Normal data API users cannot assign or change the owner role, hard-delete catalogue records, or write audit history. Helpers live in a private schema outside the Data API. A catalogue editor can see archived rows for restoration. The normal staff browse path suppresses archived categories, products, variants and sale options and their dependent prices. Archiving preserves the rows and their links. A base sale option follows its parent variant and cannot be archived independently.

## Search and identifiers

Stable IDs link records. Unique category and product slugs and a variant code within each product support lookup. Foreign-key indexes support catalogue joins. Trigram indexes support partial matches against the combined English and Hindi names and brands or the alias text. Search ranks exact and partial matches ahead of typo matches across Unicode names, brands and aliases. Common spellings use a small local vocabulary and all queries keep the existing category filter and page limit. Verify query plans if the catalogue grows substantially.

## Imports and backups

The existing [CSV format](../catalogue/README.md) remains a private review format. Before production import, require owner confirmation of each product and its variant identity. Exclude ambiguous products, uncertain variants and unconfirmed records. Import only verified sizes, conversion quantities and price amounts, leaving missing or conflicting values blank. Preserve both originals and their reconciliation privately. Confirm import identifiers, handling of a blank update and any mapped selling units when the import workflow is approved.

A future protected export should retain links between products, variants, sale units, prices and history. Test backup and restore on a separate database before relying on it. Product photos, upload fields and image storage are outside this schema.

## Phase 05 original-source import

The owner authorised the clear subset of the original list and supplied identity and price corrections. The private import plan records provenance, exclusions and merges. Structured prices and explicitly identified MRPs are loaded only to the relevant base unit. Retail, wholesale, unknown net sizes and unverified conversions stay blank. Additional-only suggestions are excluded. The import transaction uses stable IDs and writes initial MRPs only for newly inserted variants, so a rerun preserves staff edits and avoids duplicate history. Keep the plan and its reconciliation under the ignored private data directory.

Compare source counts with the hosted counts after import. The initial empty-catalogue audit in the earlier setup guide is for the pre-import state.

## Apply and verify locally

Apply the migrations in order to a disposable Supabase database. The first defines the catalogue and its policies, the second seeds the eight approved categories, and the later migrations add search and the mobile price register. Product data and user accounts are provisioned separately.

On a disposable local Supabase database with `psql` installed, set `LOCAL_DATABASE_URL` explicitly to that database. Run from the repository root.

```sh
psql -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" -f supabase/migrations/20261129040100_catalogue_foundation.sql
psql -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" -f supabase/migrations/20261129040200_initial_categories.sql
psql -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" -f supabase/migrations/20261201050100_catalogue_search.sql
psql -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" -f supabase/migrations/20261201060100_mobile_price_register.sql
psql -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" -f supabase/tests/catalogue.sql
psql -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" -f supabase/tests/mobile_register.sql
psql -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" -f supabase/migrations/20261202070100_purchase_rate_diary.sql
psql -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" -f supabase/tests/purchase_diary.sql
psql -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" -f supabase/migrations/20261202080100_offline_diary.sql
psql -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" -f supabase/tests/offline_diary.sql
psql -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" -f supabase/migrations/20261202090100_admin_csv_backup.sql
psql -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" -f supabase/tests/admin_csv_backup.sql
```

For the hosted project, follow the [owner checkpoint](SUPABASE_SETUP.md#owner-checkpoint) to review the target, dry-run and validate the grants after the controlled migration. Run the baseline suites before Phase 07, then run the purchase suite after its matching migration. Skip reapplying migration files the local Supabase CLI already applied. The [SQL test](../supabase/tests/catalogue.sql) uses fictional records in a transaction and rolls them back. Local Phase 04.1 checks used PGlite PostgreSQL 17.5 and 19.0 with simulated Supabase request roles, Auth functions and default grants. Full Supabase Auth sign-in and Data API integration require a separate verification.
