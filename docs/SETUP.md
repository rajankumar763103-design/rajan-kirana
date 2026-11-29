# Setup

## Phase 00

Contributors need Git and a text editor to work on the documentation. GitHub CLI is used for repository administration. Check the active account before any owner-side remote operation.

```sh
git --version
gh --version
gh api --hostname github.com user --jq .login
git var GIT_AUTHOR_IDENT
git status --short --branch
```

For repository administration the expected login is `rajankumar763103-design`. Check the commit identity separately from authentication. Use an appropriate public commit identity, such as the GitHub noreply email shown in account settings. Keep local data, secrets and shop spreadsheets outside tracked paths.

## Application setup

Use Node.js 24 with npm. If you use nvm, run `nvm install` and `nvm use` from the repository root to select the version line in `.nvmrc`. Install from `package-lock.json` and start the development server.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The terminal prints the actual port if 3000 is already in use.

| Path | Purpose |
| --- | --- |
| `app/layout.tsx` | Document shell and site metadata |
| `app/page.tsx` | Shop homepage at `/` |
| `app/globals.css` | Tailwind entry point and shared styles |
| `docs/` | Project documentation |

Run `npm run format` to format the application and root configuration. Run `npm run format:check`, `npm run lint`, `npm run typecheck` and `npm run build` to validate changes. `npm start` serves a successful production build locally.

## Environment variables

The fictional catalogue runs without environment variables. Staff sign-in uses the project URL and publishable key in `.env.local`. The [Supabase setup guide](SUPABASE_SETUP.md) explains the values and the hosted checkpoint. Next.js loads `.env.local` from the repository root. Keep the real values out of Git and list placeholders in `.env.example`.
