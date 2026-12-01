# Supabase connection and staff sign-in

Phase 04.2 uses the existing Supabase project for staff authentication. The bilingual catalogue uses hosted shop data for signed-in active members. Follow the owner checkpoint before enabling shop access with hosted accounts.

## How the app connects

Next.js reads the project URL and publishable key from the ignored `.env.local` file. The `NEXT_PUBLIC_` prefix allows Next.js to use these values in browser code. The publishable key identifies the application to Supabase. The sign-in session and database policies determine what each user can see or change. Copy the placeholders in `.env.example` when setting up a new checkout, and restart the development server after changing values. Keep the database password, personal access tokens and Supabase secret keys outside application configuration. [Supabase API keys](https://supabase.com/docs/guides/api/api-keys)

The [browser client](../app/_supabase/browser.ts) is reusable from Client Components. The [server client](../app/_supabase/server.ts) is created for each request and reads the request's cookies. The sign-in form uses a [Server Action](../app/_supabase/actions.ts) to check credentials with Supabase. The browser receives session cookies containing access and refresh tokens. The Next.js [proxy](../proxy.ts) refreshes those tokens on sign-in and staff routes and forwards cookie updates to the current request and browser. Responses for those routes are private and uncached. [Supabase SSR guidance](https://supabase.com/docs/guides/auth/server-side/creating-a-client)

The [staff page](../app/staff/page.tsx) checks the verified session and reads the user's active membership through the Data API. An account can sign in and still lack shop access. The membership row determines whether the user is an owner, admin or staff member. Row Level Security enforces the same access model at the database, including for requests that do not use this website. The shop UI has a sign-in form and sign-out button. Use the existing roles for the owner’s phone, the dedicated shared shop phone and the maintainer’s phone. Give the shared shop account only the permissions it needs. Persist sessions on those devices and use the active session for routine catalogue and price edits. Provision accounts through the dashboard and keep public registration and anonymous Auth sign-ins disabled. [Supabase Auth configuration](https://supabase.com/docs/guides/auth/general-configuration)

## Owner checkpoint

### 1. Close public account creation

1. Open the existing **Rajan Kirana → rajan-kirana** project in the Supabase Dashboard. Confirm the project reference matches the subdomain in your `.env.local` URL.
2. Open **Authentication → Sign In / Providers** and find the **User Signups** settings. Turn off **Allow new users to sign up** and keep **Allow anonymous sign-ins** off. Leave the Email provider enabled. Save the settings. Check that the toggles retain those values after reload.
3. In the project's Data API settings, check that the exposed schemas do not include `private`. Leave automatic API grants disabled and automatic RLS enabled. The migrations define their own grants and policies.

### 2. Review and apply the migrations

From the Rajan Kirana repository, using Node.js 24, run the Supabase CLI v3 through `npx`. Initialise only if there is no `supabase/config.jsonc` or `supabase/config.toml`.

```sh
npx --yes supabase@3 init
npx --yes supabase@3 login
npx --yes supabase@3 link --project-ref YOUR_PROJECT_REF
npx --yes supabase@3 migration list --remote
npx --yes supabase@3 db push --dry-run --remote
```

Replace `YOUR_PROJECT_REF` with the reference confirmed in step 1. Complete CLI login yourself and enter the database password at the CLI prompt if requested. Use the database password created for the project. Keep login codes, tokens and passwords out of chat, Git and command arguments.

Check the target and expected pending files in the dry run. The only pending migrations for this empty project should be `20261129040100_catalogue_foundation.sql` and `20261129040200_initial_categories.sql`. If the target differs, the migration history is unexpected, or the schema already has conflicting tables, stop and review the output before applying. The first file sets up tables and access policies. The second adds the eight categories. [Supabase CLI hosted-project workflow](https://supabase.com/docs/guides/local-development/local-and-hosted-projects)

Stop after the dry run and review the target and pending files with the owner. Apply only after the owner explicitly approves the hosted change. Then run these commands and check that both migration versions are listed as applied.

```sh
npx --yes supabase@3 db push --remote
npx --yes supabase@3 migration list --remote
```

In the dashboard's **SQL Editor**, run the contents of [verify_initial_cloud.sql](../supabase/checks/verify_initial_cloud.sql). It reads the schema and checks RLS is on, grants are scoped, eight categories exist and the product and variant tables are empty. It does not write records. The separate fictional SQL suite is for disposable local databases only.

### 3. Create the first owner account

1. In **Authentication → Users**, choose **Add user → Create new user**. Use your own email and a strong password you store privately. If the dashboard offers **Auto Confirm User**, select it only for the verified email you control. Copy the new account UUID from the Users page.
2. In the same project's **SQL Editor**, replace the placeholder with that UUID and run:

   ```sql
   insert into public.shop_members (user_id, role)
   values ('YOUR_AUTH_USER_UUID', 'owner');
   ```

3. Run `npm run dev`. Open [http://localhost:3000/sign-in](http://localhost:3000/sign-in), sign in with that account and confirm **Signed in as Owner** in the staff area. Refresh, change the language and sign out. Open `/staff` in a private window and confirm it sends you to sign-in. Confirm both languages and search still work from the homepage.
4. Check an Auth account without active membership receives the access-denied message. Use a controlled account only if you need this verification. For regular shop use, provision staff accounts individually and assign only the required permissions.

Hosted login, token renewal, and post-migration Data API enforcement need to be verified with the approved environment after this checkpoint.
