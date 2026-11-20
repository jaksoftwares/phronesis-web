# Phronesis Homeschool — Web

Web client for **Phronesis Homeschool**, a national online homeschool for Kenyan CBC learners (Grades 7–12), guardians, verified teachers, exam-paper buyers and Phronesis staff. Built with Next.js 16 (App Router), React 19, TypeScript and Tailwind CSS v4. The API lives in the `phronesis-platform` repository.

> **Rebuild in progress.** The web app is being rebuilt module by module following the master [implementation plan](../phronesis-platform/docs/plan/implementation-plan.md) (`phronesis-platform/docs/plan/implementation-plan.md`). The previous app is tagged `legacy-v0` and kept in [`legacy/`](legacy/) **for reference only**. It is excluded from the build and never deployed. The app routes only finished screens, so a fresh checkout currently serves just the 404 page.

## Documentation

- [docs/README.md](docs/README.md): index of frontend documents and links to the master plan, architecture and decisions.
- [Brand & design system](docs/design-system/brand-and-design-system.md): the new crimson-and-gold identity, tokens, typography and components.
- [Frontend reorganisation map](docs/plan/frontend-reorganization-map.md): where each legacy page goes and in which phase.

## Run locally

Requires Node.js 22 or newer.

```bash
npm install
npm run dev          # http://localhost:3000
npm run build        # production build
npm run lint         # ESLint
npx tsc --noEmit     # type-check
```

## Branches

`dev` → `test` → `main`. Work happens on local branches; the repository owner merges and pushes `dev`, `test` and `main`. `test` deploys to staging and `main` to production.

## Release discipline

The app never shows unfinished work: no "coming soon" pages, placeholder pages, mock data or disabled menu items for unbuilt features. Unreleased modules are hidden behind server-side feature flags.
