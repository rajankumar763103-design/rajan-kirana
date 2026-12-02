# Development rules

1. Read the project documentation before every task. Start with `README.md` and `docs/PROGRESS.md`, then review the specification and the documents relevant to the task.
2. Develop incrementally, one task at a time.
3. Avoid unnecessary complexity and unrelated changes.
4. Never fabricate business data. Leave unknown prices and sizes empty. Use only actual product data provided by the owner for catalogue records.
5. Keep actual shop data, personal information and credentials private. Keep real import and export files outside the public repository.
6. Run relevant tests and validation after implementation.
7. Update documentation and progress after each task.
8. Maintain meaningful Git commits.
9. Never perform destructive operations or force-push without approval.
10. Never proceed to the next phase automatically. Wait for the owner's instruction.

## Working principles

- Put quality and correctness first. Check the actual user flow, permissions and failure paths.
- Keep the design simple and the mobile interface easy to use.
- Preserve source evidence. Enter only verified business information and leave unknown values empty.
- Prefer free infrastructure and ask before adding a paid service.
- Deliver meaningful milestones with focused tests, a progress update and clear commits.
- Use tokens efficiently. Read what matters, reuse evidence and avoid redundant work.

## Shop register rules

- Keep a product’s variants, approved prices and history intact when changing the register or its schema.
- Keep purchase rates separate from verified MRPs and legacy selling rates. Preserve unknown quantities as blanks and distinguish a blank rate from zero. Use the actual quantity received.
- Test rate lookup, exact calculations, genuine rate history and saved feedback at narrow phone widths. Use fictional records in an isolated database for write tests.
- Store private snapshots only in account-scoped IndexedDB. Cache only the public app shell and require online authorization for writes.
- Keep full dumps and exports private. Require a file preview and append-only, atomic CSV imports with duplicate checks.
- Verify the linked database and migration list before a hosted schema change. Compare the existing catalogue and history before and after it.

## Scope

Version 1 covers the private catalogue and purchase-rate diary. Active shop staff can add and edit. Archive and settings require owner or admin access. Billing, inventory tracking, GST, khata and e-commerce are outside this scope. Phase 00 covers documentation and Git setup. Application dependencies, application code, database provisioning, licensing and deployment are deferred.
