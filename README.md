# Platform monorepo (working name)

A collection of free tools that run in your browser: no account, no subscription, no watermarks. Files and text stay on your device. The product name is configurable (`VITE_BRAND_NAME`); "Toolkit" is a placeholder.

## Working tools
- **Invoice Generator:** totals with exact decimal arithmetic, print or save as PDF, JSON save/open, safe CSV export.
- **Markdown Editor:** live GitHub-flavoured preview, .md and HTML export, print to PDF. Raw HTML and remote images are not loaded.
- **Regex Tester:** highlighting, groups, replace preview. Runaway patterns are stopped instead of freezing the page.
- **Scientific Calculator Pro:** typed or keypad input, degrees and radians, memory, history.
- **Image tools:** convert between JPG, PNG, WebP, AVIF, BMP, TIFF, GIF, SVG and iPhone HEIC/HEIF (with shortcut pages such as HEIC to JPG); compress, resize, crop, rotate and flip; view and remove photo metadata such as GPS location without re-compressing; check dimensions and DPI and change the DPI losslessly; effects (grayscale, sepia, blur, sharpen, pixelate, borders, rounded corners, text, background colour removal), grid splitting, favicon sets, Base64, colour palettes and a colour picker. Batches download as a ZIP made in the browser.
- **Compress an image to a size:** under 20, 50, 100, 200 or 500 KB (or any limit, with an optional minimum), as application forms ask.
- **Text recognition (OCR), on your device:** copy text out of photos, scans and scanned PDFs in English, Hindi or Telugu. The model (about 4–7 MB) downloads from this site only when you agree, is checked against a fixed fingerprint, and can be removed on the Private AI Models page.
- **Developer, data, text and security tools:** JSON formatter/validator and minifier, JSON to YAML and TypeScript, XML formatter, Base64, URL and HTML-entity encoding, JWT decoder, UUIDs, Unix timestamps, number bases, URL parser; CSV to JSON and back, separator converter, CSV to Markdown or HTML tables; case converter, slugs, sort lines, remove duplicates, find and replace, reverse text, line numbers, Unicode inspector, lorem ipsum; hashes (MD5 to SHA-512), file checksums with comparison, HMAC, password strength, random tokens; colour converter with contrast, Roman numerals, number to words (international or Indian), random numbers; JSON escape, hex and binary, cron explainer, chmod, CSS minifier, JSON to XML, HTTP status and MIME lookup, Morse, ROT13; word frequency, line-break and list clean-up, extractors, strip HTML, fancy text; IBAN, GSTIN and ISBN checks; BMI, tip, discount, GST/VAT, statistics, aspect ratio, data sizes, time zones, day of the week.
- **PDF tools:** merge, split and extract, organise pages (rotate, reorder, remove), images (JPG, PNG, HEIC) to PDF, PDF to JPG or PNG, compress (including to 200 KB or 1 MB), page numbers, view and remove metadata, add or remove a password (you need the password), permanent redaction that is checked, text to PDF; delete, rotate, reverse, duplicate and extract odd/even pages; merge front and back scans; watermarks, headers and footers, dates and Bates numbers; N-up, booklets, resize to a paper size, margins and crop; an inspector (pages, paper sizes, version, fonts, attachments, colour spaces, what takes up space); PDF to text or HTML and a word counter; flatten forms; extract images; and a viewer with search and full-screen presentation.
- **Government Application Center:** official passport photo requirements with sources (US, UK, India); a photo maker that crops and sizes (never retouches) and makes print sheets; a signature resizer; and a checker for upload requirements such as "JPG, 20–50 KB, 200 × 230 pixels".
- **Student tools:** GPA and CGPA on your own grade scale, grade and attendance calculators, a Pomodoro timer, flashcards with spaced repetition, APA and MLA citations, and official scholarship programmes with their sources.
- **Money tools:** EMI and loan schedules, compound interest, savings goals, bill splitting, pay and overtime, and a monthly budget. Arithmetic only, never advice.
- **Newcomer Hub (Canada, United Kingdom, Australia):** official resources by region and topic with sources (each country checked on its official sites), a Canada settlement checklist, a student work-hours tracker against IRCC's weekly limit, scam warning signs, and a Job Bank search link. No listings are invented and nothing is fetched.
- **Design and Photo Studios:** a drag-and-drop design editor with 17 original templates (posters, invitations, cards, social posts, presentations, certificates, menus, résumés), layers, guides, grid, grouping, undo and PNG/JPG/WebP/SVG/PDF export; a layer-based photo editor (adjustments, filters, masks, selections, brushes, plain-background removal, crop, resize, rotate); a collage maker; and a shared image library that stays on the device.
- **Learning Academy and TechVisual:** two complete original courses (the web, software testing) with lessons, quizzes, coding exercises, a final assessment, a guided project and a non-accredited completion record; interactive labs (web requests, a labelled cluster simulation, a tokenizer); and a JavaScript playground isolated in a sandboxed frame and worker. Progress stays on the device and is saved only on opt-in.
- **Audio and recording:** a multi-track Audio & Podcast Studio (record, trim, split, fades, noise reduction, shorter pauses, EQ, WAV or Opus export), an audio converter, a voice recorder and a screen and camera recorder. Recording starts only when you press Start, and nothing is uploaded.
- **Video:** a multi-track Video Studio (trim, split, layers, picture-in-picture, text and text animations, transitions, filters, colour, green screen, keyframes, speed, music and voice-overs, captions with SRT/VTT, Reels/Shorts/landscape formats, MP4 or WebM export without a watermark) and quick tools for trimming, splitting, joining, compressing, cropping, resizing, rotating, muting, converting MOV/MP4/WebM, extracting audio, saving frames and making GIFs. Everything is processed in the browser with WebCodecs.
- **Everyday utilities:** word counter, text cleaner and case converter, text compare, age and date calculator, percentages, unit converter and a password generator.
- **File Inspector:** what a file really is from its content, SHA-256, image details and ZIP contents (with zip-bomb warnings).
- **Job Search and Application Tracker:** résumé matching labelled as an estimated match, application drafts that are checked against your résumé, visa sponsorship read from each posting (with the sentence quoted) and a sponsorship filter, and a tracker, all local. Kept only for the tab unless you choose to remember it on the device. Live listings are not available yet.

