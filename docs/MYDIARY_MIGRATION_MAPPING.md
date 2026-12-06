# myDiary Phase 05.1 migration mapping

**Task 06 · 2026-12-04 · Mapping and fictional test preparation**

This is the mapping contract for later implementation. The source is the tracked schema at `1fa4f3d`. The [requirements](MYDIARY_SPEC.md) and [implementation plan](MYDIARY_IMPLEMENTATION_PLAN.md) govern the work. The [fictional fixtures](../tests/fixtures/mydiary-phase-05-1.json) and [verification matrix](MYDIARY_VERIFICATION_MATRIX.md) define expected behavior. Fixture keys and labels illustrate the mapping and are independent of production IDs. This phase authorizes no production query, migration file, or application change.

## 1. Source keys and entry coverage

| Source identity | Destination and preservation rule |
| --- | --- |
| `products.id` with one or more persisted variants | Retain the source product and point every derivative entry at it. Map each `variants.id` to exactly one entry, including archived variants. A parent with only archived variants does not qualify for a new product-only entry. Do not combine entries with similar labels, identical labels, or identical units. |
| `products.id` with no persisted variants | Map to one independent, product-only entry. Use a distinct source-key namespace, so a product-only source and a variant can never reuse a destination key by accident. Preserve names and placements. Leave absent unit, size, rate, and purchase date empty. |
| Independently priced pack described outside a variant | If evidence establishes a separate buying unit or pack identity, map it to its own entry with a stable key for that verified basis, unless it is already the basis covered by the variant entry. Use a structurally verified `variant_selling_units.id` or another reviewed, durable source key as evidence. A conversion, price amount, matching name, or a vague packing label by itself is insufficient. Record ambiguous pack options as review candidates. A verified independent unit can be accessible with an unknown purchase rate. |
| Product and variant names, brands and aliases | Preserve source English and Hindi names, optional brands, variant labels, and `product_aliases.id` and contents with source links and archive status. For an existing English display value, carry forward its spelling, punctuation and case along with any verified size descriptor. Where required display wording is ambiguous or the source has only Hindi text, preserve the original and record an owner review. Alias lookup can return several entries from one source product. It must return each entry ID once. |
| Existing archive and access state | Copy the source product/variant archive flags into the appropriate entry state and preserve their timestamps. Keep legacy category availability separate from product archive state. If placement depends on an archived or unmapped category, preserve the link as historical evidence and flag unresolved visibility for review. Never delete, archive, or reactivate a source product because of mapping. |

Record an immutable source kind and source ID or composite key for every mapping. Recommended keys are `variant:<id>`, `product-only:<id>`, and `confirmed-pack:<basis-id>`. Use a unique, durable destination UUID. Reusing an eligible variant UUID is optional. After the first mapping, renaming, changing category or editing a rate never changes its entry ID. Reconcile pack candidates with the primary variant basis before allocating an additional entry. If the evidence cannot distinguish a duplicate representation from an independent entry, retain the source and flag the candidate.

## 2. Unit, rate, MRP, history, and date fields

| Source | Destination and conversion rule |
| --- | --- |
| `variants.label_*`, `size_value`, `size_unit_id`, `base_unit_id`, linked `selling_units` | Preserve verified size and old unit IDs and labels as evidence. Populate the visible unit from the verified basis, retaining exact entered text for new labels. An entry's base selling unit does not establish the unit of a bulk purchase. Never infer a positive quantity from the existence of a price. |
| `variant_selling_units` pack slot, base quantity and packing fields | Keep the original option, explicit packing marker, quantity, unit and conversion. If a verified pack independently qualifies, retain a link from that entry to the exact option. A confirmed buying unit without a purchase amount remains blank. Never copy a retail or wholesale amount into a new purchase field. |
| `purchase_rates` mode, amount, direct amount, MRP, discount and quantity/packing links | Record the exact current source observation as a linked legacy baseline. For a verified amount and basis, expose that same rate only on the matching entry. If the stored amount is a total with an unclear basis, keep it, its metadata and source keys in protected evidence and flag the daily rate as needing review. Neither divide a total nor copy one rate to two entries. Keep explicit saved zero distinct from no row or null. Retain existing Mahajan metadata privately. |
| `unit_prices` verified MRP and legacy retail/wholesale amounts | Preserve each amount and its sale-option ID and unit. An MRP is eligible as a remembered value only when its basis matches the independent entry and there is no conflicting evidence. Keep verified MRP separate from the MRP input used in a discount purchase. The pricing category rule uses the stable MRP root, even when an entry also has non-MRP assignments. |
| `price_history` selling-price audit plus `previous_purchase` and `new_purchase` | Preserve original rows, IDs, order, actor references and nullable values. Link via the exact historical sale option, and map purchase snapshots via the source variant when the intended basis is established. Retain previous and new snapshots as one source audit transition. Do not synthesize separate dated purchase events from the two snapshots or from selling-price amounts. Legacy snapshots may lack historical MRP/discount inputs. |
| `purchase_rates.rate_at`, `updated_at`, `price_history.changed_at` and embedded `date` | Preserve these as timestamped changes, separate from the actual purchase date. Leave an unverified purchase date null. Only explicit, confirmed evidence supplies a historical purchase date. For new entries with a rate, default to today in `Asia/Kolkata` and permit a corrected date. A new entry without a rate needs no purchase event. |

For dated entries, determine the current effective rate by actual purchase date among valid purchases. A late-entered older purchase adds history with no change to the latest dated rate. Use correction events that reference the same entry and keep the original event visible in the audit. Preserve exact decimal arithmetic and historic units throughout. The recommended unresolved-date policy is to keep a reliable legacy baseline visible with **Date unknown** until its relative chronology is established or a genuinely new purchase is explicitly confirmed. Hold a competing backdated event in history pending that decision.

