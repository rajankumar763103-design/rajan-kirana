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

Phase 01 will record the supported Node.js version, package manager, install commands and local checks when the scaffold exists. Add environment variable names and setup steps when the corresponding integration is implemented. Document placeholders only and keep actual values in local or hosting environment settings.
