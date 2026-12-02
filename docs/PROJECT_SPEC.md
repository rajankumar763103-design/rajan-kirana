# Project specification

## Purpose

Rajan Kirana is a private purchase-rate diary for the owner, father and staff. It answers what the shop last paid for a product or pack. It supports the shop’s trusted phones and laptop with persistent sign-in and Hinglish or Hindi display.

## Version 1 workflows

| Workflow | Expected behaviour |
| --- | --- |
| Search and browse | Find products by category, name, brand, alias and local spellings. Show recorded purchase rates and packing alongside search results. |
| Products and variants | Active shop members can add or edit products and variants. Owner and admin can archive and restore records and manage administrative settings. |
| Direct purchase rate | Record the total paid for the entered packing and actual quantity received. Quantity and packing stay blank when unknown. |
| MRP and discount | Apply the entered percentage to the MRP for the same purchase quantity. An administrator can set brand defaults that prefill new entries. An individual discount always overrides the default. |
| Unit costs | Divide the purchase rate by the verified quantity. Also show per-litre cost when the count and litres or millilitres per pack are known. Round only for display. |
| History | Show current rate and packing, the immediately previous rate and its date, latest update, and an optional latest Mahajan. Preserve the audit trail for genuine rate changes. |
| Backup and recovery | Owner and admin can export current records and preview insert-only CSV imports. Preserve complete database history in private logical backups. |
| Quick and bulk entry | Edit an amount or discount without re-entering the product or packing. Filter a category to variants without a recorded rate. |

## Categories

Use these nine main categories. Preserve the original Rakesh category identity and existing assignments. Use MRP-based entry by default in MRP & Discount and direct entry elsewhere. Allow an override per entry. Move edible oils and discount purchases only when the source or purchase mode confirms their classification.

1. Rasan
2. Daily Use
3. Tobacco
4. Snacks & Toffee
5. Cosmetics
6. Pooja Samagri
7. General Items
8. MRP & Discount
9. Oil & Refine

## Offline access and sync

Active members can use local search, category browsing and product details from a complete authenticated snapshot. Save supplier, packaging, alias and previous-rate information along with the catalogue. Support at least 1,500 products and show the last successful sync. Sync at sign-in, app opening, reconnection, after online edits and periodically while active. Preserve a valid snapshot through transport and partial-response failures. All writes require internet.

Use an account and shop scoped snapshot for up to 72 hours after authenticated sync. Clear it on sign-out, account switch and online permission denial. Use a secure context for offline launch. See [the offline access policy and testing walkthrough](OFFLINE_DIARY.md).

## Data and access

- Never invent prices, sizes or packaging quantities. Keep missing and conflicting prices blank across forms, storage, display and file exchange. A recorded zero and an empty price have distinct meanings.
- Exclude ambiguous products, uncertain variants and unconfirmed records from production imports. Preserve the original source files privately, with shop records, reconciliation files and exports outside the public repository.
- Use active membership for browsing and routine edits, with owner or admin permission for archiving and settings. Preserve existing verified MRPs and historical rates as recorded. Existing selling prices stay in the database. Purchase rates are recorded separately and start blank.
- Prioritise simplicity, phone usability and zero-cost hosting where possible. Paid services require owner approval.
- Version 1 excludes product photos, billing, inventory tracking, profit management, accounting, GST, khata, e-commerce and supplier or scheme management. Enter free pieces through the actual received quantity. Public rollout requires owner approval, recovery and a real-phone walk-through.
