# Contributing

1. `npm ci`, then `npx playwright install chromium`.
2. Read AGENTS.md and ARCHITECTURE.md.
3. Add or change an item. Give it sample defaults, a doc comment, keyboard support and a reduced motion path.
4. `npm run verify`. Visual changes: `npm run test:visual -- --update-snapshots` and review the images.
5. Add a line to CHANGELOG.md and bump the version in package.json (semver: new items are minor, changed props are major).
6. Use conventional commit messages (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).

Do not contribute code copied from paid or incompatibly licensed libraries.
