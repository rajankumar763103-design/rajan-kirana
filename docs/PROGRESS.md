# Progress

## myDiary Android catalogue recovery 2026-12-09

- Confirmed that the authenticated production snapshot opened on the affected Android phone. The installed app showed the current release’s loading message, and production logs showed no snapshot request from the stalled app.
- Bounded IndexedDB operations and bundled the existing store with the app. If storage stalls, the app can load the authorized catalogue for the current session. A mobile-width regression verified recovery, automatic Online sync and search without network requests after loading.

## myDiary sync and offline navigation 2026-12-09

- Product and rate saves return the authorized catalogue and update local search immediately. Online activation starts one background sync, valid empty catalogues stay ready, and a blocked storage upgrade reports promptly.
- Warm Home, Products, Settings, folders and product previews use the local catalogue. In the same 360 px Chromium run with 4× CPU throttling and about 2,000 fictional entries, navigation medians changed from 6–276 ms to 3–10 ms, search stayed at 5 ms, and measured route requests fell from 17 to zero. Focused empty, blocked storage, failed background sync and save checks passed.

## myDiary production release and cleanup 2026-12-09

- Applied the card-pricing migration and reconciled the production catalogue, purchase history, categories, accounts and settings. Published and pushed `4a575d6`. Verified the live sign-in page, private API denials and the published worker.
- Verified separate site and database bindings before deleting the fictional Netlify project and its Supabase project, including the logical restore database. GitHub and the Mac checkout have only the main branch. Moved generated local files to Trash.
- Verified a fresh encrypted recovery archive and its SHA-256 receipt locally and in owner-only Drive. Emptied both production catalogues and their product, price, history and mapping tables. Account, category, folder and settings fingerprints matched. Published cache reset `ae8916b` and verified the live worker and storage module. Manual entry is enabled.

## myDiary live search and price cards 2026-12-09

- Added local live search, offline-first browsing with an Online toggle, and parent category lists that include subcategory products once. Add Product uses the current folder or defaults to the first main category.
- Added separate inline purchase rate and MRP boxes. Saving a blank price keeps prior purchase history. The migration supports products and purchases with an unknown unit.
- Passed the local production build, lint, type checking, 17 focused unit tests and the 320 px browser regression against fictional data. The production migration and deployment await approval.

## Post-launch ecosystem audit 2026-12-07

- Verified that the production Netlify site uses only the production Supabase project. Its current and previous myDiary deployments are ready on the same site. The private staging site uses the separate fictional project with 2,000 catalogue entries, five test accounts and an isolated restore database. Permanent removal of the two staging resources awaits owner approval.
- GitHub now has only `main`, with no active pull requests or Actions workflows. Removed six merged branch names after recording their exact tips privately. The Mac checkout is on `main`. Pruned one stale worktree record and moved nine generated local items to Mac Trash.
- Kept both verified encrypted production backup sets and their SHA-256 receipts in the owner-only Drive folder. Separate local production backups, rollback records, essential migrations and recovery tools were retained. No matching Drive test artifacts were found.

## myDiary mobile navigation clearance 2026-12-07

- Netlify confirmed the Free account cannot remove the project badge. Reserved space below the notebook navigation on narrow screens and kept the rate-save panel above the navigation. The updated service worker refreshes the cached stylesheet.
- Verified Home, Products and Settings remained reachable with the live badge at five viewport widths. The focused offline and hosted-mode tests passed.

## myDiary release closeout 2026-12-07

- The owner confirmed that the controlled purchase synced to a second device. Physical 72-hour expiry and an upgrade from an existing legacy installation remain unverified.
- Removed the unused legacy category grid, its styles, the uncalled catalogue count wrapper and the unreferenced brand PNG. Consolidated daily use and maintenance into two short guides. Retained the historical progress, approved specification, technical recovery procedures, migrations and both app paths used for compatibility.

## myDiary production write activation 2026-12-07

- The owner confirmed production Android login, categories, search and offline reopening. Product Name and Unit are available under Categories → Edit details on a product page. Read-only mode blocked saving and left the editor link available.
- With separate owner approval, enabled myDiary writes and confirmed the legacy writer still rejects changes. Verified the owner’s single controlled purchase became the current rate and advanced one product revision. All 252 entries and placements remained, and legacy data, account state and history matched the pre-write fingerprints. The owner confirmed second-device sync.

