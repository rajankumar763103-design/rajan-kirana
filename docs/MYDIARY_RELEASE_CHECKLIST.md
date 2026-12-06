# myDiary production release checklist

This checklist is for a separately approved production change. The Phase 05.5 implementation checkpoint is `26b2e69`. Local native rehearsal results belong in [Testing](TESTING.md) and [Progress](PROGRESS.md). Production target verification, backup, migrations, publishing and enabling writes each need the applicable owner authorization.

## Release blockers and entry criteria

- [x] Verified PostgreSQL 17.12 concurrency, expanded-schema custom-format restore, AES-256 incident recovery and read-only projections after fictional writes. [Native rehearsal evidence](TESTING.md#mydiary-native-postgresql-17-safety-rehearsal)
- [x] Implemented the fail-closed hosted route mode and exercised it in the fictional route harness. A schema push alone cannot release myDiary. [Hosted route release mode](#hosted-route-release-mode)
- [x] Built the actual Netlify Next.js adapter locally and exercised the generated Edge handler and packaged server handler with fictional configuration. [Adapter verification](PROGRESS.md#mydiary-netlify-adapter-verification-2026-12-05)
- [x] Verified hosted routes, Auth roles, snapshot, CSV download and read-only save rejection on the private Netlify staging deployment. The owner confirmed Android installation, offline reopening, search and navigation. Physical 72-hour expiry and legacy installation upgrade remain unverified. [Staging results](PROGRESS.md#mydiary-online-local-catalogue-and-cutover-preflight-2026-12-06)
- [x] Verified managed Supabase Auth, PostgREST, role and RLS boundaries, large CSV and snapshot, assisted recovery and isolated archive restore on the approved Free staging project. [Managed staging results](PROGRESS.md#mydiary-managed-staging-verification-2026-12-06)
- [x] Record owner policy for uncertain rates, packs, unconfirmed Rakesh placements, duplicate entries, source preservation and unknown dates. [Approved mapping policies](MYDIARY_MIGRATION_MAPPING.md#5-owner-approved-cutover-policies)
- [x] Owner approved **Name needs review** for the three legacy entries without a verified Roman display name.
- [x] Owner paused edits and approved the read-only cutover under the recorded rollback procedure. Physical legacy PWA upgrade and 72-hour offline expiry remain unverified.

## Hosted route release mode

Loopback preview still requires `MYDIARY_PREVIEW=1` and an HTTP connection to `127.0.0.1` with an explicit port. Hosted mode defaults off. Use a separate approved Netlify Production artifact and its exact HTTPS site and Supabase project origin.

1. Keep the loopback preview guard in place. Add a distinct, server-only opt-in for hosted use. Validate the exact HTTPS Supabase project origin and the exact approved site origin against trusted deployment configuration. Leave hosted mode off for missing, malformed or mismatched configuration, branch previews, and unapproved sites. Query parameters, forwarded headers and browser flags cannot enable it. Use only the project publishable key and the signed-in user's session at runtime.
2. Use one server-side access decision across proxy, layout, post-sign-in landing, `/`, PWA start routing and the CSV and snapshot endpoints. Keep the existing active-membership check, owner/admin authorization for management and CSV, database RLS, RPC grants and private/no-store responses. Preserve authoritative access denials across service-worker fallback. Keep the database's v2 write gate closed for the first hosted acceptance pass. A route flag never grants writes or changes either database fence.
3. On separately approved non-production infrastructure, verify the flag-off case, wrong origin or project, signed-out and disabled users, member roles, read-only mutation denial, private response caching and installed legacy-to-v2 startup. Verify that an old cached client cannot write after the legacy writer is fenced. Publish a read-only candidate only after those tests pass. Once v2 has accepted writes, use the compatible read-only v2 release for rollback so post-cutover records remain visible.

For an approved hosted artifact, build with Netlify's `NETLIFY=true`, `CONTEXT=production`, `URL` and `SITE_ID` metadata present. The build embeds the production context decision and site identity for Proxy at the edge. In the site's **Production** scope, set `MYDIARY_HOSTED=1`, `MYDIARY_HOSTED_SITE_URL` to the approved HTTPS origin, `MYDIARY_HOSTED_SUPABASE_URL` to the approved HTTPS project origin, and `MYDIARY_HOSTED_NETLIFY_SITE_ID` to the approved site's ID. Keep `MYDIARY_PREVIEW` unset. The configured site and ID must match the embedded site identity. Server routes also require Netlify's runtime `URL` and `SITE_ID` to match. `SHOP_APP_URL` must match the approved site, the configured Supabase URL must match the approved project, and the request `Host` must be canonical. Confirm these checks in the hosted rehearsal. [Netlify build metadata](https://docs.netlify.com/build/configure-builds/environment-variables/) · [Netlify Edge Functions environment](https://docs.netlify.com/build/edge-functions/environment-variables/) · [Netlify Functions environment](https://docs.netlify.com/build/functions/environment-variables/)

Keep hosted mode enabled on a post-write read-only rollback candidate. Close writes with the database gate and keep the legacy writer fenced. Preserve the original manifest identity and scope. The public `/diary.html` asset remains available for anonymous precaching without redirects. Online installed navigation to the old start URL can promote to myDiary on the canonical host once its worker has updated.

## Managed acceptance infrastructure

The disposable Free Supabase project and separate private Free Netlify deployment are provisioned. Managed Auth, PostgREST, logical restore, packaged handler and hosted browser checks passed. The owner approved assisted recovery on Free. [Staging results](PROGRESS.md#mydiary-managed-staging-verification-2026-12-06)

## Target and backup

- [x] Recorded the release commit, previous GitHub `main` tip and both Netlify deployment IDs. Independently verified the production Supabase project and confirmed pooler TLS and archive coverage. Connection details, backup receipts and reconciliation fingerprints are stored privately.
- [x] Preflight matched the production ledger through `20261202090100`, all expected active seed categories and the six pending files in the read-only dry run. Recheck the target and ledger at cutover. Any discrepancy in the ledger, object names, grants or expected seed categories stops the run.
- [x] Verified the fresh pre-expansion encrypted custom-format backup and its owner-only second copy. The backup helper read the full archive and checked legacy and Auth inventory. The two encrypted copies and their receipts match by SHA-256. [Backup procedure](BACKUP.md)
- [x] Owner paused edits. Frozen source and permissions matched the verified pre-expansion baseline before migration. The isolated legacy and expanded-schema restore rehearsals cover the respective checkpoints. Keep using `--require-mydiary` for subsequent full production backups.

## Migration and reconciliation

| Order | Migration | Expected addition |
| --- | --- | --- |
| 1 | `20261204050200_mydiary_model.sql` | Independent entries, locations, purchases, root and folder identities, RLS and the closed v2 write control |
| 2 | `20261204050201_mydiary_legacy_mapping.sql` | Mapping, evidence and explicit maintainer-only backfill function |
| 3 | `20261205050300_mydiary_daily_workflow.sql` | Scoped browse and atomic product creation |
| 4 | `20261205050400_mydiary_inline_rates.sql` | Atomic rate batches and consistent current-rate ordering |
| 5 | `20261205050500_mydiary_csv_recovery.sql` | Atomic CSV, import keys and the initially open legacy writer fence |
| 6 | `20261206050600_mydiary_read_performance.sql` | Set-based entry visibility for catalogue reads with the existing role and archive rules |

- [x] Applied the six authorized migrations and verified the ledger, RLS, role grants and writer guards. Legacy reads matched the frozen baseline.
- [x] Closed the legacy writer fence and verified both write paths reject changes. Ran the approved backfill with v2 writes closed and recorded both datasets privately.
- [x] Reconciled all 252 entries and 252 placements row by row to the approved manifest. Legacy data and permissions matched, with no generated purchase events. [Mapping and verification](MYDIARY_MIGRATION_MAPPING.md)
- [x] Verified the post-expansion encrypted checkpoint and owner-only second copies of the image and SHA-256 receipt before publishing.

## Release and acceptance

- [x] Built `f9f2fb5` with Node.js 24 for the original Netlify site. Verified the production environment, publishable Supabase connection and recovery origin.
- [x] Published `f9f2fb5` read-only on the original site. Verified signed-out route and API boundaries, private cache headers, recovery route and PWA identity. The deployment and rollback IDs were recorded privately. Both write fences remain closed. [Cutover results](PROGRESS.md#mydiary-read-only-production-cutover-2026-12-06)
- [x] Owner confirmed production Android sign-in, categories, search and offline reopening.
- [ ] Verify the physical legacy worker upgrade and 72-hour offline expiry. A stale legacy worker can reopen its cached snapshot until reconnect or expiry. Keep the legacy write fence closed.
- [x] Enabled myDiary writes with separate owner approval and verified the legacy writer still rejects changes.
- [x] Verified one owner purchase, its current rate and revision, and unchanged legacy history. Recorded the reconciliation privately.
- [x] Owner confirmed the new purchase rate appeared after syncing on a second authorized device. [Hosting and rollback procedures](DEPLOYMENT.md)

## Rollback decision

- **Before any v2 write** close v2 writes, verify the private reconciliation shows no v2-only changes, and use the recorded legacy deployment if approved. Reopen legacy writes only once that verification and the owner approval are recorded. Retain the additive schema and mapping evidence.
- **After any v2 write** close v2 writes and keep the legacy writer fenced. Take a verified encrypted **incident** archive, use the compatibility-tested read-only v2 build or a forward fix, and restore only into an isolated replacement for reconciliation. Prove that new entries, exact rates, corrections, archive state, stable keys, memberships and grants match the incident checkpoint. The legacy-only app and pre-cutover backup omit later writes. Preserve the authoritative database until an independently approved recovery passes.
