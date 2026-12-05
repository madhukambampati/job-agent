# Roadmap

The brief defines phases 0–20. This page tracks their state. A phase is complete only when its acceptance checks pass and the results are recorded in `PROGRESS.md`.

| Phase | Scope (short) | State |
|---|---|---|
| 0 | Audit of the existing repository, migration plan, rules, decisions, risks | Complete |
| 1 | Monorepo foundation, backend removal, tool registry, shared UI, test harness, first tools | **Complete** (2026-12-05). Workspace, backend removal, fake-data removal, registry, home and search, CSP, CI, e2e/axe harness, four tools, IndexedDB storage with backup/restore and the résumé opt-in (F9), i18n (en/te/hi, translations awaiting native review), country preference, settings page. Blocked here: Firefox/WebKit, real devices and screen readers |
| 2–4 | Further everyday, file and student tools | Not started |
| 5 | CareerKit as `modules/career-kit`; static job-data pipeline (D-007) after the source-terms review (R1); sponsorship filters | Not started |
| 6–13 | Learn (TechVisual as the Learning Academy engine), Create, Move Abroad, Government Applications, Finance, AI (local models only) and the remaining areas from the brief | Not started |
| 14 | Browser extension, with an approval step before any submission (R11) | Not started |
| 15–20 | Hardening, localisation, accessibility audit, performance budgets, deployment preparation | Not started. Any deployment, domain, or store publication needs explicit owner approval |

## Tools built so far
See [TOOL_REGISTRY.md](TOOL_REGISTRY.md).
- Invoice Generator
- Markdown Editor
- Regex Tester
- Scientific Calculator Pro
- Job Search and Application Tracker (existing, now local-only)
