## Summary

<!-- Describe what this pull request changes and why. -->

## Related Issue

<!-- Link any related issue, e.g. Closes #123 -->

## Type of Change

- [ ] Bug fix (non-breaking change fixing an issue)
- [ ] New feature (non-breaking change adding functionality)
- [ ] Refactor / chore (code cleanup, tooling, or internal improvement)
- [ ] Documentation update
- [ ] Tests / CI update

## Testing & Verification

Please verify all checks locally before requesting review (see [CONTRIBUTING.md](../CONTRIBUTING.md)):

- [ ] `npm test --prefix server` passes cleanly (against isolated `eventdb_test` / `MONGO_URI_TEST`)
- [ ] `npm test --prefix client` passes cleanly
- [ ] `npm run lint --prefix client` passes with 0 errors and 0 warnings
- [ ] `npm run build --prefix client` succeeds cleanly
- [ ] Verified Light & Dark theme UI parity using custom primitives in `client/src/ui/` (no native `<select>`, `<input type="date">`, `title="..."`, or `window.alert`/`confirm`/`prompt`)
- [ ] Verified clean path-based URLs via `client/src/utils/routeUtils.js` (no `?`, `#`, or `=` query parameters for internal UI state)
