# Legacy web app (reference only)

This folder holds the frontend as it was before the 2026-11-20 rebuild (Git tag `legacy-v0`, commit `fc6ffd9`), plus the retired brand-asset generator script.

- It is excluded from TypeScript, ESLint, Tailwind scanning and the Next.js build, and is never deployed. Do not patch it.
- Its known defects are documented in the audit (`phronesis-platform/docs/audit/2026-11-20-platform-audit.md`).
- Each page's destination and rebuild phase is listed in the [frontend reorganisation map](../docs/plan/frontend-reorganization-map.md). When a module is rebuilt, its legacy pages and components are deleted from this folder in the same pull request.
- When every module has been rebuilt, this folder is removed. The history remains available through the `legacy-v0` tag.