## myDiary read-only production cutover 2026-12-06

- Applied the six reviewed migrations and reconciled all 252 entries and 252 placements against the approved mapping. Legacy products, rates, history, accounts and permissions matched the frozen source. Unverified rates and dates stayed blank, and the backfill created no purchase events.
- The owner created the post-expansion encrypted archive with `--require-mydiary`. Verified the image and receipt locally and matched both SHA-256 hashes and byte counts in the separate owner-only Drive folder. The rollback deployment and verification records are stored privately.
- Fast-forwarded `main` and published `f9f2fb5` on the original Netlify site. The live sign-in, recovery, private route and cache checks passed. The existing PWA identity and worker shell version `9.8` were verified. Both production write fences stayed closed.
- Production Android sign-in and offline acceptance, physical legacy installation upgrade and physical 72-hour expiry await device verification. Enabling writes requires separate owner approval.

## myDiary fresh production backup check 2026-12-06

- The owner completed the encrypted backup helper. Independently verified the original image’s SHA-256 receipt, encryption and owner-only file permissions. The encrypted image and receipt were copied to a separate owner-only Drive folder. Both provider-computed SHA-256 hashes and byte counts match the originals. Verification details are stored privately outside Git.
- The read-only post-backup projection matched the approved mapping rows, source and permission fingerprints, and production ledger. GitHub main, the original Netlify rollback deployment and the private staging candidate still match the preflight records. Production remained unchanged.

## myDiary mobile navigation preflight 2026-12-06

- Home, category lists and search now use the same authorized snapshot and share one search index. Suggestions and result pages stop scanning as soon as they have enough matches. Background sync and the server-backed path for cold starts, expired snapshots and writes remain in place.
- The focused mobile Chromium run used 4× CPU throttling and blocked Home and list requests. It measured 122 ms for the category, 44 ms for search and 39 ms for Home from click to heading. Back restored each view. The local pagination test, type checking and targeted lint passed.
- Deployed to the private Netlify staging site and verified the deployed package against the fictional 2,000-entry catalogue. Bounded pages, category order, suggestions and the saved rate matched the previous results. The site still rejects unauthenticated traffic. The mobile timings are from the isolated browser test.
- The owner approved **Name needs review** for the three entries. Updated and rechecked the private manifest checksum. The existing December 3 encrypted backup remains recovery evidence. The fresh production backup and second-copy verification still require the owner’s Terminal prompts.

## myDiary cutover preparation 2026-12-06

- Deployed `be34b64` to the existing private fictional staging site. Verified that its packaged server handler served staff Home and the private snapshot from staging Supabase and that the delivered catalogue module returned the expected category and exact fictional rate without a list request. Reused the focused mobile navigation regression. Both staging writer fences are closed.
- Applied the owner's migration policies to a read-only production projection. Saved an owner-only, checksummed mapping and reconciliation manifest outside Git with exact numeric strings, stable destination identities, source and permission fingerprints, and unresolved display names. Recompute it after the final write pause.
- Verified production pooler TLS, baseline migration readiness, original rollback deployment and existing Auth and recovery bindings. Hosted opt-in and site bindings await cutover approval. Reused the isolated restore and assisted recovery evidence. The fresh encrypted archive and second-copy verification require the owner's local password prompts. Production records and deployment are unchanged.

## myDiary online local catalogue and cutover preflight 2026-12-06

- Owner confirmed Android installation, offline reopening, search and navigation on staging. Physical 72-hour expiry and upgrade of an existing legacy installation are unverified. Owner approved assisted account recovery on Free.
- Online catalogue links and search reuse the authorized IndexedDB snapshot and the existing result UI while sync runs separately. Direct opens and browsers without a usable snapshot retain server-backed browsing. The focused mobile browser check passed category, search and back navigation with list network requests blocked.
- Read-only production preflight matched the project identity and seven legacy migrations and recorded the original site deployment and main tip privately. The existing encrypted backup image passed its outer checksum and encryption check. A fresh cutover backup, inner archive and second-copy verification, owner mapping decisions, and final source-to-target reconciliation remain pending. No production data, settings or deployment changed.

