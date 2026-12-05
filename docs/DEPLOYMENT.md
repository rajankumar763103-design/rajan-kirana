# Release and rollback

For the separately approved myDiary cutover, use the [myDiary production release checklist](MYDIARY_RELEASE_CHECKLIST.md). The instructions below describe the established legacy deployment and account recovery workflow.

## myDiary badge review

Netlify documents a project-wide **Powered by Netlify badge** toggle when the plan permits it. Visitors can use **Hide this badge** at no cost in their own browser. The latter affects only the current browser and origin. The project's entitlement was left unverified and its settings were left as-is. [Netlify badge help](https://docs.netlify.com/manage/projects/powered-by-netlify-badge/)

## Hosting decision

Start with **Netlify Free + the existing Supabase Free project**, after owner approval. Checked 2026-12-02. Netlify explicitly allows commercial projects on Free, supports Next.js App Router and server-side functions through its maintained OpenNext adapter, and includes automatic HTTPS. Its 300 monthly credits are shared by production deploys, compute, requests and bandwidth. On a Free account, exhausting the cap can pause projects until the cycle resets. Netlify's published plan guidance describes credit exhaustion as the pause condition. Serverless cold starts and provider terms can still affect availability. [Commercial eligibility](https://www.netlify.com/platform/) [Free credits and pause](https://www.netlify.com/pricing/personal-vs-free/) [Next.js adapter](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/) [HTTPS](https://docs.netlify.com/manage/domains/secure-domains-with-https/https-ssl/)

