# Catalogue UI

The homepage gives shoppers two ways to find a product. They can open one of the eight categories or submit a search. Product pages put each pack on its own card so the size, MRP, retail and wholesale prices can be read together.

The catalogue is a demo. The example names and prices are fictional and the pantry photograph is illustrative. An unverified badge marks sample records or packs that need confirmation. Empty samples show “Size unavailable,” “Price unavailable” or “No pack details available,” depending on what is missing.

## Where to make changes

| File | What it does |
| --- | --- |
| `app/layout.tsx` | Wraps each page with the shared header, footer and metadata. |
| `app/page.tsx` | Builds the homepage from the search form, category grid and product list. |
| `app/catalogue/[category]/page.tsx` | Displays the category named in the URL and its product list. |
| `app/product/[slug]/page.tsx` | Shows one product, its aliases and its pack variants. |
| `app/search/page.tsx` | Reads the search text and optional category from the URL and displays the results. |
| `app/_catalogue/components.tsx` | Holds the reusable search form, lists and variant card. |
| `app/_catalogue/types.ts` | Describes which fields a category, product, pack and data source provide. |
| `app/_catalogue/mock-data.ts` | Holds the eight categories and fictional example records. |
| `app/_catalogue/data.ts` | Gives the pages a common way to fetch categories and products. |
| `app/globals.css` | Controls the palette, typography, spacing and responsive layout. |
| `public/` | Contains the optimised logo and the illustrative pantry WebP used by the homepage. |

## Components, props and state

A component is a reusable part of a page. For example, every pack uses `VariantCard`. The details page passes in one pack through a **prop**, which is an input the component uses to decide what to display.

**State** is information that can change as you use the app. This search form lets the browser keep the text you type. When you submit, the query and the selected category go into the URL. Next.js reads those values on the results page, so searches can be bookmarked or shared and browser history works. The form does not need a separate React state hook.

**Routing** decides which page to display for a URL. The bracketed folder names let one page handle many URLs. For example, `/catalogue/rasan` uses the same category page as `/catalogue/daily-use`, with a different category value.

## How search works

For each fictional product the data layer indexes the English name, Hindi name, brand and aliases. It breaks text into searchable words, handles case differences, and preserves Devanagari characters and combining marks. Each word in the query must match part of an indexed word from any of the four fields. An optional category limits the results to that category. The data layer supplies the matching records to the same product list component used elsewhere.

The app reads from the mock catalogue through the `CatalogueSource` interface. When the owner authorizes a real source, the pages can keep calling the same operations while the provider changes. Search currently matches typed spellings and explicit aliases.

## Try it locally

Run `npm run dev` and open [http://localhost:3000](http://localhost:3000). The terminal shows the selected port if 3000 is busy.

1. Open **Rasan** and select **Yellow Lentils**. Compare the two packs and check the missing price and unverified labels.
2. From the home page, try `Yellow Lentils`, `पीली दाल`, `Sample Grove` and `peeli dal`. Each query should find the lentils.
3. Search for `Sample Grove` within **Daily Use**. The search should stay in that category and show an empty result.
4. Open **Almond Lotion** to see the unverified product and the unknown size. Open **Tobacco Sample** to see an example without pack details.
5. Use your browser's responsive mode to check navigation, search and pack cards at a phone width.

To change colours, edit the variables at the top of `app/globals.css`. To change an example, edit `app/_catalogue/mock-data.ts`; a `null` price or size renders as unavailable. Keep real shop records in the Git-ignored private directory.

## Illustration

The built-in ImageGen tool created the pantry still life. Its optimised copy is `public/pantry.webp`.

> Use case: photorealistic-natural. Website hero, landscape 3:2 (image is displayed in a roughly 1.5:1 panel). Create a premium Indian pantry editorial still life from an overhead three-quarter angle, tightly composed: a large organically shaped wooden scoop of pale basmati rice, rustic ceramic bowls of golden lentils, dark red dried chillies and green mung beans, a little turmeric powder and a few loose grains. Arrange together on deep forest-green textured matte cloth and surface. Leftmost edge should be very dark green with spare texture so it can fade into a solid green column; cluster the ingredients towards center and right, important objects within center 75%. Refined soft side light, tactile textures, premium neighborhood grocery photography, dramatic but clear. Crop confident at edges. No text, no lettering, no packaging, no brands, no people. This is an illustrative still life, not a store or inventory photo.
