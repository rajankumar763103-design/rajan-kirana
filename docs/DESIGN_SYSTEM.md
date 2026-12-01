# Design system

## Current mobile register

Use dark green `#174D35` for main actions and a light background for reading. Use `#EDF0F3` for MRP, `#DDF3E4` for retail and `#FFF0CE` for wholesale. Use text labels and colour together. Each category has a recognizable icon and a soft tile colour.

Keep four navigation links at the bottom. Give search space near the top and keep Add product and Update prices close by. Use about 24–32 px for prices and 44 px or larger targets for main controls. Use decimal input on phones. A product detail shows populated price types only and keeps all wholesale packs in one section per variant. Display a single Add price action for a variant without any recorded prices when the user can edit them. Leave occasional alternative names and other options behind a secondary control.

## Phase 01 homepage (historical)

Use a warm cream background, dark green text and a muted rust accent. The shop name uses a system serif stack and supporting text uses the system sans-serif stack. Allow the title and location to wrap at narrow widths. Keep the shop name as the page's main heading.

## Phase 03 catalogue (historical)

Use forest green for primary controls, gold for emphasis and a cream surface for reading. Keep the supplied logo in the header and display headings, category names, product names and pack details in the selected language. Use compact category links and one product per row. Pack details name each price tier and show text for unavailable details and unverified records.

## Mobile first

- Put search and category browsing near the top of the catalogue. Keep an easy return path from results and product details.
- Show product name and brand in the list when available. Group sizes and prices by variant in the detail view with clear MRP, Retail and Wholesale labels for authorized viewers.
- Use stacked fields on narrow screens and spacious touch controls. Keep save, cancel and archive actions distinct. Explain the effect of archiving before confirmation.
- Show separate loading, empty, no results and error states. Preserve typed input when a recoverable save or import error occurs.

## Text and accessibility

- Choose fonts with clear Latin and Devanagari rendering. Verify longer Hindi and local names wrap in lists, detail views and form labels.
- Use visible field labels, keyboard focus, adequate contrast and errors associated with their fields. Do not rely on colour alone for status.
- Use INR formatting for known prices. Omit empty size or price sections on product details. Keep the blank in editable fields and exports.
- Use concise labels and keep terminology consistent across browse, search and management.

## Owner workflows

Keep product and variant counts distinct in data reports. Provide a category ordering control that works with touch and keyboard. Show an import preview with row numbers, validation errors and the proposed additions and updates before committing changes.
