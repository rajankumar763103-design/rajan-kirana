# Database

This is a proposed PostgreSQL model for later implementation. Confirm field names and import identifiers before writing migrations.

| Record | Proposed fields and relationships |
| --- | --- |
| Categories | Stable ID, name, sort order and archive timestamp. |
| Subcategories | Stable ID, parent category ID, name, sort order and archive timestamp. |
| Products | Stable ID, category ID, optional subcategory ID, English name, Hindi name, brand and archive timestamp. Require at least one product name. |
| Product aliases | Product ID and owner-supplied local name. A product may have multiple aliases. |
| Variants | Stable ID, product ID, optional size and unit, optional pack description or quantity, nullable MRP, retail price and wholesale price, and archive timestamp. |

## Constraints and lifecycle

- A product's optional subcategory must belong to its selected category. Preserve stable IDs when names or display order change.
- Store prices as exact decimal amounts in INR. Preserve `NULL` for unknown values and reject negative amounts. Store unknown size and pack fields as `NULL`.
- Archive records with a timestamp so their relationships survive. Normal catalogue results exclude archived products and variants and suppress records under archived categories or subcategories. Confirm how the owner wants to move affected products before implementing category archive.
- Define owner-facing active counts over active products and their active variants under active categories and subcategories. Include records under archived categories in administrative views where needed to move or restore them.
- Use row-level security for catalogue access. Index foreign keys and common browse and search filters based on representative queries.

## File exchange

Use the stable product and variant IDs in the [catalogue CSV format](../catalogue/README.md) for round trips. Keep pack denominations and untyped reported prices distinct from MRP, retail and wholesale values. Resolve candidate inclusion and disputed prices before publication. Do not merge records by names alone. Validate relationships, identifiers, duplicate rows and price values before applying writes. Preserve Unicode and blank cells on export and re-import. Confirm with the owner whether a blank cell in an update clears an existing value or means to leave it as recorded.
