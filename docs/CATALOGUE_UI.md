# Catalogue UI

The homepage opens with search and the eight categories. Category and search pages use the same simple product rows. A product page shows each pack with its size, MRP, retail and wholesale prices. The demo label identifies fictional data. Status text identifies unverified records and missing data.

## Where to make changes

| File | What it does |
| --- | --- |
| `app/layout.tsx` | Shows the shared header and logo, sets the document language and translates the page metadata. |
| `app/_catalogue/translations/en.ts` and `hi.ts` | Hold the English and Hindi buttons, headings, and messages. TypeScript checks that every English label has a Hindi entry. |
| `app/_catalogue/language.ts` | Reads the language preference and saves changes from the header switch. |
| `app/_catalogue/components.tsx` | Holds the reusable header, search form, category links, product rows, and pack details. |
| `app/_catalogue/mock-data.ts` | Holds the approved category names and fictional products, brands and pack labels in both languages. |
| `app/_catalogue/data.ts` and `types.ts` | Define how pages ask for categories and products and what fields a provider supplies. |
| `app/globals.css` | Controls the shared colours, spacing and phone layout. |
| `public/rajan-kirana-logo.webp` | Holds the optimised Rajan Kirana logo. |

## Language and search

English is the default. The header button offers the other language. When it is pressed, the server saves a small cookie in that browser for one year, and the current page is rendered in the selected language. The same preference applies to category, product, search, and unavailable pages. The logo is the original brand artwork. Text typed into the search field stays as typed.

A component is a reusable part of a page. It receives inputs called **props**. For example, `PackDetails` receives one pack and the current language, then uses those inputs to display the appropriate size and price labels. To add an interface label, add the same key to both translation files and read it using the current language.

**Routing** selects a page from its URL. `/catalogue/rasan` and `/product/demo-yellow-lentils` use the dynamic category and product pages. The search form sends the query and optional category to `/search` in the URL. The data layer searches both forms of product and brand names plus aliases in either display language. Each search word must match part of an indexed word. A category search limits results to that category.

## Future shop management

Category and product links use stable routes, and the product rows and pack details are shared. These give Add Product, Edit Product, Remove Product and Manage Categories a place to attach when the owner workflow is implemented. Put real management actions in the signed-in owner workflow and use archive for removal as specified. Keep demo records in the mock provider until secure database integration and keep real shop records in the Git-ignored private directory.

## Try it locally

Run `npm run dev` and open [http://localhost:3000](http://localhost:3000). Use the port shown in your terminal if 3000 is busy.

1. Click **Hindi** in the header. Check the eight categories, open राशन, then open पीली दाल. Refresh and confirm Hindi is still selected.
2. In Hindi, search for `Yellow Lentils`, `Sample Grove`, or `peeli dal`. Switch back with **अंग्रेज़ी**, then search for `पीली दाल`. The matching result uses the selected display language.
3. In **Daily Use**, search for `Sample Grove` and check the no-results message. Open **Yellow Lentils** to see separate prices per pack. Open **Almond Lotion** to see its unverified status and missing size.
4. In Chrome's responsive mode, use a 320 or 390 pixel width and check that the search, categories, rows and pack labels fit the screen.

To adjust the interface, edit the shared CSS. To adjust an example, change the English and Hindi fields in the mock data. A `null` price or size displays the translated unavailable label.
