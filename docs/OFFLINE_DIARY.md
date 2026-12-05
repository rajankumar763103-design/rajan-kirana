# Local-first purchase diary

## myDiary Phase 05.4 preview

The redesigned notebook supports the explicit loopback configuration and a separately approved, fail-closed [hosted mode](MYDIARY_RELEASE_CHECKLIST.md#hosted-route-release-mode). It keeps the original installation ID `/diary.html`, scope `/`, original logo icons and worker URL `/diary-sw.js`. The myDiary manifest sets both displayed names to **myDiary** and uses `/diary.html?notebook=1` as the explicit launch URL. In hosted mode, online navigation to the legacy start URL also opens myDiary. The worker only precaches the anonymous public shell and rejects redirects while precaching. Existing installations may retain their old icon label, worker or offline snapshot until update or expiry. Verify the transition on each intended device before cutover.

The v2 snapshot endpoint verifies the account and active membership. It returns a private, no-store response with an opaque shop/account scope, exact rates, known purchase dates, and placement edges. The v1 and v2 format keys coexist in one IndexedDB store. A v1 record is never treated as v2. First use of the new notebook requires a fresh authorized v2 sync. Sign-in attempts, sign-out and authorization denial clear both versions. A replaced or expired session hides saved data. A disconnected device still cannot learn about a server-side revocation until it reconnects or reaches its existing 72-hour authorization limit.

The worker caches the same-origin public shells and assets only. It serves the offline myDiary shell if an online notebook page cannot be reached. The offline shell uses the same visual styles and independent entry layout. It can browse folders and search the saved catalogue without network requests while typing. Online search offers local suggestions after sync and sends one global query when submitted. Sync checks completeness and references, rejects earlier timestamps, and keeps the last valid same-account copy after a failed response. Network status and last successful sync remain separate. **Settings → Sync Data** shows the sync result and provides **Sync Now**. Offline browsing cannot submit product or rate changes.

The sections below describe the deployed v1 diary and remain applicable to that release.

## On a shop phone

Sign in while online and open the diary. Wait for **Last sync** and **Ready offline** before relying on offline access. With the app open in a secure browser, use **Install app** in Chrome or **Add to Home Screen** in Safari. Open the installed app once online, finish the first sync there, then try it in airplane mode.

Search, categories and product details use the saved catalogue. Rates show their last sync time. A saved rate can be out of date. Add, edit, archive, bulk entry and admin screens require a connection. On reconnection the app checks access and refreshes automatically. Use **Sync now** when checking a just-entered rate on another phone.

## How it works

- The browser requests one RLS-protected PostgreSQL snapshot. Its counts and record links are checked before the browser commits it. The response uses private no-store headers.
- IndexedDB stores one complete snapshot per browser profile and origin under an opaque shop and account scope. A database transaction replaces the snapshot only after successful validation. A shared lease keeps tabs from downloading over each other. Newer saves and account changes invalidate old results.
- The foreground diary checks when opened, on reconnect, after online saves and about every five minutes while active. Each phone downloads its own copy. Transport errors and incomplete responses leave the last good snapshot available.
- The service worker caches an allowlist of public HTML, CSS, JavaScript, the logo and install assets. It serves the shell for offline navigation. It keeps authenticated responses, edits and API responses out of Cache Storage.
- Names and aliases are normalized and indexed in memory after loading. Local search ranks names and synonyms before typo matches. Product lists display the first 40 matches and have a Show more action.

## Local access policy

Offline viewing requires a successful authenticated sync within the previous 72 hours on that same browser profile and origin. An online permission denial removes the saved catalogue. A disconnected phone cannot learn about remote account or permission changes before it reconnects or its local access period ends. Explicit sign-out and the next sign-in attempt clear the saved catalogue across tabs. An offline sign-out clears it immediately and sends the server sign-out when the shell next reconnects.

The device's browser and OS protect IndexedDB. It has no app-level encryption or separate offline password. Keep shop phones locked, avoid shared browser profiles and sign out before handing a phone to another person. Clearing site data or browser eviction requires another authenticated sync. Keep the device clock correct.

## Desktop testing

From the repository root with Node.js 24 and the existing ignored Supabase environment:

```sh
npm run build
npm start -- --hostname 127.0.0.1
```

Open [http://localhost:3000](http://localhost:3000), sign in and wait for **Last sync**. Chromium treats localhost as a secure context. [Service worker platform requirements](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API) In DevTools, use **Application → Service Workers** to verify the worker is active. Set **Network → Offline** and reload the diary. Browse and search, return online, then check that a verified online edit appears after syncing. Use a disposable database for experimental edits.

## Real-phone testing without public hosting

Ordinary HTTP on a Mac's Wi-Fi IP can test the online pages. Offline reopening and installation need a secure context, which means trusted HTTPS at that address.

1. Put the Mac and phone on the same trusted Wi-Fi. On the Mac find the IP address with `ipconfig getifaddr en0`. If it is empty, read the address in **System Settings → Wi-Fi → Details → TCP/IP**.
2. Use an existing development CA trusted by the phone. If you use `mkcert` as a local test tool, run `mkcert -install` once on the Mac, then run the following using the actual Wi-Fi address.

```sh
LAN_IP="$(ipconfig getifaddr en0)"
TLS_DIR="$(mktemp -d)"
mkcert -cert-file "$TLS_DIR/phone.pem" -key-file "$TLS_DIR/phone-key.pem" "$LAN_IP"
openssl x509 -in "$(mkcert -CAROOT)/rootCA.pem" -outform der -out "$TLS_DIR/test-root.cer"
npm run dev -- --hostname "$LAN_IP" --experimental-https \
  --experimental-https-cert "$TLS_DIR/phone.pem" --experimental-https-key "$TLS_DIR/phone-key.pem"
```

3. Transfer only the public `test-root.cer` to the trusted test phone and install it as a trusted CA. iOS requires enabling full trust for the installed root in **Settings → General → About → Certificate Trust Settings**. On Android use the system credential settings to install a CA certificate. The server private key and CA private key stay on the Mac. [Apple certificate trust instructions](https://support.apple.com/en-us/102390)
4. Open `https://<Mac-Wi-Fi-IP>:3000` without a certificate warning, install the app and sign in from the installed app. Wait until **Last sync** and **Ready offline** appear. Close it, turn on airplane mode and reopen it. Search, view a variant and verify editing is unavailable. Reconnect, edit a verified test entry on one device, and check the rate on the other after sync. Check sign-out removes the saved view.
5. Stop the server with Control+C when done. Remove the trusted test CA from the phone after testing. Keep the server on the trusted local network.
