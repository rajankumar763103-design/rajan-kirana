# Progress

## Phase 04.2 | 2026-11-30

- Added Supabase clients, bilingual staff sign-in, cookie refresh and an active-membership check. The catalogue continues using fictional data.
- Hosted Auth responded to a read-only check. Without a session, the identity endpoint returned 401 and the initial catalogue endpoints were unavailable (404). Public signup is still enabled.
- Formatting, lint, type checks and production build passed. Chrome passed catalogue checks in both languages and sign-in, sign-out, membership and cookie renewal checks using an isolated Auth fixture.
- The Phase 04.1 SQL suite and the new hosted grant audit passed locally on PGlite PostgreSQL 17.5 and 19.0.
- The [owner checkpoint](SUPABASE_SETUP.md#owner-checkpoint) records how to disable public signup, dry-run and verify migrations, and create the initial owner. Hosted database and authenticated flow verification are pending.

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

Complete the Phase 04.2 [owner checkpoint](SUPABASE_SETUP.md#owner-checkpoint) and verify hosted staff access. Review the private verification list before any future production import.
