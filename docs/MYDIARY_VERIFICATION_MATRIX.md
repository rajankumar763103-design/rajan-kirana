# myDiary Phase 05.1 verification matrix

**Task 06 · 2026-12-04 · Test preparation**

Use the [fictional JSON fixture](../tests/fixtures/mydiary-phase-05-1.json) with the [migration mapping](MYDIARY_MIGRATION_MAPPING.md). Each case is independent and fixture IDs are symbolic. Later SQL, API and browser tests can translate them into disposable IDs. Freeze the fixture clock when checking date defaults. Amounts are decimal strings and unknowns are JSON null. The fixture records expected outcomes. It does not configure the application or create database rows.

## 1. Fictional acceptance cases

| Case | Isolated exercise | Acceptance criteria |
| --- | --- | --- |
| **F01 · Same name, different units** | Map two purchase bases under one legacy product. Change the bag rate once. | Two stable IDs and two rows with clear unit text. The edit changes only the bag and appends one event to its history. The kg entry and rate stay intact. |
| **F02 · Independent sizes** | Map two active packet sizes and one archived size. Search by partial name and stored local alias. Include a different product without variants. | Distinct active size and rate rows, one preserved archived mapping, and one product-only entry with blank unknown fields. Alias matching never overlaps rows incorrectly or exposes the archived size in active results. |
| **F03 · Free-text units** | Enter labels with spacing and capitalization variations as well as different sizes and a novel label. | Each entry retains its own label. Equivalent suggestions share one comparison key. Different pack sizes stay distinct. No unit-management step or conversion. |
| **F04 · Multiple categories** | Search for a named entry with two placements from another category. Rename the MRP root. Check confirmed and unconfirmed Rakesh placement. | Global search and All Products return each ID once. The MRP root's identity and pricing still apply. Only the confirmed entry is in Rakesh Masala. Add Product in a folder preselects that exact folder. |
| **F05 · Missing rates and dates** | Map a blank rate, explicit zero, and a known amount with an unknown date. Enter a backdated purchase against the undated baseline. | Blank shows **Add Rate** with no purchase event. Zero stays zero. Original timestamps remain separately labeled and dates stay null. The unresolved chronological order produces a review item without silently replacing the baseline. |
| **F06 · Ambiguous legacy packaging** | Map a total with no quantity and one unconfirmed sale option. Include a separately verified carton without a purchase rate. | The total and options are preserved. No inferred quantity, conversion, or daily rate on the ambiguous basis. The verified carton is independently accessible with a blank purchase amount. Selling amounts remain separate. |
| **F07 · MRP and discount** | Use exact, fractional and boundary discounts, invalid amounts and precision, mismatched MRP unit, and remove the final MRP placement. | ₹500 at 20% produces ₹400. Exact fractional audit values survive. Invalid inputs cannot write. A mismatched unit never prefills. Stable category membership gates future mode choices and prior discount history survives. |
| **F08 · Older purchase saved later** | Freeze the fixture clock near local midnight. Enter purchases in a different order than their actual dates. | The form defaults to the shop's local day. An older purchase adds history and does not become current. The proposed tie rule uses stable recording order, subject to owner confirmation. |
| **F09 · History and correction** | Append a correction that changes the effective date, then void a prior purchase. Retry the same request and attempt stale and cross-entry changes. | History retains all accepted audit events and records the effective current rate after each change. Retries do not duplicate events. Stale or invalid changes fail without affecting another entry. |
| **F10 · Safe folder removal** | Preview and remove two folders in one action. Cover entries with no other placement, an existing parent placement, another root placement and an archived entry. Attempt root removal and a stale batch. | One direct parent placement remains or is added per affected active entry. Existing other placements and archives are preserved. No product or its history is deleted or newly archived. Root removal and stale batches produce no partial changes. |
| **F11 · Permissions and archive** | Run every role against UI, API and direct database access. Attempt hard delete and direct audit writes. Confirm an authorized archive. | Only allowed actions succeed. Staff can add and update rates for active entries. Admin and owner can archive, manage categories and use CSV. Owner membership access follows the existing policy. Archive removes the listing and preserves the record and history. |
| **F12 · Offline and CSV** | Sync, simulate failure, switch accounts, expire or revoke access, then try v2 CSV preview, confirm, replay, invalid batch, and lossy v1 conversion. | A last-good authorized snapshot survives transient or structural failures. Access ends on expiry, account change, sign-out or denial. Cache Storage remains public-only. CSV preserves IDs, distinct same-name entries, category memberships, null, explicit zero, dates and formula-safe text. Preview, replay and invalid files add no rows. Lossy conversion stops with an explanation. |

## 2. Test environments and release evidence