**For AI agents:** [apps/mcp-server](apps/mcp-server/README.md) offers 182 of these tools to Claude Code, Claude Desktop, Cursor or any MCP client, as one local program (`toolkit-mcp`) with no network access. It comes as a 1.1 MB file for Node or Bun, or as a standalone binary.

**Finding tools:** the home page groups tools by task, the search (Ctrl K) finds any tool, `/tools` lists them all with filters, every tool page has numbered how-to steps, and `/help` answers common questions. Studios still being built are marked "Coming soon".

**Working across tools:** under a result, "Use this result in another tool" opens a tool that accepts it (a resized photo straight into Images to PDF, OCR text into Text to PDF) without downloading or uploading anything. Star tools to keep them on the home page; recently used tools show there too (kept for the tab only, unless you choose to remember them). **My data** (`/my-data`, in the footer) shows everything the site keeps on your device, by area and size, and deletes any part of it.

**Works offline** after one visit (service worker); Settings shows how much is ready and can download the rest, and offers to install the site as an app where the browser allows it. Every tool has its own page file with its title and description, so search engines and link previews see them without running scripts.

**Sponsorship** (`/sponsors`, in the footer) explains how the site could be sponsored and the rules that protect users; there are no sponsors yet. Owners can set `VITE_FEEDBACK_URL` and `VITE_BUSINESS_CONTACT` at build time to show a feedback link and a business contact.

**Settings** (`/settings`): language (English, plus draft Telugu, Hindi, Spanish and Arabic for the site shell; Arabic is right to left), country (sets defaults such as invoice currency), passphrase-protected backup and restore of everything the site stores, and delete everything.

See [docs/platform/TOOL_REGISTRY.md](docs/platform/TOOL_REGISTRY.md) for limitations and test coverage. Third-party licence notices for code shipped to browsers are in [apps/web/public/licenses](apps/web/public/licenses/THIRD_PARTY_NOTICES.txt).

## Develop
Requires Node 22 and pnpm 10.

```bash
pnpm install
pnpm dev            # web app on http://localhost:5173
pnpm typecheck && pnpm lint && pnpm test
pnpm build && pnpm e2e   # Playwright + axe on desktop and mobile Chromium
pnpm --filter @platform/mcp-server build   # MCP server: dist/toolkit-mcp.mjs and a standalone binary (needs Bun)
```

The optional local job agent (Node CLI that uses your own API key, never part of the website) lives in [tools/job-agent-local](tools/job-agent-local/README.md): `pnpm test:job-agent`, `pnpm eval:job-agent`.

## Layout and rules
- [AGENTS.md](AGENTS.md): permanent rules (no backend, no paid APIs, no tracking, no fake data, …)
- [PROGRESS.md](PROGRESS.md): current phase, real test results, pending work
- [docs/platform/ARCHITECTURE.md](docs/platform/ARCHITECTURE.md), [ROADMAP.md](docs/platform/ROADMAP.md), [DECISIONS.md](docs/platform/DECISIONS.md), [RISK_REGISTER.md](docs/platform/RISK_REGISTER.md), [DEPENDENCY_LICENSES.md](docs/platform/DEPENDENCY_LICENSES.md)
