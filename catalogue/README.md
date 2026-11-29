# Catalogue CSV format

Use this format to prepare catalogue data for a future import. Keep working copies, originals, cleaned shop data and reconciliation files under the repository's Git-ignored `private-data/` directory. The files in `examples/` contain fictional rows for format validation only.

## Import files

Save as UTF-8 CSV with a header and comma delimiters. Use normal CSV quoting for commas, quotes and line breaks. Keep IDs as text and preserve them across edits. Leave unknown values empty. A recorded zero is distinct from an empty field.

| File | Columns and meaning |
| --- | --- |
| `products.csv` | `product_id` is the stable key. `category` uses an approved main category. Use `name` and `hindi_name` for supplied names and enter the `brand` when known. At least one name is required. `source_status` records how the product was sourced. |
| `variants.csv` | `variant_id` is the stable key. `product_id` links to the parent. Enter `size_value` and `size_unit` together using `g`, `kg`, `ml`, `L` or `count`. Use `pack_description` for a distinguishing form such as a jar, pouch or loose sale. A pack can have an unknown net size. See the price rules below. `source_status` applies to the specific pack. |
| `aliases.csv` | Each `product_id,alias` row preserves one alternate English, Hindi or local name. Repeat the product ID to record multiple aliases. Keep the header when there are no aliases. |

Use the exact category labels in the [project specification](../docs/PROJECT_SPEC.md). A product can have zero or more variants. A generic listing with no pack detail or price can establish a product without adding a placeholder variant. Use separate variants for supported differences in size, pack form or denomination. An existing price change uses the existing variant ID. Confirm product and pack identity before merging similar descriptions or before treating equivalent weights with different pack clues as the same pack.

Use `notepad_listed` for source-list evidence, `additional_candidate` for additions that still need confirmation, and `owner_confirmed` once the owner approves inclusion. Check products and packs separately. These values describe catalogue inclusion evidence. Current stock is outside the format.

## Prices

Use non-negative decimal INR amounts with up to two decimal places. Enter the number without a currency symbol or thousands separator.

- `pack_denomination_inr` captures a label or source grouping such as a rupee-denominated pack. Confirm the basis when the note could refer to an individual unit inside a larger pack.
- `mrp_inr` requires a source that explicitly identifies the value as MRP. `retail_inr` and `wholesale_inr` likewise require explicitly identified prices.
- `reported_price_inr` preserves a supplied price amount whose price tier is unclear. Review it before mapping the amount to a price tier.
- When amounts conflict for the same field and confirmed pack, retain each amount with its original reference in the private audit, leave the disputed import field empty and resolve it with the owner.

## Review and validation

Keep source lines, duplicate references and ambiguous values in a private `source_rows.csv` and owner actions in a private `review.csv`. Use the source line or row number to trace each decision. Compare labels, brands and pack details before merging plausible matches. Confirm candidate availability and price types before publishing any catalogue or price. For spreadsheet review, import CSV fields as text when reading source descriptions and IDs.

Run the standard-library validator from the repository root with Python 3.

```sh
python3 scripts/validate_catalogue.py catalogue/examples
python3 scripts/validate_catalogue.py private-data/cleaned
```

The validator checks headers, keys, category labels, units, price syntax, duplicate packs and links. Owner review still determines product identity, confirmed packs and prices. The review CSVs are inputs to a future importer. Require confirmation of both the product and pack before production import. Skip ambiguous, uncertain or unconfirmed records, keep disputed prices blank, and map only verified selling units and conversions. A future importer needs an explicit policy for how blank cells affect existing records. See [Database](../docs/DATABASE.md#imports-and-backups).
