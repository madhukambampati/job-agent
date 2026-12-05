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
| @axe-core/playwright | 4.14.1 | MPL-2.0 | `tests/e2e` | No (dev only) | MPL-2.0 is file-level copyleft and applies only if we modify and distribute axe's own files. We do neither: it is used unmodified, in tests |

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

Removing them took the web app from 134 known vulnerabilities at baseline to 0.

## Existing runtime dependencies of the web app (kept)
All MIT except where noted:
- React 19, TanStack Router and Query, Radix UI primitives, Tailwind CSS 4, framer-motion, sonner, cmdk, vaul, date-fns, recharts, react-hook-form, embla-carousel, input-otp, next-themes, react-day-picker, react-resizable-panels, react-icons, clsx, tailwind-merge.
- class-variance-authority: Apache-2.0.
- lucide-react: ISC.
- mammoth: BSD-2-Clause. It reads .docx résumés and loads lazily.
- pdfjs-dist: Apache-2.0. It reads PDF résumés and loads lazily.

Several shadcn/ui components that the app does not import are still installed (e.g. carousel, OTP input, charts). Trimming them is tracked as a Phase 1 clean-up item. They do not reach the bundle unless imported.

## `tools/job-agent-local`
This is a local Node tool and is never shipped to browsers. Its dependencies are unchanged from the baseline audit (see `PHASE0_AUDIT.md`).
