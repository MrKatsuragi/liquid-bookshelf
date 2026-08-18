# Releasing Liquid Bookshelf

Every public release must ship these six artifacts together:

1. Canonical application version and display version
2. What's New/update splash content
3. `CHANGELOG.md` entry
4. Production deployment
5. Git tag
6. GitHub Release

## Checklist

1. Identify the approved Preview commit and confirm the branch is clean.
2. Choose the version and update the canonical release metadata.
3. Update the What's New splash in all supported languages.
4. Add an accurate `CHANGELOG.md` entry.
5. Update README/current release and Known Issues/Roadmap only when needed.
6. Run lint, build, search tests, and the deterministic regression suite.
7. Review the diff for secrets, unrelated files, and unapproved schema or Storage changes.
8. Merge the approved branch into `main` without force-pushing and push `main` normally.
9. Deploy that exact `main` commit to Vercel Production and wait for `READY`.
10. Smoke-test the production URL and custom domains.
11. Create and push the matching Git tag without moving previous tags.
12. Create the matching GitHub Release with `gh` and verify it is published, not a draft, and not a prerelease.

A release is not complete until all six artifacts are present. If an external
service is unavailable, stop at that step or explicitly report the missing
artifact instead of claiming the release is complete.
