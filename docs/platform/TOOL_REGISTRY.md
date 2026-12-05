# Tool registry

The source of truth is code. Each module exports `tools: ToolEntry[]` (see `packages/core/src/index.ts`), and `apps/web/src/lib/site.ts` combines them. In development, `validateRegistry` checks for duplicate IDs and routes and for missing fields. This page summarises the registry for people. Update it whenever a module's `tools` array changes.

A tool is listed on the home page only when its status is `available`, which requires:
- Unit tests for its logic.
- E2E tests on desktop and mobile.
- A passing axe check.
- Its known limitations written down. They appear on the tool page.

| ID | Name | Route | Module | Privacy | Offline | Status | Tests |
|---|---|---|---|---|---|---|---|
| `invoice-generator` | Invoice Generator | `/invoice-generator` | `modules/file-center` | Local only | Yes | Available | 30 unit, 6 e2e × 2 devices |
| `markdown-editor` | Markdown Editor | `/markdown-editor` | `modules/everyday-tools` | Local only | Yes | Available | Markdown unit suite, 5 e2e × 2 |
| `regex-tester` | Regex Tester | `/regex-tester` | `modules/everyday-tools` | Local only | Yes | Available | Regex unit suite, 4 e2e × 2 |
| `scientific-calculator` | Scientific Calculator Pro | `/scientific-calculator` | `modules/everyday-tools` | Local only | Yes | Available | Calculator unit suite, 4 e2e × 2 |
| `job-search` | Job Search and Application Tracker | `/careers` | `apps/web` (moves to `modules/career-kit` in Phase 5) | Local only | Yes | Available | 2 e2e × 2, plus 3 storage e2e × 2 |

"Offline: Yes" means the tool works without a network connection once its page has loaded. There is no service worker yet, so a fresh visit still needs the network.

## Known limitations
These are copied from the `knownLimitations` arrays in code, which the tool pages display. Keep the two in step.

**Invoice Generator**
- Does arithmetic only. It doesn't know which taxes apply to you, or the legal invoice requirements in your country: enter your own rates and check local rules.
- PDF output uses your browser's print dialog (choose "Save as PDF").
- Business details are remembered only if you turn on "Remember my business details on this device".

**Markdown Editor**
- Raw HTML in the Markdown is shown as text, not rendered. This is a deliberate safety choice.
- Drafts are kept only if you turn on "Keep draft in this browser". Browser storage can be cleared by the browser.
- PDF output uses your browser's print dialog.

**Regex Tester**
- Uses your browser's JavaScript regex engine. PCRE, Python and Java syntax differ in places (for example possessive quantifiers and inline flags).
- Shows at most 5,000 matches and accepts up to 1,000,000 characters of test text.

**Scientific Calculator Pro**
- Uses 64-bit floating point: results are shown to 12 significant digits, and integers above 2^53 are approximate.
- Factorials above 170! exceed the largest representable number.

**Job Search and Application Tracker**
- Live job listings are not available yet: only fictional samples, off by default.
- The résumé, drafts and tracker are kept only for this tab unless you tick "Remember my résumé and tracker on this device".
- Match scores are keyword-based estimates, not an employer's ATS score.

Other behaviour worth knowing that is not in the limitation lists:
- Regex patterns that run longer than 1.5 seconds are stopped.
- Invoice logos must be PNG, JPEG or WebP up to 1 MB. SVG is refused.
- Remote images in Markdown stay blocked until the user allows them.

## Languages
Tool pages, names, descriptions and limitations are in English only. The site shell, home page and settings are also available in Telugu and Hindi (unreviewed drafts). Tool search matches English keywords.