## myDiary Android staging fixes 2026-12-06

- Netlify team protection returned HTML 401 responses to anonymous manifest and shell fetches. The manifest and exact static shell requests now carry same-origin credentials. The worker still leaves private data and mutations on the network. Snapshot sync distinguishes the hosting login challenge from an app authorization denial and stops restarting on each route change.
- Home tiles now navigate as ordinary links before hydration. Search skips category reads, category and product data load in parallel, and suggestions stop after five matches. The staging RLS migration replaced repeated per-row membership and location checks with the same visibility rules evaluated as a set. On 2,000 fictional entries the category SQL fell from 6.13 s to 96 ms. Legacy and v2 catalogue and history fingerprints matched, and hosted browse still denied unauthorized roles.
- The staging v2 write fence caused the inline rejection. The private deployment showed the read-only message and kept the draft. In a temporary staging write window the same fictional draft saved once at ₹19.25, retained both prior history rows, and refreshed the list. Both writer fences were closed again. The hosted browser also verified the credentialed manifest link, category navigation, search and Sync Now. Seven focused tests, type checking and targeted lint passed. Production was untouched. Physical Android installation and offline acceptance still need a device retest.

## myDiary managed staging verification 2026-12-06

- On the private Netlify deployment, verified Staff sign-in, the legacy launch redirect, owner and admin management access, the owner CSV download, the 2,000-entry snapshot, staff management restrictions, disabled and nonmember denials, sign-out, and a rejected staff save with the v2 write fence closed. Reset only the five fictional Auth accounts after independently confirming the staging project identity. Physical-phone PWA acceptance remains open.
- Used one disposable Free Supabase project with fictional records. Verified both migration batches on PostgreSQL 17.12 with TLS hostname verification, the 12-entry ledger, preserved legacy catalogue and history, and disabled automatic grants. Managed Auth and PostgREST passed token renewal, sign-out, role and RLS checks, RPC dispatch, schema exposure and error checks.
- Verified 2,000-row CSV preview, import and replay rejection, exact rate history, a 2,387,576-byte snapshot and both closed write fences. Assisted Auth recovery passed token redemption, single use and sign-in with the new password.
- Restored the managed custom archive into a separate logical database in the same Free project. App data, Auth identities, ledger, sequences, grants, RLS and fences reconciled. Verified the restored owner password hash. The restore retained the target's built-in public schema and excluded provider-owned default ACL entries.
- Deployed `f58d932` to a separate Free Netlify site with team login required for all deploys. Anonymous traffic received HTTP 401. The same packaged handler passed 12 role/status and private-cache checks locally against managed Supabase. [Release checklist](MYDIARY_RELEASE_CHECKLIST.md)

## myDiary Netlify adapter verification 2026-12-05

- Fixed hosted Proxy routing when the Edge runtime lacks the serverless site variables. Proxy uses the canonical site URL and ID sealed into the Netlify production artifact. Server routes also verify Netlify's runtime site URL and ID.
- Passed five focused route and worker tests, targeted lint and the Netlify Next.js Runtime 5.16.10 build. The generated Edge handler passed legacy navigation, public precache, wrong-host and flag-off checks without runtime site metadata. The packaged server handler passed six signed-out and fail-closed checks for CSV and snapshot responses with private, no-store headers.
- The sole managed Supabase project matched the protected existing target. Automatic approval review declined provisioning a separate Free project. Managed Auth, PostgREST, recovery and private hosted Netlify acceptance remain open. [Production cutover checklist](MYDIARY_RELEASE_CHECKLIST.md)

## myDiary hosted route release candidate 2026-12-05

- Added a server-side hosted opt-in with a Netlify production build seal and matching site ID, canonical host, recovery origin and Supabase project origin. Loopback preview still works. The user session, membership, roles, RLS and database write fences remain authoritative. Legacy PWA navigation can move to v2 while precaching stays public.
- Passed the focused browser build and route tests with fictional data and the isolated mode and worker tests. Managed Supabase and Netlify adapter acceptance remain pending. Management metadata showed one active project. The Free cap leaves at most one additional active project for staging and recovery work. No new resources were created. [Production cutover checklist](MYDIARY_RELEASE_CHECKLIST.md)