- Supabase Free lists 500 MB of database space and 5 GB of regular egress, with a potential project pause after about a week of low activity. Check usage after the first shop week. Repeated full snapshots consume bandwidth only when phones actually sync. If paused, the owner can check the dashboard and resume the project. The phones' authorized saved catalogues can bridge shorter outages. [Supabase pricing](https://supabase.com/pricing) [Project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
- Vercel Hobby is limited to personal, non-commercial use. Vercel Pro would require separate paid approval. [Vercel terms](https://vercel.com/legal/terms)
- Cloudflare Workers supports Next.js through OpenNext. The Free limits include 100,000 requests a day and 10 ms CPU per invocation, so SSR needs a separate platform test there. Netlify uses the existing app with less setup for this shop. [Cloudflare Next.js guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/) [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)

## Phase 10 launch order

1. On the owner’s Mac, run `python3 scripts/backup-encrypted-macos.py` from the workspace. Save its unique recovery passphrase in the owner’s password manager. Enter the existing Supabase database password when the local PostgreSQL prompt appears. The helper verifies the backup after reopening its encrypted image. Copy the verified image and checksum to a second private location. See [the encrypted backup procedure](BACKUP.md#encrypted-mac-backup).
2. Authorize Netlify CLI locally with `npx --yes netlify-cli@27.22.0 login`, then return to the release operator. Confirm the selected Netlify team is on Free before creating or linking a site. Prefer `rajan-kirana` and fall back to `rajankirana` only if the preferred name is unavailable. [Netlify CLI authorization](https://docs.netlify.com/cli/get-started/)
3. Verify the linked Supabase project and a fresh read-only snapshot. Apply the single reviewed additive migration only after confirming the encrypted backup, then compare counts and fingerprints. Push the fast-forward release to remote `main` after that safety gate and before enabling the first production build.
4. Use a clean Git checkout for any direct CLI deploy so the build contains the tracked, metadata-clean brand assets. In particular, the original PNG is local-only. Set the approved Netlify HTTPS origin and environment values as described below. On launch, record the actual site URL, deployment ID and Git revision, then run production checks before tagging `v1.0.0`.

## First production release, after approval

1. Take a private full database backup and check its checksum. Record the linked Supabase project and migration ledger. Compare remote `main` and the verified release branch with `git merge-base --is-ancestor origin/main origin/codex/phase-09-launch-readiness`. Review the GitHub diff and merge with history preserved before enabling production builds. The release branch includes all earlier milestones.
2. Use a clean checkout of the approved GitHub `main` commit, Node.js 24 and the committed `netlify.toml`. Link the checkout to the existing Netlify project. In environment settings for **Production**, set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and server-side `SHOP_APP_URL` to the exact final HTTPS origin. Both public environment variables use the existing project's publishable connection details. Keep any Supabase secret key, SMTP password and PostgreSQL login out of Netlify for this app. Set `AWS_LAMBDA_JS_RUNTIME=nodejs24.x` in the Netlify UI for Functions if needed to align the runtime with the build. [Netlify Functions configuration](https://docs.netlify.com/build/functions/configuration/)
3. In Supabase Auth, set **Site URL** to that same HTTPS origin. Add exactly `https://<production-host>/reset-password/new` to permitted redirect URLs. Keep public sign-up and anonymous sign-in disabled. Configure an owner-approved SMTP account if non-team emails require self-service recovery. Supabase's built-in mail is intended for limited testing and normally sends only to team addresses. [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
4. In **Authentication → Email Templates → Reset password**, use a reset link such as `<a href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}">Change password</a>`. Turn off SMTP link rewriting or tracking that consumes or removes the token. The app reads the token fragment on the phone and verifies it with Supabase when the recipient submits the new password. Test recovery with an approved staff address, sign in with the new password and verify the previous session can no longer renew. Keep authentication and mail settings private. [Supabase template variables](https://supabase.com/docs/guides/auth/auth-email-templates)
5. Confirm only expected migrations are pending and follow the linked database checkpoint before changes. Check the HTTPS app on a clean browser. Verify signed-out data access is denied, and test owner and staff roles, recovery email, CSV permissions, rates, archive/restore and cache headers. Use fictional data in a disposable environment for write tests. Keep preview environment variables away from live data.
6. Walk the owner through installation on the first phone. Confirm **Ready offline**, airplane-mode reopen, online sync, and cross-phone write visibility before installing on the other phones. Record the deployed commit, deployment ID, migration version and the private backup location. [Phone verification](OFFLINE_DIARY.md)

## Production access

The existing production address is [rajan-kirana.netlify.app](https://rajan-kirana.netlify.app). New Netlify Free projects can start with Netlify team login on all deployments. For this shop, the owner authorizes making the production entry page reachable while keeping previews private. The app then checks Supabase sign-in and active shop membership on protected pages and every private data request. Verify the signed-out redirect and anonymous API denial before sending the installation link to staff. [Netlify project visibility](https://docs.netlify.com/manage/security/secure-access-to-sites/project-visibility/)

## Publish the existing site

Use the same Netlify Free project for later releases. With the locked dependencies installed and the checkout linked to the site, build then upload the package.

```sh
netlify build --context production
netlify deploy --prod --no-build --dir .netlify/static --site rajan-kirana
```

The context belongs to the build command. The prebuilt upload takes public files from the adapter’s `.netlify/static` directory and packages the previously built server and edge functions. Keep Next.js’s internal build directory outside the public file upload. Verify the published deployment ID and test the HTTPS production address before recording the release. [Netlify CLI production deploys](https://docs.netlify.com/api-and-cli-guides/cli-guides/get-started-with-cli/)

On Netlify Free, save the three site variables with the **Production** context and the default **All scopes**. Confirm all three keys appear when you read back the site settings. The two `NEXT_PUBLIC_SUPABASE_*` values must be present at build time because Next.js compiles them into the package. The recovery origin, `SHOP_APP_URL`, must be available to the server function at runtime. Rebuild after changing these values. On the deployed app, check for both sign-in fields and verify that a signed-out snapshot request returns HTTP 401. HTTP 503 on that route calls for a configuration check. [Netlify scopes](https://docs.netlify.com/build/environment-variables/overview/#scopes) [Next.js build-time environment variables](https://nextjs.org/docs/app/guides/environment-variables)

## Assisted password recovery on Free

The production site URL and recovery redirect are configured. Supabase’s default mail provider restricts delivery to eligible project team addresses. It also rejected the custom reset template for this Free project. Staff can use assisted recovery through the owner and an authorized maintainer. [Supabase default mail limitations](https://supabase.com/docs/guides/auth/auth-smtp)

1. The owner confirms the account holder’s identity and registered shop email in person. The maintainer checks the existing Auth account and active shop membership.
2. On a trusted computer, the maintainer uses the Supabase Auth Admin API `generateLink` with `type: "recovery"`, the verified email and `options.redirectTo` set to the production origin followed by `/reset-password/new`. Use an authorized server-side secret key from the maintainer’s secure store. Keep the key out of the application, terminal history and shared logs. [Supabase generateLink reference](https://supabase.com/docs/reference/javascript/auth-admin-generatelink)
3. Open the production `/reset-password/new#token_hash=<hashed_token>` URL for the account holder on their trusted device. Use the one-time `data.properties.hashed_token` from the response. Keep the link private and use it immediately. The account holder chooses the new password and signs in again. The reset flow revokes refresh sessions after a successful password change. The account and its membership stay together.

Check this procedure with an isolated account first. Configure and test approved SMTP before offering automated staff reset emails.

## Rollback

Pause release or disable automatic publishing if an important check fails. In **Netlify → Deploys**, republish the known-good deployment for an app regression. Existing Phase 09 database changes are additive, so an app rollback keeps current rates and history. Preserve the recent database backup and error evidence. For a data incident, stop edits, recover into an isolated replacement first, verify counts and permissions, then switch the application only after approval. Do not restore over the live project. [Netlify deploy rollback](https://docs.netlify.com/deploy/manage-deploys/manage-a-deploy/)
