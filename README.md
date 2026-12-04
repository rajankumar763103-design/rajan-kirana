# Rajan Kirana

Rajan Kirana is a wholesale and retail kirana shop on Main Road, Bhupatti Chowk, Madhubani, Bihar, India. The shop currently works on pen and paper. This project will gradually digitise its product catalogue and purchase-rate diary.

For the next development stage, see the [myDiary requirements](docs/MYDIARY_SPEC.md) and [implementation plan](docs/MYDIARY_IMPLEMENTATION_PLAN.md). The myDiary requirements take precedence where they conflict with the earlier product requirements below.

## Version 1

- Browse colourful categories and search as you type using Hinglish, Hindi, brand names and local spellings.
- Record what the shop paid for each variant using a direct amount or MRP and discount. See per-unit cost and the previous rate.
- Add, edit and archive products. Count products and variants separately.
- Manage categories and optional subcategories directly in the app.
- Owner and admin can download the active catalogue or add new records with a checked CSV. Keep a private database backup for history.
- Use persistent private sign-in. Active staff can enter rates, while owner and admin manage settings and archive records.
- Reopen the installable diary offline after an authenticated sync and look up saved rates locally. Use an internet connection for edits.

Phase 01 adds a responsive homepage and the application foundation. Phase 02 prepares the initial catalogue privately and defines a reusable CSV format. Phase 03 adds the branded catalogue and multilingual search using fictional data. Phase 03.1 simplifies the screens and adds a saved English or Hindi display preference. Phase 04.1 adds the versioned database foundation. Phase 05 connects the authenticated catalogue to Supabase and adds product management. Phase 06 makes the register easier to use on phones and adds quick and category price editing. Phase 07 repurposes the mobile register for purchase rates. Phase 08 adds local search, offline viewing and automatic sync. Phase 09 adds private backup, recovery and release preparation. Unknown sizes, quantities and rates stay empty. Billing, inventory tracking, GST, khata and e-commerce are outside Version 1.

## Run locally

Use Node.js 24 and npm. From the repository root, install the locked dependencies and start the development server.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Catalogue browsing and management require an active shop membership and the [Supabase setup](docs/SUPABASE_SETUP.md). See [the mobile walkthrough](docs/CATALOGUE_UI.md#try-it-locally) for phone access over a trusted Wi-Fi network and [Setup](docs/SETUP.md) for validation commands.

## Project documentation

| Document | Contents |
| --- | --- |
| [Project specification](docs/PROJECT_SPEC.md) | Scope, workflows and initial categories |
| [Offline diary](docs/OFFLINE_DIARY.md) | Local access policy, sync and secure phone testing |
| [Architecture](docs/ARCHITECTURE.md) | Proposed stack, access and search |
| [Catalogue UI guide](docs/CATALOGUE_UI.md) | How browsing, search and the code fit together |
| [Database](docs/DATABASE.md) | Migrations, sale units, prices, permissions and validation |
| [Supabase setup](docs/SUPABASE_SETUP.md) | Staff sign-in, hosted migration checkpoint and owner account setup |
| [Catalogue CSV format](catalogue/README.md) | Import columns, examples, price rules and validation |
| [Design system](docs/DESIGN_SYSTEM.md) | Mobile layouts, forms and accessibility |
| [Roadmap](docs/ROADMAP.md) | Phases and completion criteria |
| [Progress](docs/PROGRESS.md) | Current status and next task |
| [Decisions](docs/DECISIONS.md) | Agreed decisions and open questions |
| [Setup](docs/SETUP.md) | Workspace and local setup |
| [Deployment](docs/DEPLOYMENT.md) | Commercial hosting decision, release and rollback |
| [Backup](docs/BACKUP.md) | Checked CSV and full database recovery |
| [Owner guide](docs/OWNER_GUIDE.md) | Hindi/Hinglish daily operation and help |
| [Release review](docs/RELEASE_REVIEW.md) | Security evidence, restore drill and launch gates |
| [Testing](docs/TESTING.md) | Validation and acceptance checks |
| [Development rules](AGENTS.md) | Rules for each task |
| [Changelog](CHANGELOG.md) | Project history |
