# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

Read the repository's root `AGENTS.md` first: its rules apply here. From the repository root:

```bash
pnpm dev         # Start development server
pnpm build       # TypeScript check + Vite build
pnpm lint        # ESLint (app, packages, modules, e2e)
pnpm e2e         # Playwright + axe against the production build (run pnpm build first)
```

## Architecture

This is the platform's web app (React + TypeScript + Vite). Tools live in `../../modules/*` and are registered in `src/lib/site.ts`. It uses:

- **TanStack Router** - File-based routing with auto code splitting. Routes live in `src/routes/`, and `src/routeTree.gen.ts` is auto-generated.
- **TanStack Query** - Data fetching/caching via QueryClientProvider in main.tsx
- **Tailwind CSS v4** - Configured via `@tailwindcss/vite` plugin
- **UI components** - shared form and layout helpers come from `@platform/ui`; only `dialog` and `sonner` remain in `src/components/ui/`. Add a shadcn/ui component only when a page uses it
- **i18n** - user-facing shell strings go through `useT()` from `src/i18n`; add the key to `en.ts` first (te/hi fall back to English, and `catalogues.test.ts` checks placeholders)
- **Storage** - personal data is saved only after an opt-in (`useOptInStorage`, or `packages/storage` for the careers workspace)

### Key Files

- `src/main.tsx` - App entry: sets up router, query client, theme provider, and toaster
- `src/routes/__root.tsx` - Root layout wrapping all routes
- `src/lib/utils.ts` - `cn()` helper for merging Tailwind classes
- `src/lib/site.ts` - Brand and combined tool registry
- `src/lib/workspace-storage.ts` - Opt-in persistence of the careers workspace
- `src/routes/settings.tsx` - Language, country, backup, restore, delete
- `vite.config.ts` - Injects the brand name and, in production builds, the Content Security Policy

### Path Alias

Use `@/` to import from `src/`:
```tsx
import { Dialog } from "@/components/ui/dialog";
```

### Routing

Create routes by adding files to `src/routes/`. The TanStack Router plugin auto-generates the route tree on save.

```tsx
// src/routes/about.tsx → /about
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/about")({
  component: About,
});

function About() {
  return <div>About page</div>;
}
```

```tsx
// src/routes/users/$userId.tsx → /users/:userId
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/users/$userId")({
  component: UserDetail,
});

function UserDetail() {
  const { userId } = Route.useParams();
  return <div>User {userId}</div>;
}
```
