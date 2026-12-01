# Project specification

## Purpose

Help the owner and staff independently look up accurate selling prices and operate the shop through a private, mobile-first English or Hindi catalogue. The primary devices are the owner’s phone, one dedicated shared shop phone and the maintainer’s phone. Replace paper-based lookup and price maintenance gradually using owner-confirmed records.

## Version 1 workflows

| Workflow | Expected behaviour |
| --- | --- |
| Browse | Open a main category and optionally filter by subcategory. Show active catalogue records and prices to authorised shop members. |
| Search | Find products by English name, Hindi name, brand and owner-supplied local names. Preserve Devanagari text. |
| Manage products | Add, edit and archive products. Manage sizes and pack variants under each product. For every selling unit of a variant, display three independently editable fields for MRP, Retail Price and Wholesale Price. |
| Selling units | Configure units such as packet/carton, kg/bori and piece/box. Each unit has its own prices and may have a verified conversion to the variant’s base unit. |
| Manage categories | Owner and admin can add, rename, reorder and archive main categories and optional subcategories manually in the app. |
| Access and history | Owner and admin manage catalogue data. The owner configures staff access. Keep a record of each change to a selling unit’s prices. |
| Count records | Show separate counts for unique active products and their active variants within the active catalogue. Multiple packs of one product increase the variant count only. |
| Import and export | Future protected import and export supports Excel and CSV, reviewed records, blank values and backups. |
| Mobile and scale | Support phone-sized screens, PWA installation and a catalogue with thousands of products. |

## Initial categories

Create exactly these eight main categories in the listed order when category setup is implemented. Keep optional subcategories empty until the owner defines them.

1. Rasan
2. Daily Use
3. Tobacco
4. Snacks & Toffee
5. Cosmetics
6. Pooja Samagri
7. General Items
8. Rakesh Masala

## Data and access

- Never invent prices, sizes or packaging quantities. Keep missing and conflicting prices blank across forms, storage, display and file exchange. A recorded zero and an empty price have distinct meanings.
- Exclude ambiguous products, uncertain variants and unconfirmed records from production imports. Preserve the original source files privately, with shop records, reconciliation files and exports outside the public repository.
- Keep sign-in and database permissions behind the shop catalogue. Active staff can read current prices. The owner can grant catalogue editing, price editing and price history access independently. Keep sessions signed in on the designated devices when possible. An active session and the required permissions are sufficient for routine product, price and category changes.
- Prioritise simplicity, phone usability and zero-cost hosting where possible. Paid services require owner approval.
- Version 1 excludes product photos, image uploads and storage, billing, inventory tracking, GST, khata and e-commerce.
