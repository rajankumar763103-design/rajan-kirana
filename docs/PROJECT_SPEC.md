# Project specification

## Purpose

Give Rajan Kirana a mobile-first catalogue for an existing wholesale and retail shop. Replace paper-based product lookup and price edits gradually, using records supplied by the owner.

## Version 1 workflows

| Workflow | Expected behaviour |
| --- | --- |
| Browse | Open a main category and optionally filter by subcategory. Show active catalogue records in the normal browse flow. |
| Search | Find products by English name, Hindi name, brand and owner-supplied local names. Preserve Devanagari text. |
| Manage products | Add, edit and archive products. Manage sizes and pack variants under each product and edit MRP, retail and wholesale prices per variant. |
| Manage categories | The owner can add, rename, reorder and archive main categories and optional subcategories in the app. |
| Count records | Show separate counts for unique active products and their active variants within the active catalogue. Multiple packs of one product increase the variant count only. |
| Import and export | The signed-in owner can import and export Excel and CSV, review row errors and preserve blank values. |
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

- Keep unknown prices and sizes empty across forms, storage, display and file exchange. A recorded zero and an empty price have distinct meanings.
- Use the owner's actual product list when it is available. Keep all shop records and import and export files outside the public source repository.
- Protect management and data exchange behind owner authentication. Confirm who may browse and which price tiers they may see before opening catalogue access.
- Version 1 excludes billing, inventory tracking, GST, khata and e-commerce.
