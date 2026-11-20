# Phronesis Homeschool — Web

Web client for **Phronesis Homeschool**, a national online homeschool for Kenyan CBC learners (Grades 7–12), guardians, verified teachers, exam-paper buyers and Phronesis staff. Built with Next.js 16 (App Router), React 19, TypeScript and Tailwind CSS v4. The API lives in the `phronesis-platform` repository.

> **Rebuild in progress.** The web app is being rebuilt module by module following the master [implementation plan](../phronesis-platform/docs/plan/implementation-plan.md) (`phronesis-platform/docs/plan/implementation-plan.md`). The previous app is tagged `legacy-v0` and kept in [`legacy/`](legacy/) **for reference only**. It is excluded from the build and never deployed. The app routes only finished screens, so a fresh checkout currently serves just the 404 page.

## Documentation

- [docs/README.md](docs/README.md): index of frontend documents and links to the master plan, architecture and decisions.
- [Brand & design system](docs/design-system/brand-and-design-system.md): the new crimson-and-gold identity, tokens, typography and components.
- [Frontend reorganisation map](docs/plan/frontend-reorganization-map.md): where each legacy page goes and in which phase.

## Run locally

Requires Node.js 24 (LTS) and the API running locally (see `phronesis-platform/docs/runbooks/local-setup.md`).

```bash
npm install
npm run dev              # http://localhost:3000 (API_ORIGIN defaults to http://localhost:5145)
npm run storybook        # design-system catalogue on http://localhost:6006 (never deployed)
```

| Check | Command |
|---|---|
| Lint (zero warnings) | `npm run lint` |
| Types | `npm run typecheck` |
| Formatting | `npm run format:check` |
| Unit and component tests (incl. axe, token contrast) | `npm test` |
| Smoke tests on the production build | `npm run build && npm run e2e` |
| Catalogue accessibility, light and dark | `npm run storybook:build && npm run test:catalogue` |
| Release hygiene | `npm run hygiene` |
| API client up to date with the backend contract | `npm run api:check` (regenerate: `npm run api:generate`) |

A pre-commit hook (Husky + lint-staged) lints and formats staged files.

**Windows:** run Vitest and Storybook from a shell whose path starts with an upper-case drive letter (PowerShell `C:\...`). A lower-case `c:\` working directory makes them load modules twice ("failed to find the current suite").

## Structure

| Path | Contents |
|---|---|
| `src/app` | Routes (only finished screens), root layout, 404 and error pages |
| `src/proxy.ts` | Per-request nonce-based CSP and security headers |
| `src/components/ui` | Design-system components (Radix-based, token-styled) and the Storybook catalogue |
| `src/components/layout` | Public shell, signed-in app shell (learner, family, teacher, staff, account) |
| `src/features/<module>` | Feature code, added as each module is built |
| `src/lib/api` | Generated typed client (`schema.d.ts`, do not edit), query client, ProblemDetails errors, form error mapping |
| `src/lib/session` | In-memory access token, permissions, surface guards |
| `src/styles/tokens.css` | Brand tokens (light and dark) |

## Branches

`dev` → `test` → `main`. Work happens on local branches; the repository owner merges and pushes `dev`, `test` and `main`. `test` deploys to staging and `main` to production.

## Release discipline

The app never shows unfinished work: no "coming soon" pages, placeholder pages, mock data or disabled menu items for unbuilt features. Unreleased modules are hidden behind server-side feature flags.