| Check | Safe environment | Evidence expected |
| --- | --- | --- |
| Fixture lint and requirements review, Phase 05.1 | Local repository. JSON parse, completeness and cross-reference checks, decimal/date checks, documentation link checks. | Exactly 12 cases, nine legacy roots mapped to the six permanent roots and approved folders, no guessed record values, and complete coverage in this matrix. |
| Mapping and database invariants | Later, disposable PostgreSQL 17 or local Supabase with fictional data and all seven baseline migrations. | Mapping manifests reconcile the source and destination and can be regenerated without duplication. Tests reject invalid placements, ambiguous inputs, role violations, and a partial transaction. Original history including legacy selling prices stays matchable. |
| HTTP and browser acceptance | Later, Node.js 24 production build pointed at a disposable test backend. Signed-out and fictional member sessions. Phone checks at 320, 360, and 390 px. | Sign-in and role access pass. Validate Home, search across pages, one-tap edit, conflict feedback, scroll restoration, Settings and archive confirmation. Private APIs return appropriate status and no-store headers. |
| Installed PWA and file compatibility | Later, trusted local HTTPS or other approved isolated setup. Two separate account scopes and a 1,500-plus fictional entry dataset. | Valid reopen in airplane mode within 72 hours, zero per-keystroke requests for snapshot search, no offline writes, compatible snapshot handover and CSV preview/confirm/replay protections. |
| Backup, restore and cutover | Later, disposable restore target first and separately approved production operations. | Encrypted full dump and verified receipt, isolated restore comparable to the source including Auth, policies, entries and history, plus compatible read-only rollback that preserves new purchases. |

Application and database behavior in the table are future acceptance checks. Phase 05.1 validates the documents and fixture expectations without changing schema, seed data, production records or services.

## 3. Approved requirements comparison

Reviewed each section of the approved Task 05 brief against the [saved specification](MYDIARY_SPEC.md) and its [technical plan](MYDIARY_IMPLEMENTATION_PLAN.md). The specification retains the essential requirements. Implementation choices and remaining owner decisions live in the plan and mapping.

| Approved brief | Saved coverage and acceptance evidence |
| --- | --- |
| 1–2 · Notebook objective, branding, Home, status, navigation and Netlify badge | Spec §§1–2. Plan §§7 and 10 retain the install identity, synchronized UI and free hosting. Phone flow verifies the logo-only header, six tiles, search, Add Product and status controls. |
| 3–4 · Six permanent categories, Rakesh Masala and one-level assignments | Spec §3. Mapping §3 lists all nine old roots, preserves stable IDs, applies confirmed Rakesh placement and retains products on folder removal. F04 and F10 exercise the rules. |
| 5–6 · Independent entries and free-text units | Spec §4 and mapping §§1–2. F01–F03 and F06 preserve duplicates, separate sizes/rates and suggest custom units without linked calculation. |
| 7–8 · Notebook rows, alphabetical All Products and global search | Spec §5 and plan §7. F02 and F04 cover identity and search scope. Phone checks cover rate box, date placement, accessible missing-rate cues and scroll restoration. |
| 9–10 · Minimal add and quick rate editing | Spec §6 and plan §§6–7. F04–F05 and F08–F09 cover context defaults, unknowns, purchase dates, stale updates and corrections. Phone checks cover numeric focus, Save/Cancel and return state. |
| 11–13 · Stable MRP rule, language and product details | Spec §§7–8. F02, F07 and F09 preserve aliases, exact pricing and history. F11 and phone checks cover confirmed archive from details and absence of list delete controls. |
| 14 · Settings and admin boundaries | Spec §9, F10–F12 and the role checks. Existing supported user management, password and sign-out requirements remain in the technical plan. |
| 15–17 · Data preservation, existing infrastructure and scope limits | Spec §§1 and 10. Mapping §4, F05–F07 and F10–F12, and the release evidence checklist cover historical records, isolation, no linked prices, and encrypted recovery. |
| 18–19 · Documentation, planning and approval boundary | Task 05 has a dedicated specification and plan. Phase 05.1 adds this mapping, fixture and matrix. Phase 05.2 requires separate approval. |

## 4. Phase 05.1 acceptance

- Verify the tracked-source mapping documents every source identity, all legacy category slugs, and every preserved price/date field. Verify that hold and review states never delete, merge or auto-archive source entries.
- Validate the fixture IDs, category references, placement cardinalities, formula outputs, date ordering, role expectations and null/zero distinctions. Keep the precise evidence that differentiates fixture validation from runtime acceptance.
- Record unresolved owner decisions separately. Stop before writing or applying a migration. Any real-data verification requires its own authorization and private handling.