Use normalized comparison keys for unit suggestions only. Compare Unicode-normalized, case-folded text with surrounding whitespace removed and internal whitespace collapsed. Keep the original label. A spelling edit may keep the same purchasing basis. A material unit, pack size or quantity change must retain the older basis in history and either get a separate entry or be explicitly reviewed as a correction. No linked price conversion is part of the mapping.

## 3. Category map

The stable keys below are proposed contract keys. Resolve each legacy slug to one source UUID in the manifest. Preserve the six retained UUIDs. Keep moved legacy roots and their old foreign keys during compatibility and give the new folders their own stable IDs. The legacy category keys come from the [seed migration](../supabase/migrations/20261129040200_initial_categories.sql) and [offline diary migration](../supabase/migrations/20261202080100_offline_diary.sql).

| Legacy slug | Destination key | Display label and treatment |
| --- | --- | --- |
| `rasan` | `rashan` | **1. Rashan**, retain root identity |
| `general-items` | `general` | **2. General Items**, retain root identity |
| `pooja-samagri` | `pooja` | **3. Pooja Samagri**, retain root identity |
| `snacks-toffee` | `snacks` | **4. Snacks & Biscuits**, retain root identity |
| `tobacco` | `tobacco` | **5. Tobacco Products**, retain root identity |
| `rakesh-masala` | `mrp` | **6. MRP Based Products**, retain former MRP & Discount root identity and keep the old URL as a root alias |
| `daily-use` | `general/daily-use` | Daily Use, new child of General Items |
| `cosmetics` | `general/cosmetics` | Cosmetics, new child of General Items |
| `oil-refine` | `rashan/oil-refine` | Oil & Refine, new child of Rashan |
| Confirmed Rakesh Masala evidence | `mrp/rakesh` | New Rakesh Masala folder and stable ID. The former root slug alone cannot establish identity. |

- For a direct assignment to a retained root, assign the entry to that root. For a legacy subcategory under a retained root, keep that location where verified. For direct content under a moved root, place it in the new child. If a moved root has any subcategories, the one-level limit requires a reviewed mapping to sibling folders. Keep the exact original paths as evidence and hold the mapping for review. Classify unexpected live category keys as exceptions.
- A confirmed Rakesh entry can be placed in the new folder while retaining its effective MRP root membership and original source association. Unconfirmed entries stay directly under the MRP root or in another already verified location under that root. Preserve any unrelated assignments. One entry may be at several locations. Global search and All Products deduplicate by entry ID, and a location-membership query must never walk through archived folders.
- On custom folder removal, preview the active assignments affected, then archive the folder and its placements in one authorized transaction. Give active affected entries one direct placement under that folder's permanent parent if absent, even if another root already contains the entry. Keep unrelated placements, historical assignments and existing archived entries. A stale preview, forbidden root, or invalid folder in a batch prevents partial application.

## 4. Dry-run manifest and reconciliation gates

Prepare a private manifest only when specifically authorized to read the intended data source. Phase 05.1 uses the fictional fixtures. A later manifest should store the source checkpoint and migration ledger, source product and variant/option IDs, destination entry ID, old and new locations, state, evidence references, unresolved field and reason, and the disposition and reviewer of any exception. Keep record-level outputs outside Git. Share a redacted summary of counts and check outcomes.

1. Establish a consistent source snapshot. Verify expected project and migration ledger, archive states, base-price/pack links, seed category slug uniqueness and parent integrity. Capture fingerprints of source rows and Auth membership/grant shapes, including legacy selling prices and audit rows. A dry run must have no writes.
2. Reconcile **persisted variants + products without any persisted variants + separately confirmed and unmapped pack bases = mapped entries**. Match counts by source kind and archive state. Check each source key appears once and each destination ID is unique. Report ambiguous candidate counts separately. Confirm that identical labels did not collapse independent entries.
3. Reconcile per-entry and per-location edges, aliases, exact decimal inputs/results, null versus zero, pack and unit evidence, undated versus confirmed dates, source audit records and timestamps. A location join can legitimately produce several rows for one entry. All Products, search and the offline entry array must contain each active ID once. Compare the source fingerprint before and after the later isolated rehearsal.
4. Repeat the proposed mapping against the same input and confirm stable identities, placements and values and zero added history rows. Exercise a changed source or conflicting stored mapping and require a safe stop for review. Require a verified backup and restore rehearsal, role checks, and the documented compatibility and rollback gates before any separate production approval.

## 5. Owner-approved cutover policies

- Preserve uncertain purchase amounts as legacy evidence and leave the daily rate blank until its basis is verified.
- Create additional pack entries only from confirmed evidence. Keep unconfirmed Rakesh Masala entries directly under MRP Based Products.
- Preserve independent duplicates, all source products, history and accounts. Leave unknown purchase dates null.

## 6. Decisions still open

| Question | Proposed handling for later review |
| --- | --- |
| What is the final destination for legacy leaves under a moved root? | Propose sibling folders under the new permanent main category with the original paths retained. Review collisions, names and associations before migration. |
| How should dated entries compete with undated legacy rates? | Review the proposed hold rule, stable same-day order, and future-date validation. Never infer dates from edit timestamps. |
| What display text is used when a legacy entry has no verified Roman name or unit label? | Retain the source and request a display label or approve a clearly marked temporary review state. Avoid inferred transliteration, sizes or quantities. |
| Who can correct another person's purchase, and what is the CSV v1 support window? | Preserve the existing member and admin boundaries during testing. Confirm correction policy and a reviewed CSV conversion or compatibility window before cutover. |
