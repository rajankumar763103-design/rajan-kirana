# Maintain myDiary

## Accounts and phones

Give each person their own account. Give staff the staff role and reserve owner or admin access for people who manage the shop. If a phone is lost or someone leaves, ask the maintainer to disable their shop access and revoke their sessions. A previously synced phone may still show its saved catalogue until it reconnects or the cache expires. [Account setup](SUPABASE_SETUP.md) · [Offline access](OFFLINE_DIARY.md)

For password recovery on the Free plan, confirm the person’s identity and registered email. Ask the maintainer to create a one-time recovery link. The account holder sets the new password on their own device. Keep the link private. [Assisted recovery steps](DEPLOYMENT.md#assisted-password-recovery-on-free)

## Back up and recover

Take a full encrypted backup weekly and before database changes. On the trusted Mac, run `python3 scripts/backup-encrypted-macos.py --require-mydiary` from the project folder. Enter the secrets only in Terminal. Wait for **Encrypted backup verified**. Keep an owner-only second copy of the image and its SHA-256 receipt on separate private storage, and verify both copies. Keep the password separate. CSV is useful for reviewing or moving catalogue rows. The full database backup also includes accounts, permissions and history. [Backup and restore instructions](BACKUP.md)

If changes start failing or data looks wrong, pause edits and tell the maintainer. Keep the legacy writer disabled. Take an encrypted incident backup and rehearse restoration in a separate database. Since myDiary has accepted writes, use a compatible read-only myDiary build or a forward fix. [Rollback checklist](MYDIARY_RELEASE_CHECKLIST.md#rollback-decision)

## Maintain the app

Use Node.js 24. Run `npm ci` and `npm run dev` for local development. Use `.env.example` for the environment keys and keep real credentials outside Git. Test writes against fictional data in an isolated project. Keep the original Netlify site and Supabase project. Review the release checklist and get owner approval before production changes. [Testing](TESTING.md) · [Deployment](DEPLOYMENT.md) · [Project rules](../AGENTS.md)
