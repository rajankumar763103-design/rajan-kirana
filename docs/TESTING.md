# Testing

## myDiary hosted route mode

Run `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test tests/mydiary-notebook-mode.test.mjs` for the mode matrix, build seal, and worker precache and denial checks. The browser harness supports `--hosted-routes` and `--local-routes` in place of `--phase05` for the focused route tests. The hosted-mode fixture uses the production-build metadata and a fictional canonical host, and intercepts the Supabase client transport to use only the disposable loopback provider. It verifies an untrusted host is denied, anonymous and inactive users cannot read private snapshots or CSV, authorized roles can read, the closed v2 database gate refuses edits, and an installed legacy launch promotes without putting private pages in Cache Storage.

This fixture does not exercise the Netlify adapter, live Supabase Auth, PostgREST or managed recovery. See the [release checklist](MYDIARY_RELEASE_CHECKLIST.md) for those acceptance gates.

## myDiary native PostgreSQL 17 safety rehearsal

Use an installed PostgreSQL 17 server and matching client binaries on the Mac. Pass the absolute binary directory. The script starts a new trust-authenticated cluster with a private Unix socket and no TCP listener. Every command names the fixture socket and database explicitly. The script stops the cluster, detaches the encrypted image, and removes its temporary directory when finished.

```sh
PYTHONDONTWRITEBYTECODE=1 python3 supabase/tests/rehearse-mydiary-native.py /absolute/path/to/postgresql-17/bin
```

Two real sessions race competing rate saves, inline batch rollback, CSV confirmation and routine inserts, and folder edits. The rehearsal waits for PostgreSQL to report each lock before releasing the first transaction. It tests the legacy and v2 writer fences with in-flight writes, then restores a post-write custom-format incident archive from an AES-256 image into a separate database. Compare rows, grants, RLS, approved mapping, sequences, legacy compatibility and the v2 read-only snapshot. The managed Auth and PostgREST checks still use a separately approved environment. [Release checklist](MYDIARY_RELEASE_CHECKLIST.md)

Passed on native PostgreSQL 17.12. The restore rejected the wrong passphrase, reopened read-only, verified archive checksums and inventory, and restored into a fresh database with the fixture roles provisioned in the cluster. Restored rows, the legacy and v2 projections, access controls and both closed writer paths matched the post-write incident checkpoint.

## myDiary Phase 05.5 CSV and recovery

Run the isolated browser harness with `--phase05` instead of `--phase04` to include the owner/staff, export, preview, import, duplicate and legacy conversion checks. The route test uses the fixture Auth/Data API, PostgreSQL validation and a 320 px Chromium view.

```sh
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test tests/backup-csv.test.mjs tests/mydiary-csv.test.mjs
node supabase/tests/rehearse-mydiary-recovery.mjs /absolute/path/to/existing/@electric-sql/pglite
```

