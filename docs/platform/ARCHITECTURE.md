# Architecture

## Principles
- Static files only. There is no application server, database or paid API.
- Personal data stays in the browser.
- Each tool is a module with its own tests and its own lazily loaded chunk.

## Layout
```
apps/web/                 React 19 + Vite 7 + TanStack Router (file routes, automatic code splitting)
  src/routes/             One file per page; a tool route is a thin wrapper: <ToolPage id> + the module's component
  src/lib/site.ts         Brand, combined tool registry, page titles
  src/i18n/               Message catalogues: en.ts (source), te.ts, hi.ts (drafts, unreviewed)
  src/routes/settings.tsx Language, country, what is stored, backup, restore, delete everything
  src/components/         CareerKit UI (moves to modules/career-kit in Phase 5)
packages/
  config/                 Brand from environment (VITE_BRAND_NAME): the product name is not hard-coded
  core/                   ToolEntry type, categories, registry validation, tool search
  ui/                     Shared UI and browser helpers: Field, Button, ToolHeader, Limitations,
                          downloadFile, readTextFile (size-limited), printElement, useOptInStorage, usePreference
  storage/                IndexedDB key-value store (memory fallback), encrypted backup/restore, clear all site data
  i18n/                   Locales, translator (fallback, plurals, interpolation), catalogue checker, React LocaleProvider
modules/
  everyday-tools/         Calculator, Regex Tester, Markdown Editor (engine.ts + component per tool)
  file-center/            Invoice Generator
tools/job-agent-local/    Optional local Node CLI (user's own API key); never part of the hosted site
tests/e2e/                Playwright + axe, desktop and mobile Chromium, against the production build
```

## Module contract
Each tool has three parts:
- **`engine.ts`:** pure functions with no DOM access. Unit tested with Vitest.
- **A React component:** the default export, loaded lazily by the route.
- **A `ToolEntry`** in the module's `tools` array. It records:
  - category, route and keywords;
  - input and output formats;
  - processing location and privacy class;
  - offline support, browser requirements and dependencies;
  - known limitations and status.

A new tool needs only:
1. a module export;
2. a route file;
3. a registry entry;
4. its tests.

## Data and privacy
- **Personal data** (invoice business details, Markdown drafts) is written to storage only through `useOptInStorage`. It writes only while the user's opt-in is on, and deletes the key when the opt-in is turned off (D-014).
- **Preferences** that are not personal (angle unit, layout) use `usePreference`.
- **Careers workspace** (résumé, drafts, tracker) is held in memory and saved to IndexedDB only while the user's "Remember" option is on (D-017, D-018).
- **Backups:** `/settings` exports one JSON file with all site data, encrypted with a passphrase by default (D-019), and restores it after full validation.
- **Clearing data:** the footer's "Clear all site data" and the settings page remove localStorage, sessionStorage and the IndexedDB database.
- **Untrusted input:**
  - File reads are size-limited.
  - Image files are identified by signature, not extension, and SVG is refused.
  - Imported JSON is validated and sanitised field by field.
  - CSV cells that start with `= + - @` (and tab or CR) are prefixed so spreadsheets do not run them as formulas.
- **Markdown** is rendered with raw HTML disabled (D-010). Remote images are replaced by a placeholder until the user allows them.
- **Regular expressions** run in a Web Worker with a timeout (D-013).

## Security
- **Production builds** get a CSP `<meta>` tag (D-011): `default-src 'self'`, `script-src 'self'`, `connect-src 'self'`, `object-src 'none'`, `form-action 'none'`, plus `img-src` for data/blob/https (images the user chose to load).
- **Referrer:** the page sets `no-referrer`.
- **E2E guard:** the e2e suite fails on any request to a different origin, and on any console error or CSP violation (D-015).

## Testing
| Layer | Tool | Runs |
|---|---|---|
| Logic | Vitest | `pnpm test` |
| Types | `tsc` per project | `pnpm typecheck` |
| Lint | ESLint (root config reusing apps/web's) | `pnpm lint` |
| Browser behaviour, network isolation, accessibility | Playwright 1.63 + axe-core | `pnpm e2e` (builds must exist: `pnpm build`) |
| Local job agent | Vitest + deterministic evals | `pnpm test:job-agent`, `pnpm eval:job-agent` |

CI runs all of the above on every push and pull request.

## Performance
Route-level code splitting keeps each tool in its own chunk, measured on 2026-12-05:

| Chunk | Minified size |
|---|---|
| Calculator | about 16 KB |
| Regex Tester | about 11 KB |
| Invoice Generator | about 23 KB |
| Markdown Editor, including micromark | about 86 KB |
| Shared entry (includes the en/te/hi shell catalogues) | about 423 KB (133 KB gzipped) |
| Settings page | about 6 KB |
| Noto Sans Telugu / Devanagari (script subset, woff2) | about 124 KB / 121 KB, each downloaded only on pages in that language |

The PDF and .docx résumé parsers load only when they are used.

## Languages
- `packages/i18n` provides the translator; `apps/web/src/i18n` holds the catalogues. English is the source; a missing key falls back to English.
- Translated today: the site shell, home page, Careers storage notices and settings. Tool pages are English and marked `lang="en"`.
- The locale comes from the saved choice, else the browser's languages, else English. `<html lang dir>` is set in a layout effect so fonts are chosen correctly on first paint (D-021).
