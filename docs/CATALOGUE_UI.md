# Catalogue UI

## Find a price

1. Sign in on the shop phone and open **Home**. Choose one of the eight categories or type in the search box.
2. Try a familiar name or brand. For example, **Chini**, **Cheeni**, **Sugar** and **चीनी** can find the same matches. Hindi and Hinglish searches work in either menu language.
3. Open a product and choose the correct size or pack. Only recorded prices appear. An amount of ₹0 is a recorded price. The **Wholesale** card groups independently priced packs with their packaging and known quantities.
4. Switch the display language from the header. The app remembers the choice. Shared numbers and common units are the same in both languages.

## Add and update

- Open **Add product**, enter its name and choose a category. Add a weight or size only when known. Review the editable default selling unit. An optional name suggestion can be corrected or left alone.
- Open **Edit product** to adjust a name, change a pack size, add a price type or add a wholesale pack. For an existing product, select **Add variant** to create another pack under the same product. Enter a packing quantity and its unit only when verified.
- Use **Quick price edit** to change amounts for an existing product. **Prices** lets you pick a category and price type, filter to blanks, and edit multiple amounts with one **Save**. Press Enter to move to the next amount. Open the product editor to change packaging or add an option that the price screen does not list.
- Read the save message. If another device saved first, reopen the latest version before retrying. Blank fields stay optional.
- Use **Settings** for categories, units, archived products and sign-out. **Archive product** hides a product and retains its history. Restore it from **Archived products**. Existing advanced pack and alias fields remain at `/manage/<product-slug>`.

## Try it locally

Use Node.js 24 and the existing ignored Supabase environment settings. Start from the repository root.

```sh
npm ci
npm run dev -- --hostname 127.0.0.1
```

Open [http://localhost:3000](http://localhost:3000). Use your existing approved shop account. A local app connected to the hosted project writes to the shop’s live catalogue. Do experimental price edits or archiving against a disposable database with fictional records.

To open the app on a real phone, stop the desktop-only server with Control+C. Connect the Mac and phone to the same trusted Wi-Fi network. On the Mac run the following.

```sh
LAN_IP="$(ipconfig getifaddr en0)"
printf 'Phone URL is http://%s:3000\n' "$LAN_IP"
npm run dev -- --hostname "$LAN_IP"
```

If the address is empty, find the active Wi-Fi IP address in **System Settings → Wi-Fi → Details → TCP/IP** and set `LAN_IP` to that address before starting the server. Enter the printed URL in the phone’s browser and sign in once on that phone. Open a category, search, open a variant, switch languages and refresh. Allow incoming connections on the trusted Wi-Fi if macOS asks. Keep the server on the local network and stop it when testing is finished.

## Code map

- `app/_catalogue/access.ts` checks the sign-in session, membership and permissions.
- `app/_catalogue/data.ts` reads the private catalogue. `app/_catalogue/search-form.tsx` requests suggestions from the protected search endpoint as you type.
- `app/edit/` and `app/prices/` share the register form. `app/_catalogue/register-action.ts` checks input and sends only changes to Supabase. The SQL migration applies the changes together and preserves the price audit trail.
- `app/_catalogue/translations/` holds interface labels. `app/_catalogue/names.ts` holds common Hinglish display names and lightweight name suggestions.
