# Rajan Kirana

Rajan Kirana is a wholesale and retail kirana shop on Main Road, Bhupatti Chowk, Madhubani, Bihar, India. The shop currently works on pen and paper. This project will gradually digitise its product catalogue and price management.

## Version 1

- Browse by category and search by English, Hindi, brand and local names.
- Manage products, pack variants, selling-unit conversions and separate MRP, retail and wholesale prices for each selling unit.
- Add, edit and archive products. Count products and variants separately.
- Manage categories and optional subcategories directly in the app.
- Sign in securely with configurable staff access, review price changes and support future Excel or CSV import, export and backup.
- Use a mobile-first website and PWA designed for thousands of products.

Phase 01 adds a responsive homepage and the application foundation. Phase 02 prepares the initial catalogue privately and defines a reusable CSV format. Phase 03 adds the branded catalogue and multilingual search using fictional data. Phase 03.1 simplifies the screens and adds a saved English or Hindi display preference. Phase 04.1 adds the versioned database foundation. Phase 05 connects the authenticated catalogue to Supabase and adds product management. Unknown sizes and prices stay empty. Billing, inventory tracking, GST, khata and e-commerce are outside Version 1.

## Run locally

Use Node.js 24 and npm. From the repository root, install the locked dependencies and start the development server.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Catalogue browsing and management require an active shop membership and the [Supabase setup](docs/SUPABASE_SETUP.md). See [Setup](docs/SETUP.md) for the folder structure, formatting and validation commands.

## Project documentation

| Document | Contents |
| --- | --- |
| [Project specification](docs/PROJECT_SPEC.md) | Scope, workflows and initial categories |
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
| [Deployment](docs/DEPLOYMENT.md) | Future hosting and release checks |
| [Testing](docs/TESTING.md) | Validation and acceptance checks |
| [Development rules](AGENTS.md) | Rules for each task |
| [Changelog](CHANGELOG.md) | Project history |
