# Phase 09 release review

## Findings and evidence

| Area | Phase 09 check and outcome |
| --- | --- |
| Authentication and role boundaries | Supabase claims and active shop membership still gate online private pages. Native PostgreSQL tests deny staff and outsider CSV access, exercise owner and admin access, and keep category settings and archive/restore in owner/admin scope. Chrome verified signed-out export denial and fixture password recovery. |
| App recovery | Recovery uses the configured HTTPS origin and a one-time token from the email link fragment. It verifies active membership and attempts global session revocation after password change. A revocation failure is surfaced so the owner can investigate other phones. Real SMTP delivery and hosted session renewal still need a release check. |
| Import and disclosure | Fixed the import boundary with preview, repeat validation, identifier and normalized-name checks, and one append-only transaction. Confirmation serializes with normal product writes. Export is private and no-store. Spreadsheet formula-like text is escaped, and malformed or conflicting rows stop the import. |
| Local data and sync | The production Chrome fixture reopened across a browser restart, checked the 72-hour cutoff, preserved a valid snapshot after failed, empty or stale replies, and verified independent shop sessions, logout and account switching. The worker cached public app assets. Search made zero requests during typing with 1,504 fictional products. Device storage follows the documented offline access policy. |
| Purchase arithmetic and preservation | Historical PostgreSQL benchmarks and Phase 09 tests passed for exact decimal discounts, verified MRP separation, recorded zero, unit calculations, history and category ordering. A native custom-format dump and fresh isolated PostgreSQL 17 restore matched 13 datasets including Auth and migration records. Restored permissions and diary RPC checks passed. |
| Logo and credentials | The original supplied PNG contains provenance metadata. The production PNG preserves its pixel data with metadata removed. The original bytes and untracked file remain in the workspace. Build, CSV and backup changes keep real shop data and credentials outside Git. |
| Dependencies | The configured npm audit registry reported zero advisories for both runtime and all locked dependencies on 2026-12-02. The phase adds no application dependencies. Repeat the audit when dependencies change or before release. |
| Hosted data | The linked project's read-only snapshot matched the expected Phase 08 fingerprints. The dry run listed one additive import/export migration. Apply it after the owner's private live backup during authorized release. |

## Launch gates

- Take and checksum the first real database backup. Keep it encrypted and off the repository. The full recovery drill used fictional data on native PostgreSQL 17, so a provider-managed recovery remains a separate exercise.
- Authorize the production release, validate the next build on Netlify, test live Auth recovery and permissions, and verify installation and offline use on the owner's phone before adding the two other phones.
- Keep [the owner guide](OWNER_GUIDE.md) and [the launch and rollback steps](DEPLOYMENT.md) with the trusted owner account.
