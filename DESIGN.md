# Toolkit reference UI adaptation

Source: the user's Jellykit screenshot, visually inspected, and https://jellykit.site/ captured with Firecrawl on 2026-12-10 (Toronto). This is a component-pattern reference, not a request to copy Jellykit's identity or audience claims.

## Observed reference patterns

- A bordered language control combines a translation icon, a short locale code and a chevron. The menu still needs each language's native name.
- A compact local-processing badge and a rounded audience badge sit near the main introduction.
- Mobile navigation exposes Home, Browse, a prominent Search action, Recent and Settings. Large touch targets and labels accompany icons.
- Support and contact actions are easy to find. Sponsorship has a clearly separated, labelled surface.
- The supplied screenshot shows warm neutral surfaces, strong text and restrained accent fills. Scraped colors: primary `#F6DC84`, secondary `#FBF5DF`, background `#FDFCF9`, text `#2A2723`, borders `#E2E0DD`. Inter is the reported reference font. These are reference observations, not Toolkit's replacement theme.

## Toolkit implementation choices

- Keep Toolkit's configurable name, logo, existing fonts, indigo theme, dark mode and right-to-left support. Use a warm accent for the support prompt.
- Keep a native accessible language select, visually presented as the compact icon/code control. Preserve native option names and keyboard operation.
- Provide the five primary destinations on small screens, with corresponding desktop navigation and a real recent-tools page backed by the existing local usage store.
- Display **Free for everyone**, as the owner requested. Do not copy the reference's user figure or add analytics, counters or tracking.
- Direct sponsorship and support enquiries to the owner-supplied profile: https://x.com/Madhu9603008588. No checkout is implied; support copy must make the X destination clear.
- Show an honest empty sponsorship panel: no advertiser logos, invented partners, prices or availability claims. Keep sponsorship outside tools that process personal files or finances.
- Account for the bottom navigation and safe-area inset so controls and footer content remain reachable at 320 px, in dark mode and in Arabic RTL.

## Evidence and limits

Layout observations use the supplied screenshot. Scraped token values may vary by viewport; screenshot spacing is a visual estimate. No Jellykit logos, images, sponsor assets or audience statistics are used in Toolkit. Draft translations require native review as already documented by this repository.
