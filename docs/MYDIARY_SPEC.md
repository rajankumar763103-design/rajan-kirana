# myDiary requirements

**Task 05 · 2026-12-04**

**Tasks 09.1 and 09.2 · 2026-12-05 · Owner-approved purchase and product entry updates**

This specification governs the next development stage of the existing Rajan Kirana application. It supersedes conflicting product requirements in the README and older specification, roadmap, decisions, UI, design, and owner guides. Those documents still describe the existing release and its operating procedures. The [technical plan](MYDIARY_IMPLEMENTATION_PLAN.md) records proposed implementation choices and approvals. Adoption of this specification does not authorize implementation, a database change, or deployment.

## 1. Purpose and scope

myDiary is a private purchase-rate notebook for a busy kirana shop. Looking up a rate or recording a purchase should be easier than finding it in a handwritten register or a WhatsApp purchase slip. Prioritize speed, readability, minimal typing, and minimal taps on a narrow phone.

Keep Next.js, TypeScript, the existing Supabase project and Auth, PostgreSQL RLS and permissions, the GitHub repository and history, and the existing Netlify site and production URL. Keep installable PWA and offline catalogue viewing, account-scoped IndexedDB, the existing offline expiry and failure handling, CSV import/export, and encrypted backup and restore procedures. The online application and installed shell must agree on the catalogue and pricing behavior. All data changes require an online, authorized request.

Exclude supplier or Mahajan management, voice search, translation services, bill scanning, WhatsApp integration, inventory, billing, GST, khata, e-commerce, linked prices or conversions, unnecessary dashboards, and paid services. Defer favorites, recently updated product shortcuts, and other optional features that complicate the core workflow.

## 2. Home and branding

- Keep the original Rajan Kirana logo in the header. Remove the separate brand text. Set both PWA names to **myDiary** and keep the original logo as the installed icon.
- Keep the green branding and light background. Use a small online/offline indicator with a readable label. Show a clear warning when saved data may be stale or is unavailable. Detailed sync status lives in Settings.
- Include the global search and a prominent **Add Product** button. Display six large, colorful, rounded category tiles in two columns and three rows. Use bold names and recognizable illustrations. Use biscuits or general snacks for Snacks & Biscuits.
- Remove the Purchase Register heading, language switch, long sync messages, and Home sign-out button. Keep **Home**, **Products**, and **Settings** in the bottom navigation. Remove **Rates** from normal navigation once single-tap quick rate editing is available.
- Investigate supported Netlify badge controls on the existing plan. Retain the existing URL and plan and submit any project setting change for separate approval.

## 3. Categories and navigation

Use this initial order for the six permanent main categories.

1. Rashan
2. General Items
3. Pooja Samagri
4. Snacks & Biscuits
5. Tobacco Products
6. MRP Based Products

Authorized administrators can rename and reorder the main categories. Maintain stable identities and prevent removal. Each main category can contain one level of custom subcategories. Seed **Rakesh Masala** under **MRP Based Products**. Authorized administrators can create, rename, reorder, and remove custom subcategories individually or in a reviewed batch. Removing a subcategory must preserve every affected entry and its history.

A product entry can be assigned directly to a main category, to a subcategory, or to multiple locations. A given entry appears once per list or search result regardless of its assignments. In a main category, users can open its folders and see products directly assigned to that main category. Opening **Add Product** there or inside a folder preselects the exact location. Keep additional assignments accessible without adding steps to the usual form.

| Current category | Planned destination |
| --- | --- |
| Rasan | Rename to Rashan |
| General Items | Retain as a main category |
| Pooja Samagri | Retain as a main category |
| Daily Use | Subcategory of General Items |
| Cosmetics | Subcategory of General Items |
| Oil & Refine | Subcategory of Rashan |
| Tobacco | Rename to Tobacco Products |
| Snacks & Toffee | Rename to Snacks & Biscuits |
| MRP & Discount | Rename to MRP Based Products. Add Rakesh Masala beneath it and review proven associations before assigning entries to it. |

Preserve existing associations through the mapping, including associations that need owner review because of the one-level limit.

## 4. Independent products and units

Each size or buying unit is an independent entry, with its own stable ID, unit, rate, category assignments, and purchase history. Duplicate names and duplicate name-and-unit pairs are allowed. Examples include Chini per kg and per 50 kg bag, Haldi 50g and Haldi 100g per packet, and separate Good Day 5 wala entries per dozen, 120 piece carton, or 144 piece carton. Daily screens do not require a parent or variant selection. A change to one entry never updates another entry's price.

Provide a free-text unit field with suggestions from commonly and previously used units. Remember new units automatically and deduplicate suggestions that differ only in minor capitalization or spacing. Examples include kg, packet, dozen, 26 kg bag, 30 kg bag, 50 kg bag, 60 piece carton, 120 piece carton, 144 piece carton, and 15 litre tin. The field uses the entered unit and never requires a unit-management or packaging-calculation workflow. Preserve the meaning of existing verified units.

## 5. Product lists and search

