# Architecture

## Proposed stack

| Layer | Choice |
| --- | --- |
| Website and owner interface | Next.js, TypeScript and Tailwind CSS |
| Data and authentication | Supabase PostgreSQL and Supabase Auth |
| Installable experience | PWA manifest and a small service worker if needed |
| Hosting | Netlify Free recommended for commercial use |

Use one Next.js app and one PostgreSQL data model. Keep browse, search and owner workflows in the same app. Keep privileged credentials on the server and enforce authorization through Supabase row-level security and server-side checks. Keep catalogue and current price access limited to active shop members. Active members share catalogue and purchase editing. Owner and admin manage settings and archiving.

## Phase 01 foundation

The App Router lives in `app/`. The root layout provides document metadata and global styles, and the `/` route renders the static shop homepage as a Server Component. Tailwind CSS is built through PostCSS. The homepage can render without runtime configuration or external services.

## Phase 03 catalogue

The home page, category and product routes use Server Components and the replaceable `CatalogueSource` interface. The demo provider is an in-memory collection of fictional products. Pages render per request so the server can read the saved language cookie. Search reads the query and category from the URL. The provider indexes both languages regardless of the selected language. See the [catalogue UI guide](CATALOGUE_UI.md) for the route and data flow.

## Phase 04.1 database foundation

The versioned migrations define catalogue tables, selling-unit prices, access policies and price history. The catalogue continues using its mock provider. Phase 04.2 adds a separate staff sign-in route, read-only membership check and session-refresh proxy. Hosted activation follows the [owner checkpoint](SUPABASE_SETUP.md#owner-checkpoint). See [Database](DATABASE.md) for relationships and tests.

## Phase 05 authenticated catalogue

Phase 05 replaces the demo provider with per-request Supabase reads. A verified session and active shop membership are required on catalogue routes. RLS still determines what each user can read or change. Two read-only SQL functions provide paged bilingual search and separate active product and pack counts.

Product management uses one server action per form and keeps archive and restore separate from price edits. Each price save changes only the fields edited in that form. PostgreSQL records price history through the existing trigger.

## Phase 07 purchase-rate diary

Search uses the existing ranked catalogue query and attaches purchase summaries in one bounded database read. The purchase view exposes current and previous rates to active members. Forms send changes through one transaction. PostgreSQL calculates the discount amount and unit costs and records genuine changes in the existing history table. Brand defaults are used at entry time.

## Phase 08 local-first catalogue

The public diary shell owns browse, search and details. It downloads one authenticated PostgreSQL snapshot and uses IndexedDB for the authorized catalogue. Online Next.js editors and Supabase remain authoritative for writes. A service worker provides cached public app assets for offline launches. See [offline access and sync](OFFLINE_DIARY.md).

## Production request and data flow

1. Browse and search use the saved snapshot, with the existing protected online routes available as a fallback.
2. Authorised owner, admin and staff writes validate the session, permissions and fields before updating the catalogue. The database enforces relationships and constraints.
3. Imports parse and validate the file, preview changes and report row errors before applying confirmed updates. Exports read only records and columns authorized for the owner.
4. PWA installation uses the website as its entry point. Avoid caching signed-in pages, price responses and exports in the service worker. Edits always require the server.

## Search and scale

Start with PostgreSQL search over names, brand and local aliases. Define Unicode normalization and case handling where applicable, then test partial matches and Hindi examples supplied by the owner. Add indexes for the queries observed during testing. Paginate results and compute counts in the database. Use the simplest approach that meets the catalogue workload before adding services or caches.
