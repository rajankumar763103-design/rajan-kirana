# Decisions

| Decision | Reason |
| --- | --- |
| Keep Phase 00 to documentation and Git setup. | Establish the scope and development rules before starting implementation. |
| Use the proposed Next.js, TypeScript, Tailwind CSS, Supabase and Vercel stack for one mobile-first PWA. | Keep the catalogue and owner workflows in one codebase. |
| Store categories and optional subcategories as editable data. | The owner can organise the catalogue without changing source code. |
| Separate products from variants and store prices per variant. | A product can have multiple packs and each pack can have different prices. |
| Keep unknown sizes and prices empty. | A blank represents missing information and must survive file exchange. |
| Publish source and project documentation on `main`. | Keep the history readable while protecting shop records, personal information and credentials. |

## Open decisions

- Confirm the browsing audience and who can see each price tier.
- Confirm category archive behaviour for assigned products and the identifiers and blank-cell update rules for import.
- Select runtime and dependency versions when the application is scaffolded.
