# Toolkit design system

Selected by the owner, 11 December 2026. Appendix C replaces the earlier palette. Tokens live in `apps/web/src/index.css`; shared controls use `packages/ui`. The same semantic variables serve tools, studios, navigation, dialogs and results. No new font or animation framework is required.

| Role | Light | Dark |
|---|---|---|
| Main background | `#F7FAFC` | `#0B1526` |
| Card / dialog | `#FFFFFF` | `#12233F` |
| Main text | `#12233F` | `#F1F5F9` |
| Secondary text | `#475569` | `#CBD5E1` |
| Primary action | `#0F766E` / white text | `#2DD4BF` / `#0B1526` text |
| Primary hover | `#115E59` | `#5EEAD4` |
| Brand graphic | `#0EA5A4` | `#0EA5A4` |
| Navy identity | `#0F2040` | `#0F2040` |
| Soft accent surface | `#E1F4F1` | `#153F46` |
| Decorative border | `#DCE5EC` | `#334155` |
| Input boundary | `#7B8B9D` | `#64748B` |
| Success | `#15803D` / white | `#4ADE80` / navy |
| Error | `#B91C1C` / white | `#FDA4AF` / navy |
| Progress / restrained highlight | `#F59E0B` / navy | `#F59E0B` / navy |

Bright brand teal is for decorative graphics and accents, not white normal-sized button text. Pale decorative borders do not identify an input by themselves; controls use a stronger input token. Semantic text/action/focus/control pairs are measured in `premium-design.spec.ts`, including 4.5:1 text and 3:1 applicable boundaries. Passing those checks or axe alone does not establish complete WCAG compliance.

## Layout and controls

- Cards use 12–16 px radii, thin decorative borders and restrained shadows. Group related actions, keep one primary action clear, and use spacing before extra colour.
- System UI is the main text face; the existing self-hosted Space Grotesk display face and lazy Indic/Arabic fallbacks remain. Headings use 1.3 line height; body text must wrap naturally. Keep language-appropriate direction and logical spacing.
- Shared buttons have at least 44 px height, visible focus outlines, disabled states and a restrained press scale. Inputs have labelled validation and contrast-visible boundaries. Do not reduce export controls to unlabeled icons.
- Green means success, red means errors, amber marks progress or a material highlight. Privacy reassurance uses teal/neutral surfaces. User-authored artwork and meaningful track/content colours are not brand decoration and must not be rewritten blindly.
- The mobile navigation remains opaque and edge-anchored, with safe-area clearance. Sponsorship stays subordinate to task discovery. No fake premium tier or usage claim is introduced.

## Motion

CSS first; use transform and opacity, with reduced-motion disabling nonessential transitions/animations. Workspaces contain only operational progress. Discovery motion needs manual, focus, hover, touch, offscreen and hidden-tab pause support. Demos stop after at most two loops and must reflect verified functionality. Detailed implementation/bundle measurements are recorded with the discovery batch.

## Change discipline

Prefer semantic tokens over isolated hardcoded colours. Recheck contrast for alpha overlays and actual surfaces, both themes, localized content and focus states. New cards/results should reuse shared primitives. Keep studio engines lazy, preserve user files and inspect exported output independently. Visual screenshots and full route regression remain release checks.

## Shared task results and editing workspaces

File outputs show actual names, formats and byte sizes with a named Download action. Empty output is an error; completion alone is not evidence of valid processing. Compression results keep originals primary when growth or missed limits occur. Optional how-to content starts collapsed; material compatibility and data-loss warnings stay visible. Results receive focus and phone scrolling where appropriate.

Photo Quick Edit and the advanced workspace reuse one layer engine. Canvas artwork retains user-selected colours; interface controls use shared tokens. Design text-fit and decoration warnings are advisory and preserve the actual words. Invoice direct downloads use local picture pages with an explicit accessibility/selectability limitation; the browser print option remains available. No decorative motion is introduced into editors.

## Toolkit shell and file discovery

The navy sidebar anchors navigation in both themes. The layered mark in `apps/web/src/components/shell/mark.svg` is also the source for the favicon, touch icon and install icons. Run `node tests/e2e/render-toolkit-icons.mjs` with the project browser installed to refresh those assets. Keep the maskable icon inset for circular launchers.

Home uses a single navy masthead. Menu opens the catalogue in a native dialog. Tool pages retain the collapsible sidebar. In both themes the masthead uses mint active states and a warm coffee button. Use the same controls across routes, including the phone dock. Keep editors and printed documents free of decorative graphics.

The panoramic home banner uses two original, self-hosted WebP illustrations. The browser selects the square composition up to 700 px and the wide composition above that. A navy fallback keeps the title readable without images. Use Space Grotesk for Latin titles and an italic system serif for the final phrase in English and Spanish. Preserve the natural script, line spacing and reading direction for the other languages.

Keep the live search list outside clipping containers and file actions outside the banner. The whole banner accepts file drops. Focus moves to the file actions, then back to the picker when the user clears a selection. Never show discovery animation ahead of the stationary shortcuts. The eight task illustrations and five studio illustrations in QuickArt and StudioArt are local, decorative SVGs. Their labels and actions stay in the HTML. Use a stretched title link with a description for each studio.

Tool pages and directory cards share action icons, falling back to the category icon. Large shortcut sets can expand to show all rows. Escape returns keyboard focus to the directory search. Keep the compact file controls and safety text ahead of workspace content. Shared shadows and focus states belong to the interface and must stay out of exports.
