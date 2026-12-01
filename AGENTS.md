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

## Scope

Version 1 covers the catalogue and price management. Billing, inventory tracking, GST, khata and e-commerce are outside this scope. Phase 00 covers documentation and Git setup. Application dependencies, application code, database provisioning, licensing and deployment are deferred.
