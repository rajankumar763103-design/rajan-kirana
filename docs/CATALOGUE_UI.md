# Catalogue UI

## Find a purchase rate

1. Sign in and open **Home**. Pick one of the nine categories or search by local name, Hindi or brand.
2. Read a saved rate and its packing directly in the search results. Open a product for unit costs, the previous rate and date, and the latest optional Mahajan.
3. Switch Hinglish or Hindi in the header. The app remembers the choice and keeps common unit labels the same.

## Enter a rate

- Use **Add product** for a new product. Use **Add variant** when the same product comes in another size or pack.
- In **Direct rate**, enter the total amount paid. Add the actual received quantity and its unit when known, including any free pieces received. Add packing such as Tin or Peti when known.
- In **MRP + discount**, use the MRP for the entire quantity covered by the entry and enter its purchase discount. Choose the verified MRP suggestion only when its unit matches the purchase. The amount appears before saving. A brand discount prefills a new entry and can be changed for that entry.
- Open **Edit rate** for a variant to update quickly. Existing packing stays in place. **Rates** opens the category list for bulk amounts and discounts. Open the variant editor to fill in its packing. Use **Show missing rates** to find gaps.
- Owner and admin can manage brand discounts, categories, units and archived products in **Settings**. All active staff can add and edit products and purchase rates.

## Try it locally

For installation and airplane-mode testing, follow the [secure offline testing walkthrough](OFFLINE_DIARY.md). The steps below cover online use.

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