The macOS recovery run uses only fictional data and a temporary AES-256 image. It verifies private CSV access, changed bytes, a late partial-insert failure and replay, then restores an encrypted incident checkpoint with post-cutover writes. It tests compatible reads and both write fences after restore. See the [native rehearsal](#mydiary-native-postgresql-17-safety-rehearsal) for independent sessions and the expanded-schema custom archive. Managed Supabase and owner phone acceptance remain release checks.

## myDiary Phase 05.4 owner preview and rehearsal

Use the Phase 05.3 loopback harness with `--phase04` for the combined regression, Home, Settings, service-worker and offline checks. Use `--serve` to keep a fresh fictional owner preview running on this Mac.

```sh
node tests/mydiary-browser.mjs /path/to/@electric-sql/pglite /path/to/playwright /private/path/to/screenshots --phase04
node tests/mydiary-browser.mjs /path/to/@electric-sql/pglite /path/to/playwright /private/path/to/screenshots --serve
node --test tests/mydiary-offline.test.mjs
```

The isolated server prints its assigned localhost URL. The fictional owner is `owner@fixture.invalid` and the fixture password is `fictional-preview-only`. The same password works with `staff@fixture.invalid` for the staff view. Use only these fictional credentials. The server uses a disposable PGlite database, builds without the checkout's `.env.local`, and discards changes when stopped. The simulated browser tests use the real database migrations and RLS behind a fixture Auth/Data API. Real-device installation, OS label updates and live Supabase integration are separate acceptance checks.

The Settings password link uses the existing recovery entry point. User management remains in the existing owner-side workflow. The CSV settings link identifies the legacy catalogue tools. The v2 format remains Phase 05.5.

Task 09.1 extends the rehearsal to verify automatic shop dates with the browser set to `Pacific/Honolulu`, ignored date inputs on daily saves, and date-only corrections that keep the original event. It verifies the default MRP discount flow and direct-rate option, checks that metadata edits preserve purchase history, and compares the same row across online and offline views. The form screenshots are in `phase03-regression` when running `--phase04`.

Task 09.2 uses the same isolated command and adds inline multi-rate editing, validation and stale-batch rollback, saved draft continuity through search, duplicate rows, and folder selection. The migration adds the atomic batch RPC and passes the same sort order to the offline snapshot. The updated form and editing screenshots are saved in `phase03-regression` under the chosen output directory.

## myDiary Phase 05.3 browser rehearsal

The daily notebook lives under `/mydiary`. It requires active membership, `MYDIARY_PREVIEW=1`, and an explicit HTTP Supabase configuration on `127.0.0.1` with a port. Keep the existing checkout's hosted configuration out of write tests. The browser harness builds in a temporary directory without `.env.local` and supplies its own loopback Auth and Data API fixture. It runs the actual SQL migrations in disposable PGlite, exercises the existing sign-in page with fictional identities, and opens the v2 write gate only inside that memory database.

On Node.js 24, pass absolute paths to existing PGlite and Playwright packages and a private screenshot output directory. The script uses the Mac's installed Chrome and stops its test servers when finished.

```sh
node tests/mydiary-browser.mjs /path/to/@electric-sql/pglite /path/to/playwright /private/path/to/screenshots
```

The rehearsal covers product and unit search, category navigation and preselection, one-row-per-entry lists, minimal creation, scoped rate editing, stale writes and retained input, MRP estimates, backdated corrections, cancel confirmation, return scroll, and authorized archival. It checks the main screens at 320, 360, and 390 pixels and captures screenshots at 390 pixels using fictional records. The existing [database rehearsal](DATABASE.md#isolated-rehearsal) covers the foundation schema and v1 compatibility. The browser fixture uses the real schema and RLS with a local Auth and Data API simulation. Managed Supabase integration and v2 CSV remain separate release work.

## Phase 00 checks

- Check that all requested files exist and that relative documentation links resolve.
- Verify the exact eight initial categories, the Version 1 exclusions and the phase boundaries against the brief.
- Review every staged file for credentials, personal information and actual shop records. Check the author and committer identities separately.
- Run `git diff --cached --check` before committing. After publishing, compare the remote `main` tip with the local commit and confirm repository visibility and default branch.

## Phase 01 checks

Run `npm run format:check`, `npm run lint`, `npm run typecheck` and `npm run build` from the repository root. Run `npm run dev` and open `/` in a browser. Check that all three shop details are visible at narrow phone and desktop widths, that longer lines can wrap and that the page has no horizontal overflow. Check the document title and description as part of the smoke test.

## Phase 02 checks

Validate the [example and private CSV files](../catalogue/README.md#review-and-validation). Reconcile each input observation to its product and variant where applicable. Verify raw file checksums, private Git exclusions, category totals and price provenance.

## Phase 03 checks

Run format, lint, type checking and production build. Follow the [catalogue walkthrough](CATALOGUE_UI.md#try-it-locally) in a browser. Check that all eight categories open, search matches each supported field and respects the selected category, missing and unverified states are readable, invalid category and product URLs return 404, and mobile widths do not overflow.

## Phase 03.1 checks

Run formatting, lint, type checking and a production build. In a browser, switch languages on browse, search, and detail pages. Refresh to check persistence and verify that the query and category survive a switch on search results. Try English, Hindi, brand and alias queries in both display languages. At phone widths, check all category links, product rows, pack values, and translated missing-data states. Verify that a direct private CSV URL returns 404.

## Phase 04.1 checks

Apply the migrations and run the [fictional SQL test](../supabase/tests/catalogue.sql) on a disposable database, as described in [Database](DATABASE.md#apply-and-verify-locally). Cover initial categories, price and quantity constraints, blank values, independent sale-unit prices, price history, archive visibility, and allowed and denied role operations. Verify that only the category seed remains after the rollback. Test the full Supabase authentication and Data API separately before connecting the UI.

## Phase 04.2 checks

Run format, lint, type checking and a production build. Exercise sign-in, session renewal, sign-out, denial without an active membership, and anonymous redirects using an isolated test environment. Check both catalogue languages and the private CSV 404. Use read-only hosted endpoints before the checkpoint. After the owner completes the [hosted setup](SUPABASE_SETUP.md#owner-checkpoint), run the hosted grant checks and verify password sign-in and membership against Supabase.

## Phase 05 checks

Run formatting, lint, type checking and a production build. With a disposable Supabase or PostgreSQL test environment, verify bilingual search and aliases, RLS for anonymous and non-member access, scoped writes, independent product and pack counts, and archive visibility. Validate the private import transaction and run it twice in isolation, including a price edit between runs. Compare hosted counts with the private plan after the approved import.

In Chrome on a phone-sized viewport, sign in, search in both languages, open a pack, and confirm each selling unit shows its own three prices. In a disposable environment, add a product with a blank size, set one price to zero, add an alternate selling unit without a conversion, then archive and restore the product. Confirm the price history and keep a read-only staff account out of the edit forms.

## Phase 06 checks

Run formatting, lint, type checks and a production build. Run both SQL suites on a disposable database. The register suite covers two packs of the same type, optional packing, zero, separate price units, bilingual search, conflicting batch saves and permission boundaries.

Use Chrome at 320 and 390 px to browse colourful categories, search as you type and switch languages. Open wholesale-only, loose retail and multi-variant products. Save regular and wholesale prices, refill a filtered bulk page with the Enter key, refresh and verify the values and packing quantities. Exercise adding a variant, archiving and restoring a fictional item, and leaving a dirty form. Verify that a read-only staff account cannot reach editors and a signed-out or unapproved account cannot get private search results. See [the phone walkthrough](CATALOGUE_UI.md#try-it-locally).

## Phase 07 checks

Run the original catalogue suites against the Phase 06 schema and the purchase suite after the Phase 07 migration. Verify precise discounts, unit and litre costs, unknown quantities, zero rates, one previous rate, supplier-only edits, stale batch rollback, brand defaults and owner-only settings. On a phone or a narrow browser, check live search summaries, both rate modes, quick packing preservation, bulk edits and persistent sign-in. Use fictional records for write tests.

## Phase 08 checks

Run formatting, lint, type checks, a production build and the rollback-only snapshot SQL suite. In a secure browser with fictional records, verify a slow first sync, disconnected reopen, zero requests per search keystroke, separate sessions, reconnect, partial and failed refreshes, revocation and account switching. Verify the cache contains only public assets and mobile edits require a connection. Exercise at least 1,500 products and repeat the [secure phone walkthrough](OFFLINE_DIARY.md#real-phone-testing-without-public-hosting) before rollout.

## Phase 09 checks

Run `npm run test:backup` and `npm run test:offline` with the formatting, lint, type and production build checks. Run the Phase 09 [SQL suite](../supabase/tests/admin_csv_backup.sql) on a disposable database after all migrations. Cover role boundaries, preview, unchanged existing rows, duplicate checks, atomic failure, archive restore, category editing and exact amounts. Use the [backup drill](BACKUP.md#isolated-recovery-drill) to compare real database dump and restore behavior with fictional data.

With a production build and an isolated account, verify CSV UTF-8, neutralized spreadsheet formulas, staff export denial, owner preview and repeat-import rejection. Exercise account recovery with a controlled test email route. Real mail delivery and installed-phone checks belong to the approved release.

## Application acceptance checks

| Area | Checks |
| --- | --- |
| Browse and search | Navigate categories on a phone. Verify English, Hindi, brand and local name queries with approved examples. Check pagination and exclude archived records from browse results. |
| Categories | Add, rename, reorder and archive categories and optional subcategories through the owner UI. Verify ordering persists and existing assignments remain manageable. |
| Products and prices | Add and edit multiple variants for one product. Verify independent counts, archive behaviour, exact price values and blank sizes and prices. |
| Access | Verify unauthenticated users and unauthorized accounts cannot use management or data exchange. Check read permissions for each agreed audience and price tier. |
| Excel and CSV | Round-trip Hindi, blank cells and recorded zero values. Validate formats, duplicate IDs and bad rows. Check that repeated imports follow the agreed update rules and exports treat untrusted text safely in spreadsheet apps. |
| Scale and PWA | Exercise indexed search and paging with thousands of records in an isolated test environment. Check installability and confirm sensitive responses stay out of service-worker caches. |
