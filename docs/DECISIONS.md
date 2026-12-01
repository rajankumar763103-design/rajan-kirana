# Decisions

| Decision | Reason |
| --- | --- |
| Keep Phase 00 to documentation and Git setup. | Establish the scope and development rules before starting implementation. |
| Use the proposed Next.js, TypeScript, Tailwind CSS, Supabase and Vercel stack for one mobile-first PWA. | Keep the catalogue and owner workflows in one codebase. |
| Store categories and optional subcategories as editable data. | The owner can organise the catalogue without changing source code. |
| Separate products, variants and selling-unit prices. | A variant may be sold by packet and carton with independently entered prices. Store one direct conversion to the base unit when verified. |
| Give the owner, admin and configurable staff roles different access. | Staff can look up current prices and receive catalogue edit, price edit or history access as needed. |
| Keep one primary MRP and retail amount per variant and price each wholesale packing separately. | Staff can read the correct amount without scanning repeated empty fields. Existing selling options and history stay intact. |
| Save quick and category price edits in a transaction with stale-value checks. | Staff can update amounts without changing packaging or overwriting changes from another device. |
| Archive catalogue rows and record price changes in a database trigger. | Keep stable references and a history of price edits. |
| Keep ambiguous records out of production imports and leave conflicting values blank. | Staff need reliable prices and traceable source records. |
| Keep product photography and image uploads outside Version 1. | Focus on fast lookup and maintain less data. |
| Prefer zero-cost hosting and get approval before using a paid service. | Keep operating costs under owner control. |
| Keep unknown sizes and prices empty. | A blank represents missing information and must survive file exchange. |
| Publish source and project documentation on `main`. | Keep the history readable while protecting shop records, personal information and credentials. |
| Use Node.js 24 and an npm lockfile for the foundation. | Keep local setup reproducible on a supported Node.js release line. |
| Use Next.js's built-in webpack mode for development and builds. | The local environment blocks the loopback socket required by Turbopack's CSS worker. Webpack needs no additional direct dependency. |
| Keep the first homepage static and use local system fonts. | The homepage can render without private settings, client-side state or external font requests. |

## Open decisions

- Confirm how the first owner is provisioned in the authorised Auth environment.
- Confirm identifiers and blank-cell update rules before building the production import workflow.
