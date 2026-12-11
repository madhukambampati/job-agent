# Toolkit visual direction

Toolkit uses its own indigo identity, generous spacing and practical studio/workspace layout. The owner requested a distinct visual treatment on 2026-12-11 after reviewing the earlier reference-based support and navigation controls.

## Palette and surfaces

- Use the existing theme tokens in `apps/web/src/index.css`: primary `oklch(0.5 0.21 277)`, near-white background `oklch(0.985 0.005 275)`, dark foreground `oklch(0.2 0.03 262)`, white cards and quiet cool borders. Dark mode uses the corresponding existing tokens.
- Support uses an indigo pill action, a narrow indigo edge and a small hand-heart icon. The header support action is a simple indigo icon with a circular hover state.
- Sponsorship uses a neutral surface, a small uppercase label, a display heading and an underlined enquiry link. The empty slot stays visibly honest about having no sponsors.
- Language and theme controls use soft circular or pill shapes. The language picker remains a native select with native-language options and a visible short locale code.

## Navigation

- Desktop destinations use a fine indigo underline for the current page.
- Phones use a solid, edge-anchored bottom bar with a fine top border. Keep safe-area padding inside its opaque surface, so no strip of page content shows beneath it. The current destination has a soft indigo surface and a small indigo indicator.
- Search has the same icon scale and visual weight as the other actions. Home, Browse, Search, Recent and Settings keep their existing behavior and accessible names.
- Reserve space below content and account for safe-area insets. Logical CSS properties support Arabic RTL. Check 320 px layouts, translated labels, dark mode, keyboard operation and contrast.

## Community and contact

- Display **Free for everyone** until the owner supplies a verified audience count and its source. This revision adds no counter, analytics, tracking or backend. Any measurement implementation needs a separate privacy/cost review and owner approval.
- Support and sponsorship enquiries use the owner-approved https://x.com/madhubabukm profile. The support link is a contact action; no payment checkout is implied.
- Sponsorship stays outside tools that handle files, financial information or résumés. No advertiser, audience figure, price or availability is invented.

## Existing identity

Keep the configurable Toolkit name, logo, fonts, sidebar and studio illustrations. Earlier reference screenshots informed the requested feature list; the current palette, community components and navigation follow Toolkit's own design system. Draft translations still require native review.