## myDiary native pre-production safety checks 2026-12-05

- Prepared the [production release checklist](MYDIARY_RELEASE_CHECKLIST.md), covering the migration order, verified backups, reconciliation, hosted guards, managed Supabase acceptance and rollback before or after v2 writes. No production connection was used.
- Passed the [socket-only native PostgreSQL 17.12 rehearsal](TESTING.md#mydiary-native-postgresql-17-safety-rehearsal). Independent sessions waited on verified PostgreSQL locks for competing rate writes, inline batch rollback, CSV replay and UUID collisions, folder changes and both writer fences.
- Reopened an AES-256 incident image read-only after fictional new writes. Restored the native custom archive into a fresh database and matched post-write history, archive and mappings, catalogue projections, sequences, ledger, access rules and both closed writer paths. Managed Supabase integration, a hosted release candidate and owner acceptance remain pending.

## myDiary Task 10 | Phase 05.5 isolated CSV and recovery complete 2026-12-05

- Added owner/admin v2 CSV export, template, dry preview and append-only atomic import, with reviewed conversion of supported v1 rows. New entries keep their independent keys, exact prices, known or unknown dates, units, aliases and assignments. Existing history and archived identities are protected.
- Passed formatting, lint, type checking, the isolated production build, ten unit tests, the existing SQL rehearsal and Chromium regression. CSV checks covered private access, formula protection, duplicate names, replay, changed input, and transaction rollback after a late insert failure.
- Reopened an AES-256 image read-only and restored a fictional incident checkpoint into a fresh isolated database. Reconciled post-cutover CSV and staff rate writes, archive and history, permissions and migration ledger. Verified both write fences and the compatible read-only projection. Native independent-session concurrency and expanded-schema custom dump/restore remain unverified because only native client binaries are available. Managed restore and owner phone acceptance remain release checks. [Recovery guide](BACKUP.md#phase-055-recovery-rehearsal)

## myDiary Task 09.2 | Inline rate changes and simpler product entry 2026-12-05

- Added inline direct and MRP rate editing with an explicit atomic batch save, pinned changed-item count, cancel, and drafts that follow in-app navigation. The database preserves the shop date, history, write gate and revision checks.
- The header **+** opens Add Product with the current folder preselected where applicable. Multiple assignments remain in Edit Product Details. Duplicate names and units remain independent, ordered by name and then rate recency for online listings and new offline snapshots.
- The fictional Chromium suite passed draft retention through search and Back, validation, save outage and retry, stale-write rollback, duplicate reordering, and regression checks at 320, 360 and 390 px. Formatting, lint, type checks, the isolated production build, unit tests and the PostgreSQL rehearsal passed. The additive migration remains isolated. Phase 05.5 awaits approval.

## myDiary Task 09.1 | Simplified purchase entry 2026-12-05

- Daily Add Product and Edit Rate save the database's current `Asia/Kolkata` date. Use purchase history to correct a date. The previous event stays in history, and metadata edits leave purchases intact.
- Normal entries show the direct rate field. MRP placements default to a remembered MRP and a new discount where applicable. **Enter a direct rate** provides the optional method. Both forms omit the date picker and rate-type dropdown.
- Preserved the approved product row and aligned offline labels and touch targets with online lists. Updated the [myDiary specification](MYDIARY_SPEC.md) and [fictional browser rehearsal](TESTING.md#mydiary-phase-054-owner-preview-and-rehearsal). Phase 05.5 remains pending approval.
- Passed formatting, lint, type checks, the isolated production build, seven unit tests and the PostgreSQL rehearsal. The Chromium phone-width checks exercised automatic dates, exact MRP calculations and rounded display, history correction, and search and scroll restoration.

## myDiary Task 09 | Phase 05.4 isolated preview complete 2026-12-05

- Added the logo-only Home, six permanent category tiles, local search suggestions, simplified navigation and Settings. Owner/admin controls rename and reorder categories, manage folders, and preview and confirm batch archival. Removing folders preserves entries and promotes affected assignments to the permanent parent as needed.
- Added the myDiary manifest, shared online/offline styling, and a versioned IndexedDB snapshot with the existing 72-hour expiry. The preview preserves the installed identity and original icons. Background sync and Sync Now retain the last valid copy through transport and stale response failures. Writes require a connection and authorization.
- Passed lint, formatting, type checking, the isolated production build, the SQL rehearsals, seven unit tests and a fictional Chromium walkthrough at 320, 360 and 390 px. Confirmed global searches from every notebook page and verified folder renaming and order. At 1,500 fictional entries, 100 local index lookups in the final run measured 0.1 ms at the 95th percentile and 0.5 ms maximum. Offline typing sent no search requests. The walkthrough captured ten screenshots outside Git.
- The [owner preview](TESTING.md#mydiary-phase-054-owner-preview-and-rehearsal) uses a disposable database. The password link uses the existing recovery flow. User management and legacy CSV remain in their existing workflows. Device installation and update, managed Supabase integration, and v2 CSV remain pending. No production access or deployment occurred. Phase 05.5 needs separate approval.

## myDiary Task 08 | Phase 05.3 daily notebook preview complete 2026-12-05

- Added the isolated online notebook with shared product rows, global name/unit/alias search, category preselection and multiple placements, minimal creation, one-tap rate entry, exact MRP preview, purchase history, corrections, and confirmed owner/admin archival. Successful saves return to the previous query and scroll position.
- Passed the fictional browser rehearsal at 320, 360, and 390 px, including sign-in and signed-out checks, independent rates, backdates, stale writes, retained inputs, and archive. Captured six fictional screenshots outside the repository. The existing SQL suites, formatted source, lint, type-check, and isolated production build passed.
- The online notebook preview only accepts an explicitly configured loopback fixture. No hosted data or settings were accessed. The Home redesign, installed PWA and administrative Settings work remain in Phase 05.4, which requires separate approval. [Preview and test instructions](TESTING.md#mydiary-phase-053-browser-rehearsal)

## myDiary Task 07 | Phase 05.2 isolated rehearsal complete 2026-12-05

- Added the independent entry model, permanent categories and folders, placement rules, dated purchase history, and administrative archive and restore. V2 writes default closed. The separate legacy backfill keeps original rows intact and flags uncertain bases and placements.
- On disposable PGlite PostgreSQL 17.5, passed all five existing SQL suites and the database portions of F01–F12. Verified deterministic IDs, rollback after failed schema and backfill operations, original data fingerprints, unchanged v1 reads, and a data-directory restore. No hosted data was queried and no UI changes were made. Phase 05.3 needs separate owner approval.

## myDiary Task 06 | Phase 05.1 preparation complete 2026-12-04

- Checkpointed the approved requirements, plan and environment progress on `codex/mydiary-simplification`, based on stable `main` at `1fa4f3d`.
- Completed the [migration mapping](MYDIARY_MIGRATION_MAPPING.md) and [verification matrix](MYDIARY_VERIFICATION_MATRIX.md), including the requirements comparison and twelve fictional cases. No application implementation, migration or production data work was performed. Phase 05.2 requires separate approval.

## Local development environment | 2026-12-04

- Installed Node.js 24.23.0 and its bundled npm 11.21.3 in the owner’s user directory after verifying the official Apple Silicon archive checksum. User-level zsh hooks select this runtime in the Rajan Kirana checkout and its subdirectories. Fresh Codex shells and terminal login shells picked up Node 24 in the checkout, and Homebrew Node 25 remained active outside it.
- Verified all 17 direct dependencies against the lockfile and loaded the installed Next.js and Tailwind native packages. All five backup CSV and offline diary tests passed. Both npm versions reported the same two existing optional-package notices. The installed project dependencies were preserved.

## myDiary Task 05 | Requirements and planning complete 2026-12-04

- Recorded the [myDiary requirements](MYDIARY_SPEC.md) as the specification for the next development stage and documented the [incremental implementation plan](MYDIARY_IMPLEMENTATION_PLAN.md), including migration mapping, pricing history, offline and CSV compatibility, backup, and rollback.
- The next development task requires approval of Phase 05.1 to review mapping rules, isolated fixtures, and unresolved legacy data decisions. The release checkpoint at the end of this file describes the existing release.

## Phase 10 | Production sign-in restored, owner acceptance pending 2026-12-03

- Verified the linked production project and captured read-only fingerprints for products, variants, verified MRPs, purchase rates, history and memberships. The dry run identified only the expected Phase 09 CSV migration.
- Verified release ancestry, formatting, ESLint, TypeScript, both Node test suites and the local production build. The tracked metadata-clean branding is ready for release.
- Prepared the Mac’s encrypted-backup command and verified native AES-256 creation and read-only reopening on an isolated fixture. The production pooler passed verified TLS with the Git-ignored Supabase CA.
- Verified the linked session pooler and added a read-only login check. The owner completed the live encrypted backup and archive verification. Independently matched the encrypted image to its SHA-256 receipt and checked its encryption and private file permissions on the Mac.
- The owner verified the rotated database login. The downloaded copy from the owner’s private backup storage matched the original SHA-256 receipt and macOS confirmed its encryption.
- Applied only `20261202090100_admin_csv_backup.sql`. Reconciled all core fingerprints and verified the migration ledger, nine active categories, RLS and CSV grants. The migration dry run is current.
- Verified the Netlify Free team, release ancestry and GitHub `main`. Built `e13ac3d` with the Netlify Next.js adapter. The combined build/deploy was canceled, and a first prebuilt upload timed out. Uploading the adapter’s public assets and bundled functions published deploy `6b1126cfcdcee53f074ccaf3` at the intended HTTPS address.
- The owner enabled production visibility. The first build had no saved Netlify production environment values, so Next.js could not configure Supabase. Verified all three settings after saving them with Free-plan default scopes, rebuilt and published deploy `6b112fd54ab0680e9c45af67`.
- Live HTTPS and sign-in fields passed. A synthetic invalid login was rejected, and anonymous search, snapshot and CSV requests returned HTTP 401 with private cache settings. The recovery handler used the production origin without sending email. The default provider still rejects the custom template, so the [assisted recovery procedure](DEPLOYMENT.md#assisted-password-recovery-on-free) remains available.
- At 320 px, the deployed PWA passed service worker registration, bilingual search, unit costs, failed-sync retention, offline reopen, reconnect, 72-hour expiry and public-only Cache Storage with isolated fictional snapshots. Real-account sign-in, Android installation and legitimate production edits across devices are owner acceptance checks before `v1.0.0`.

## Phase 09 | Complete 2026-12-02

- Added private owner/admin CSV export and validated append-only import. Preview, conflict protection and confirmation run under RLS. Existing records and purchase history stay intact.
- Added self-service password recovery for approved accounts. Prepared the encrypted full-backup workflow, a Hindi/Hinglish owner guide, and the Netlify Free release and rollback checklist.
- On native PostgreSQL 17, checked a full dump and restored it into a new isolated database. Thirteen dataset comparisons matched, including historical prices, archived records, memberships, Auth and migration history. Restored grants and diary RPCs passed.
- Formatting, lint, type checks, Node tests, production build and production-mode Chrome checks passed. Browser tests covered offline reopen, 72-hour access, sync, cache isolation, CSV and recovery with fictional accounts. The registry audit reported zero advisories.
- Hosted read-only checks matched Phase 08. The dry run found one additive CSV migration pending. Take the first private hosted backup and get release approval before applying it. Real SMTP delivery, managed recovery if needed, Netlify runtime, and installation on the intended phones remain launch verification steps.

## Phase 08 | Complete 2026-12-02

- Added an installable diary with instant IndexedDB-backed search, category browsing and product details. Automatic sync verifies active membership and commits a single complete snapshot. The service worker caches public assets only. Offline access lasts up to 72 hours after an authorized sync, and edits require a connection.
- Applied the additive offline snapshot migration, renamed the existing Rakesh category in place, and added Oil & Refine. Original source evidence supported moving eight cooking oils. Hair oils and unconfirmed discount classifications kept their assignments. Hosted reconciliation matched existing catalogue, rate, MRP, history and account data.
- Passed formatting, lint, TypeScript, production build, Node and PostgreSQL tests. Secure Chrome checks at 320, 360 and 390 px verified offline browser restart, slow and failed sync, two-session updates, stale and incomplete responses, expired and revoked access, logout and account switching, and saved product form behaviour. Hosted owner snapshot and anonymous denial checks passed.
- The 1,504-product browser fixture measured 2.8 ms at the 95th percentile for local search with zero search requests. The previous network search request took 164 ms with 150 ms emulated latency.
- The next checkpoint is the owner's real-phone review using [trusted HTTPS](OFFLINE_DIARY.md#real-phone-testing-without-public-hosting). Phase 09 and public deployment await instruction.

## Phase 07 | Complete 2026-12-02

- The owner's Phase 06 phone testing clarified the purpose. The mobile catalogue now works as a private purchase-rate diary with search summaries, direct and discount entry, unit and litre costs, previous rate and latest Mahajan.
- Applied the additive purchase migration to the linked project. The catalogue, categories, membership records, verified MRPs and legacy price history kept their values and identities. Purchase rates and brand defaults started empty.
- Active staff can add and edit products and rates. Owner and admin retain archive, restore and administrative settings. Persistent authentication and Hinglish/Hindi selection remain available.
- Passed formatting, lint, type checks, the production build, the isolated PostgreSQL test suites and Chrome tests at 320, 360 and 390 px. Verified owner read access and anonymous denial on the hosted project.
- The next checkpoint is a real-phone owner and staff walkthrough of the purchase diary. Phase 08 offline work and Phase 09 CSV and deployment await the owner’s direction.

## Phase 06 | Complete 2026-12-01

- Finished the phone-first register with colourful categories, Hinglish and Hindi lookup, one compact product editor, quick price edit and category-wise price entry.
- Applied the Phase 06 migration to the linked hosted database after its dry run. The eight categories stayed in order. Before-and-after snapshots confirmed that existing products, variants, selling options, prices and history kept their values and identities.
- Passed formatting, lint, TypeScript, production build, rollback-only PostgreSQL checks, and isolated Chrome workflows at 320, 360 and 390 px. Covered persistent language and sign-in, grouped pricing, saves after refresh, archiving and role restrictions. Hosted read-only checks confirmed owner access and row-level security. The hosted public API denied anonymous catalogue, search and price access.
- The feature build is ready for the owner's real-phone check. Use the [local phone walkthrough](CATALOGUE_UI.md#try-it-locally). Hosted authentication is unchanged. Experimental writes used fictional data. Recent products are deferred, and name suggestions use a small local vocabulary.

## Phase 05 | Complete 2026-12-01

- Imported the approved original-source subset after an isolated, idempotent import test. The hosted receipt, record IDs and category totals match the private plan. The original files, receipts and exclusion decisions remain Git-ignored.
- Connected the authenticated catalogue to Supabase and added product, pack, selling-unit and price forms, archive and restore, recent price history, and bilingual search. Kept unknown sizes, conversions and selling prices empty.
- Passed formatting, lint, TypeScript and production build checks, PostgreSQL permission and repeat-import checks, and a 320 px Chrome workflow against an isolated API fixture. Hosted read-only checks confirmed catalogue totals, owner permissions and search. Anonymous product, price and search API calls were denied.
- Owner browser verification of the new screens uses the existing session. Follow the [catalogue walkthrough](CATALOGUE_UI.md) and use a disposable database for write tests.

## Product review checkpoint | 2026-12-01

- Prepared a private category summary, bulk confirmation groups for clear identities, and individual review rows for ambiguous products. Kept source-listed entries and additional candidates in separate groups.
- Flagged unmapped base selling units, uncertain or blank sizes, untyped prices, and possible conflicts in the private variant review. The report preserves unknown prices and does not approve records for import.

## Pre-import product data validation | 2026-12-01

- Validated the cleaned private catalogue for category, name, identifier, pack, size, unit, price and source consistency. No duplicate cleaned identifiers or pack keys were found.
- Saved record-level decisions in the ignored private validation directory. Production eligibility is pending owner confirmation and known base selling units for variants. Unknown figures remain blank.
- The original data and the working application were preserved. No records were imported.

## Phase 04.2 | Complete 2026-12-01

- Added Supabase clients, bilingual staff sign-in, cookie refresh and an active-membership check. The catalogue continues using fictional data.
- Hosted Auth returned 200 for settings and 401 for an identity request without a session. Email sign-in is enabled. Public signup and anonymous sign-ins are disabled. Anonymous requests for the initial catalogue endpoints returned 404.
- Verified Supabase CLI 3.4.0 authentication and linked the workspace to the hosted Rajan Kirana project in Mumbai. The remote migration history was empty before application.
- On 2026-12-01, reconfirmed the production target and the dry run, then applied the two approved migrations. Hosted migration history matches both local versions.
- Read-only hosted checks confirmed all ten tables, RLS on each table, 27 authenticated policies, the expected grants, and the eight categories in order. Products, Auth accounts and shop memberships were empty immediately after migration.
- Verified the manually created Auth user and granted active owner membership. A read-only hosted check under the authenticated role confirmed access to all eight categories and permission to manage the catalogue, prices and staff and view price history. The project has one Auth account and zero products.
- Formatting, lint, type checks and production build passed. Chrome passed catalogue checks in both languages and sign-in, sign-out, membership and cookie renewal checks using an isolated Auth fixture.
- The Phase 04.1 SQL suite and the new hosted grant audit passed locally on PGlite PostgreSQL 17.5 and 19.0.
- The [owner checkpoint](SUPABASE_SETUP.md#owner-checkpoint) records how to disable public signup, dry-run and verify migrations, and create the initial owner. Hosted database verification and owner provisioning passed. The owner confirmed live login, persistent browser sessions and signed-out redirection.

## Phase 04.1 | 2026-11-29

- Updated the business scope around owner and staff price lookup, editable selling units and verified imports.
- Added the local database migrations, the eight category seeds and a rollback-only fictional SQL test.
- Passed the SQL tests on PGlite PostgreSQL 17.5 and 19.0 with simulated Supabase Auth roles and claims. Full Auth and Data API integration are pending.
- The existing mock catalogue passed formatting, lint, type checks, the production build and Chrome checks in both languages from 320 to 1440 pixels.

## Phase 03.1 | 2026-11-29

- Simplified the homepage, category views, product lists and pack details for phone use.
- Added translated interface text and a remembered English or Hindi preference. Both languages and aliases remain searchable.
- Kept the mock provider and documented where future owner actions can fit.
- Passed formatting, lint, type checking, production build and Chrome checks in both languages at 320, 390, 768 and 1440 pixels. Verified preference persistence, search scope and private CSV exclusion.

## Phase 03 | 2026-11-29

- Added the supplied logo, a mobile-first homepage, category navigation and product details with pack variants.
- Added URL-based search over English, Hindi, brand and aliases using a replaceable mock provider.
- Documented local walkthroughs and the difference between missing details and unverified records.
- Passed lint, type checking, a production build and Chrome checks at 320, 390, 768 and 1440 pixels. Verified that the private CSV URL returns 404.

## Phase 02 | 2026-11-29

- Consolidated the two supplied lists in the ignored private data directory and checked both original checksums.
- Separated products, variants and aliases. Kept pack denominations, explicit MRPs and unclassified amounts in separate fields. Additional-only records await owner review.
- Validated the private CSVs, source references and category totals. The reusable format, validator and fictional examples are versioned.

## Phase 01 | 2026-11-29

- Added the App Router foundation and the mobile-first shop homepage with basic metadata and global styles.
- Configured TypeScript, Tailwind CSS, ESLint, Prettier, Node.js 24 and npm. The environment template is ready for future settings.
- Verified a clean lockfile install, formatting, lint, type checking and a production build. Checked `/` in Chrome at 320, 390 and 1440 pixels wide with the expected content and no horizontal overflow.
- Product management, categories, authentication, the database and deployment are deferred.

## Phase 00 | 2026-11-29

- The supplied `shop28nov` workspace started empty. Git was initialized on `main`.
- Git, GitHub CLI and the requested GitHub account were verified. The repository uses a GitHub noreply commit email.
- The documentation baseline records the Version 1 scope, categories, data handling rules and future implementation plan.
- Application code, application dependencies, database provisioning, licensing and deployment are deferred beyond Phase 00.

Use the repository's `main` branch and commit history to verify publication of this baseline.

## Next task

Wait for owner approval. Follow the [deployment checklist](DEPLOYMENT.md#first-production-release-after-approval) and install on the first trusted phone after the hosted checks.
