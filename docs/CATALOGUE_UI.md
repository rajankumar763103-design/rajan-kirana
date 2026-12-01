# Catalogue UI

Sign in and open the catalogue. Search by English or Hindi name, brand, or alias. Open a category or product to see its packs and each selling unit’s MRP, retail and wholesale prices. Names fall back to the supplied spelling when the other language is unavailable.

The home page shows separate counts for active products and packs. A product can be listed before its size or prices are known. A blank price displays as unavailable, while a recorded zero displays as ₹0.

## Manage shop data

- **Add product** opens a form for names, brand and category. Save it first, then add packs or aliases.
- On a product page, **Edit product** opens pack and pricing controls. Staff see the controls they have permission to use.
- Enter size and size unit together or leave both empty. Pick a base selling unit for a new pack. Add an alternate unit and enter its conversion only when known.
- Existing base unit identity stays fixed to preserve its price history. To replace it, add a new pack and archive the old one.
- **Archive product** hides the product in the live catalogue and retains its records. Open **Archived products** from the management page to restore it.
- A price change is recorded with its previous and new amount. The product page shows recent changes to authorised staff.

Start with `npm run dev` and [the local sign-in page](http://localhost:3000/sign-in). Purchase, sale, and inventory workflows are outside this phase. Use a disposable database to exercise creating and archiving test records.

## Code map

- `app/_catalogue/access.ts` checks the signed-in user, membership and permissions.
- `app/_catalogue/data.ts` reads data from Supabase. The search migration adds paged search and active counts.
- `app/_catalogue/actions.ts` saves one kind of change per form. RLS also protects the database if a caller bypasses a form.
- `app/manage/` contains the product, pack, pricing, category and unit forms.
- The English and Hindi messages remain in `app/_catalogue/translations/`.
