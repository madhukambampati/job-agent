# Dependency licences

Each significant dependency is checked before it is adopted. The checks cover:
- The licence: does it allow commercial use and redistribution?
- Known vulnerabilities (`pnpm audit`).
- Bundle impact.
- Maintenance.
- Browser support.

The versions below are the ones installed on 2026-12-05. `pnpm audit` reported **no known vulnerabilities** across all workspace dependencies on that date.

## Added in Phase 1
| Package | Version | Licence | Where | Shipped to browsers | Notes |
|---|---|---|---|---|---|
| micromark | 4.0.3 | MIT | `modules/everyday-tools` | Yes, only in the Markdown Editor chunk | CommonMark-compliant. Raw HTML and dangerous protocols are off by default (D-010) |
| micromark-extension-gfm | 3.0.0 | MIT | `modules/everyday-tools` | Yes, same chunk | Tables, task lists, strikethrough, autolinks, footnotes |
| @playwright/test | 1.63.0 | Apache-2.0 | `tests/e2e` | No (dev only) | Pinned to match the Chromium build installed in CI and this environment |
| @axe-core/playwright | 4.14.1 | MPL-2.0 | `tests/e2e` | No (dev only) | MPL-2.0 is file-level copyleft and applies only if we modify and distribute axe's own files. We do neither: it is used unmodified, in tests. Its `playwright-core` peer resolves to 1.65.2 (shared with `tools/job-agent-local`); it is imported for types only |
| fake-indexeddb | 6.2.9 | Apache-2.0 | `packages/storage` | No (dev only) | In-memory IndexedDB for unit tests |
| @fontsource-variable/noto-sans-telugu | 5.3.0 | OFL-1.1 (font), MIT (package) | `apps/web` | Yes, font files only, downloaded only on Telugu pages | SIL Open Font License allows bundling and redistribution; fonts are not sold on their own |
| @fontsource-variable/noto-sans-devanagari | 5.3.0 | OFL-1.1 (font), MIT (package) | `apps/web` | Yes, font files only, downloaded only on Hindi pages | Same as above |
| vitest (in `apps/web`) | 5.x | MIT | `apps/web` | No (dev only) | Catalogue tests |

## Removed in Phase 1
The following were removed from the web app:
- convex, @convex-dev/better-auth, better-auth, @better-auth/api-key
- stripe
- @libsql/client, kysely
- remotion, @remotion/bundler
- playwright (runtime copy)
- react-router-dom
- zod
- the Babel dev dependencies and the dependency `overrides` block
- in the clean-up at the end of Phase 1, with the 44 shadcn/ui components that used them: all Radix primitives except `@radix-ui/react-dialog`, @radix-ui/react-slot, recharts, cmdk, vaul, date-fns, react-hook-form, @hookform/resolvers, embla-carousel-react, input-otp, next-themes, react-day-picker, react-resizable-panels, react-icons, class-variance-authority, @tanstack/react-router-devtools

Removing them took the web app from 134 known vulnerabilities at baseline to 0.

## Existing runtime dependencies of the web app (kept)
All MIT except where noted:
- React 19, TanStack Router and Query, @radix-ui/react-dialog, Tailwind CSS 4 (with tailwindcss-animate and tw-animate-css), framer-motion, sonner, clsx, tailwind-merge.
- lucide-react: ISC.
- mammoth: BSD-2-Clause. It reads .docx résumés and loads lazily.
- pdfjs-dist: Apache-2.0. It reads PDF résumés and loads lazily.


## `tools/job-agent-local`
This is a local Node tool and is never shipped to browsers. Its dependencies are unchanged from the baseline audit (see `PHASE0_AUDIT.md`).
