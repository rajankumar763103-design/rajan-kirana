# Deployment

Vercel is the proposed host for the Next.js PWA. Supabase will provide PostgreSQL and Auth. Phase 00 publishes documentation to GitHub. Application deployment belongs to a later approved phase.

## Future release checks

1. Confirm the target environment and the intended access policy for catalogue content and prices.
2. Configure the required environment variables in hosting settings. Keep privileged keys server-side.
3. Review migrations and access policies before applying them to the target database. Use an isolated data environment for previews.
4. Verify owner sign-in, session handling, protected writes, browse, search and file exchange on an approved preview.
5. Verify mobile navigation, PWA installation and handling of sensitive responses by the service worker.
6. Record the released commit and migration state. Confirm the recovery plan before production changes.