- Use compact pastel notebook rows with readable dark text. Put the product name and unit or size on the left. Put a prominent purchase-rate box and the last purchase date on the right. Prefer the same color for the same name. Distinguish missing rates and MRP-based entries with words or another accessible cue as well as color. Use **Add Rate** for an unknown rate. Display an explicitly saved zero as zero.
- Preserve the owner-approved Phase 05.4 All Products row layout in all product lists, search results, and offline viewing. Tapping the name opens Product Details. One tap on the rate box edits that row in place when online. Offline, the rate link explains that editing requires a connection. Keep the approved two touch targets and the same collapsed row layout.
- Sort active entries alphabetically by product name. Within the same name, show the most recently updated effective purchase rates first, with missing rates last and a stable entry ID as the final tie-breaker. Apply the same order online and in new offline snapshots. Entries assigned to several locations appear once in All Products and search.
- Provide global search on every signed-in page, including category, subcategory, details, editing, and Settings. Search the entire active catalogue from every page. Support partial names and preserve useful aliases and local-spelling matches. Keep search results and scroll position when saving rate changes. Preserve pending edits when navigating or submitting a search inside myDiary.

## 6. Add product and record a rate

The everyday Add Product form shows name, unit, category or subcategory, and the applicable pricing fields. Use a consistent **+** action. Preselect the current folder and show it with a small **Change** control. When arriving outside a folder, let the user choose the first placement. Offer Additional Categories only in Edit Product Details. Retain recently used and free-text units. A product can be saved with an unknown rate and no purchase event. Keep Mahajan, separate Hindi-name fields, mandatory brands, packaging calculations, and variant configuration out of the daily form. Show clear saved or failed feedback.

Tap the rate box to open its inline input, select the existing direct rate where supported, and request the mobile decimal keyboard. Several rates can be edited at once. A sticky **Save Changes** button shows the number of changed products and appears alongside **Cancel** only when there are changes. Save explicitly in one atomic batch. Validation or a failed save keeps the drafts visible for review. A stale update cancels the batch without overwriting newer values. Keep drafts during in-app navigation and warn before leaving the page. Offline viewing remains read-only.

When Add Product includes a rate or Save Changes records a purchase, use the current date in `Asia/Kolkata` at save time. Keep the date picker in the purchase-history correction flow for exceptional cases. A correction preserves its original event, and the latest rate follows the actual purchase dates after correction. Metadata edits leave purchase dates and history intact. Unknown legacy purchase dates stay unknown.

## 7. MRP pricing

An entry is MRP-based when assigned to **MRP Based Products** or any of its subcategories, including **Rakesh Masala**. Determine this from the stable category identity even if the name changes or the entry is viewed through another assignment. Add Product and inline rate entry default to **MRP** and **Discount (%)** for those entries, with a live purchase-rate calculation. For example, ₹500 with 20% off yields ₹400. Prefill the remembered MRP so a discount alone is usually enough. A small direct-rate control provides the optional direct method. Normal entries show only the direct purchase-rate field. Validate money and percentages and preserve verified MRPs, discounts, and purchase-rate history.

## 8. Language and details

Use a single interface with simple English labels and everyday Hinglish product names written in English letters. Display names exactly as entered, for example Chini, Chawal, Arhar Dal, Haldi 50g, and Sarso Tel. Keep existing Hindi names and aliases safely and searchable. Remove the language switch and separate Hindi-name inputs from daily use. Review legacy records with only a Hindi name before choosing a visible display name.

Product details show name, unit, current rate, last purchase date, category assignments, and purchase-rate history. Keep **Edit Product Details** and **Remove Product** here. Removal requires confirmation and archives the entry while retaining its records. Normal lists and search results have no removal controls.

## 9. Settings and permissions

Keep Settings to **Manage Categories**, **Remove Products**, **Sync Data** and offline status, **Import / Export**, **Manage Users** where supported, **Change Password**, and **Sign Out**. Restrict administrative controls to authorized roles, with Supabase RLS also enforcing access. Preserve normal create and edit access for active shop staff.

**Manage Categories** supports permanent main category rename and reorder, and one-level subcategory create, rename, reorder, and confirmed batch removal. **Remove Products** supports search, selection with clearly visible units, and confirmed batch archive. Preserve records and assignments that remain valid. Provide detailed last-sync and offline readiness information in Settings, including what happens if the saved catalogue is stale or unavailable.

## 10. Data protection and release gates

Preserve every existing product, variant, verified rate, MRP, purchase-history record, alias, and relevant business record. Do not merge similar names, treat legacy selling amounts as purchase rates, infer missing packaging or dates, or fill unknown amounts with zero. A missing amount stays `NULL`. Prepare a record-level migration map, report exceptions privately, rehearse and reconcile the migration in isolation, and require express owner approval before changing production.

Keep CSV preview and confirmation, duplicate protection, atomic insert-only import, and private exports. Keep full recovery with verified, encrypted backups and a separate restore rehearsal. Keep the existing account and shop isolation, secure-context offline reopening, 72-hour offline authorization, public-only service-worker cache, and online authorization for writes. Retain the last complete valid snapshot on transient failures and clear private data on account change, sign-out, or confirmed access denial.
