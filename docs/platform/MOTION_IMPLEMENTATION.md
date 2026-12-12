# Motion that teaches

Implementation: `Discovery.tsx`, `discovery-motion.ts` and scoped CSS in `apps/web/src/index.css`. No new dependency or animation framework. Processing/editing engines remain independent, with no decorative motion added inside them.

- Two seamless opposite marquee rows take 30 and 32 seconds per loop. Every visible chip has a real tool destination. Copies remain pointer-usable but are `aria-hidden` with links removed from the tab order. Focused rows use static, horizontally scrollable originals so focused chips remain visible.
- Hover, keyboard focus, explicit Pause/Resume and touch pause discovery. IntersectionObserver pauses each offscreen row/demo; visibility events pause hidden documents. A reduced-motion preference disables animation and redundant copies, leaving readable static links and final demo states. An unsupported observer or failed controller download degrades to static content.
- Eight lightweight examples run at most twice and stop. They are behind an accessible native details control; recommended actions do not depend on opening the examples. Card press/hover and focus remain restrained. The actual registry inventory gets one transform-only emphasis on first visibility; the displayed number is always accurate.
- Animations use transforms and opacity, without repeated layout reads, particles, heavy backgrounds or model downloads. The optional controller is 789 bytes raw / 418 gzip in the reviewed build. Relative to the preceding search build, English entry plus controller increased approximately **1,962 raw bytes**, including the replacement of previous generic studio artwork. The old build log rounds entry size to 10 bytes. Additional localized explanatory copy loads with the selected language; no extra font family was added. Existing budgets remain unchanged.

## Example provenance

All graphics are original code, synthetic shapes or mathematical examples. No competitor assets, unlicensed clips, invented testimonials or AI badges.

| Example | What is represented | Evidence / limitation |
|---|---|---|
| PDF Merge | 2 pages + 1 page → 3 pages | Existing independently reopened merge fixtures cover page count and ordering. |
| Image Compression | 14,454-byte BMP → 668-byte WebP, quality 75, 80×60 | Own `modules/image-tools/test/fixtures/photo.bmp`; actual tool download independently decoded. See `MOTION_SAMPLE.json` for browser and SHA-256. Lossy, small synthetic case; other files/browsers differ. |
| Image Repair | Small black rectangle on plain blue becomes the surrounding colour | Same capability as saved-pixel worker tests. No detailed/diagonal watermark reconstruction is implied. |
| Invoice | 2×USD25 + 3×USD10 = USD80 before tax | Simple independent arithmetic, not tax advice. |
| Portrait | A synthetic portrait enters a crop frame | Illustrative framing only; no government approval or fixed universal standard. |
| Video Trim | Seconds 1–4 of 5 seconds → 3 seconds | Existing real trim/export checks; codec limitations remain on tool pages. |
| EMI | INR100,000, 12% yearly, 12 months → INR8,884.88/month | Independent amortization formula gives 8884.87886783416, excluding fees. Currency/jurisdiction is explicit in the sample. |
| Design | Text and colour layers become a simple poster | Shapes/text supported by the actual studio. No claim that overflowing arbitrary text automatically fits. |

## Verification and limits

Combined browser run: 20 desktop/mobile home/design/motion checks passed. Final focused checks cover touch, exact inventory, pause/focus/offscreen behavior, two-loop completion, final output visibility and reduced motion. Document-hidden handling is explicitly simulated in the test; it is not a claim of physical-device background testing. Contrast and real file exports remain checked. Visual review includes desktop/phone discovery and static final examples.

No measured 60fps, real Android performance, native screen-reader quality, field INP/LCP/CLS or full WCAG conformance is claimed. Those remain part of final release validation.
