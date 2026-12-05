# myDiary production release checklist

This checklist is for a separately approved production change. The Phase 05.5 implementation checkpoint is `26b2e69`. Local native rehearsal results belong in [Testing](TESTING.md) and [Progress](PROGRESS.md). Production target verification, backup, migrations, publishing and enabling writes each need the applicable owner authorization.

## Release blockers and entry criteria

- [x] Verified PostgreSQL 17.12 concurrency, expanded-schema custom-format restore, AES-256 incident recovery and read-only projections after fictional writes. [Native rehearsal evidence](TESTING.md#mydiary-native-postgresql-17-safety-rehearsal)
- [ ] Prepare a release candidate with an explicit, fail-closed hosted configuration for the one approved Supabase project and existing HTTPS deployment. The current `notebookPreviewEnabled()` requires `MYDIARY_PREVIEW=1` and an HTTP loopback endpoint. On this branch the root launches the legacy shell, and the hosted proxy rejects myDiary routes. **A schema push alone cannot release myDiary.** Validate any change to these guards, Auth landing routes and PWA startup first on isolated or separately approved non-production infrastructure. Bind the production gate to the approved host and project, preserve legacy compatibility, and exercise its disabled state.
- [ ] Exercise real Supabase Auth and PostgREST on an approved non-production project. Verify token renewal and sign-out, role and RLS behavior for owner/admin/staff/disabled/nonmember/anonymous, public-schema RPC discovery and overload resolution, error codes, large CSV payload and snapshot size, private/no-store headers, and migration/catalogue authority. Keep `private` outside exposed schemas and automatic grants disabled. Confirm the managed target's major version, roles, extensions and allowed Auth restore procedure. Exercise email recovery or obtain approval for the supported assisted recovery workflow.
- [ ] Agree the mapping exceptions and current-rate policy with the owner. Review ambiguous purchase bases, confirmed pack and Rakesh placements, and any legacy names without an approved Roman display name. Agree the maintenance window, fallback policy and physical-phone acceptance, including installed PWA upgrade, offline expiry and old-device behavior.

## Target and backup

- [ ] Record the exact release commit, existing GitHub `main` tip and Netlify deployment ID. Verify the intended Supabase project by name and reference independently of the local link. Confirm TLS verification on the session pooler and the administrator connection's archive coverage. Keep connection details, backup receipts and reconciliation fingerprints private.
- [ ] Compare the remote migration ledger with the expected legacy baseline through `20261202090100`. Run the approved read-only migration dry run with the existing CLI. The expected add-only sequence is below if that baseline matches. Any discrepancy in the ledger, object names, grants or expected seed categories stops the run.
- [ ] Pause edits for the backup and final reconciliation window. Take a fresh encrypted custom-format backup. Verify full archive readability, inventory and both SHA-256 receipts, and verify a second private copy. Retain provider configuration recovery details, migration ledger, and approved mapping evidence separately. The first backup should include all legacy schemas and database Auth records. After expansion, use `--require-mydiary` for the pre-activation checkpoint and any incident backup. Record which restore rehearsal matches each checkpoint. [Backup procedure](BACKUP.md)

## Migration and reconciliation

| Order | Migration | Expected addition |
| --- | --- | --- |
| 1 | `20261204050200_mydiary_model.sql` | Independent entries, locations, purchases, root and folder identities, RLS and the closed v2 write control |
| 2 | `20261204050201_mydiary_legacy_mapping.sql` | Mapping, evidence and explicit maintainer-only backfill function |
| 3 | `20261205050300_mydiary_daily_workflow.sql` | Scoped browse and atomic product creation |
| 4 | `20261205050400_mydiary_inline_rates.sql` | Atomic rate batches and consistent current-rate ordering |
| 5 | `20261205050500_mydiary_csv_recovery.sql` | Atomic CSV, import keys and the initially open legacy writer fence |

- [ ] Apply the reviewed sequence only after authorization. Confirm both the migration ledger and expected RLS, views, functions, credentials-free role grants and guards. Verify legacy reads still match the baseline and v2 writes are blocked. The schema changes do not run the backfill.
- [ ] At the approved final write pause, close the legacy writer fence and verify both writer paths reject changes. Run the separately approved mapping and maintainer backfill while v2 writes are closed. Record the source and destination visibly as separate sets in the private reconciliation log.
- [ ] Capture a consistent read. Compare legacy product, variant, alias, unit, MRP, rate, archive, history and membership fingerprints. Reconcile each source-to-entry mapping and active/archived count, independent duplicate entries, location edges, unknown versus explicit zero amounts, exact MRP and discount inputs, date provenance, and flagged records. Confirm no unexplained duplicate identifiers, orphans, missing events or fabricated dates. Record expected parent placements and exceptions approved by the owner. Halt on conflicting evidence. [Mapping and verification](MYDIARY_MIGRATION_MAPPING.md)
- [ ] Verify the post-expansion encrypted checkpoint and private second copy before publishing or accepting writes.

## Release and acceptance

- [ ] Build and test the approved clean revision with Node.js 24 and the existing Netlify project settings. Verify environment availability without printing values; configure the publishable Supabase connection and final Auth recovery origin as documented. Keep the production database login and elevated Supabase keys outside the application.
- [ ] Publish the approved read-only candidate to the existing site after authorization. Record commit/deployment IDs, migration versions and PWA worker/manifest identity. Check signed-out pages, account and staff role boundaries, private cache protections, exact duplicate/name/unit behavior, v2 CSV access, sign-in recovery and offline catalogue status on the owner's phone. A stale legacy worker may reopen a previously valid snapshot until reconnect or expiry. Verify its upgrade and keep its write path fenced.
- [ ] Open v2 writes only after owner approval with the legacy writer fenced. Verify one owner-approved ordinary purchase, revision behavior, retained history, and a second authorized device's sync. Confirm the old writer still rejects stale clients. Reconcile again and retain receipts. [Hosting and rollback procedures](DEPLOYMENT.md)

## Rollback decision

- **Before any v2 write** close v2 writes, verify the private reconciliation shows no v2-only changes, and use the recorded legacy deployment if approved. Reopen legacy writes only once that verification and the owner approval are recorded. Retain the additive schema and mapping evidence.
- **After any v2 write** close v2 writes and keep the legacy writer fenced. Take a verified encrypted **incident** archive, use the compatibility-tested read-only v2 build or a forward fix, and restore only into an isolated replacement for reconciliation. Prove that new entries, exact rates, corrections, archive state, stable keys, memberships and grants match the incident checkpoint. The legacy-only app and pre-cutover backup omit later writes. Preserve the authoritative database until an independently approved recovery passes.
