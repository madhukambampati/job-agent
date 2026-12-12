# Follow-up audit of index-COYNg55F

The original external round covered 13 of 23 workstreams, with partial Video Studio coverage. These are the dispositions on the dedicated Toolkit implementation branch. Automated browser checks used synthetic files and installed Chrome with desktop and emulated phone profiles. The original reporter’s files and device were unavailable. See the release evidence for aggregate counts and open limitations.

| Priority | Case | Disposition and evidence |
|---|---|---|
| High | Video Studio MP4/WebM 480p export has no audio despite unmuted video/WAV clips on Audio 1 | Fixed a reproduced audio-loss variant. Both container streams and decoded audio samples were inspected. See below. |
| Medium | GCD/LCM silently ignores `తెలుగు` in `84, తెలుగు, 30`; accepts negatives | Fixed. Reject the entire list on any invalid, nonpositive or missing entry. Unit and browser checks. |
| Medium | Number Formatter loses tiny-value precision (`0.000000123456`) | Fixed. Grouped and compact values preserve the supplied tiny number. Unit and browser checks. |
| Medium | 10×10 Split Grid on small image throws ImageData error | Fixed. Validate at least one pixel per tile before allocation. Browser test covers a 10×10 request on 6×6 pixels. |
| Medium | PDF Word Counter splits Telugu/Hindi characters (10 vs independent 6 words) | Fixed the tokenizer for Unicode marks and joiners. Unit test counts six multilingual words. Exact source PDF unavailable. |
| Medium | US printed-photo original/unedited instruction conflicts with crop/resize | Changed the US printed preset to check-only, retaining dimensions and references. Synthetic input has no edit or export controls. |
| Medium | Signature cleanup lacks form-policy caution | Added the policy caution before cleanup. Default off, explicit opt-in verified with real JPEG export and pixel checks. |
| Medium | Canada photo preset omits an official instruction | Added photographer and guarantor instructions for the back of a print, including the adult renewal exception. Verify with the issuing authority. |
| Low | Image compressor may grow tiny PNG (+152%, +263%) despite warning | The default uses lossless cleanup. Larger recompressed files may still be generated on request. The original is the primary download. Chrome confirmed a byte-identical original. |
| Low | Exact 128×128 request on 64×48 returns 48×48 (disclosed) | Fixed. Exact mode explicitly allows enlargement. A real 64×48 fixture decoded as 128×128 after export. |
| Low | Invert / Make Square / Split Grid alter semi-transparent RGB slightly | Fixed for ordinary non-interlaced, 8-bit RGBA PNGs up to 4,194,304 pixels and 20 MB. Independently inflated all three exports including a ZIP tile. Other formats, colour-managed files, animation and large files still depend on browser rounding. |
| Low | Toronto nonexistent 2027-03-14 02:30 silently becomes 01:30 | Fixed. Reject gaps, ambiguous local hours and invalid dates. Tested Toronto spring/fall and valid UTC mapping. |
| Low | Coin count 0 still returns a result | Fixed. Zero, fractional and out-of-range counts reject. Browser covered zero coins. |
| Low | Citation year -1 / month 13 accepted | Fixed. Invalid year, month, day and leap dates block result actions. Unit coverage. |
| Low | CSS minifier >5 MB rejects silently | Fixed. Visible 5 MB error. Preserves prior input, tested in Chrome. |
| Low | PDF presentation Escape does not exit | Existing handling passed keyboard Escape, native fullscreen exit and restored search checks on both profiles. |
| Low | IBAN non-Latin input still formatted | Fixed. Reject disallowed raw characters before case conversion. Unit test verifies empty formatted field. |
| Low | Repeated email defanging double-wraps @ | Already correct on this branch. Added a regression test for twice-defanged email. |
| Low | Extract from Text mishandles `@tester..` | Fixed. Drop trailing punctuation and keep legal internal dots. Unit coverage. |
| Low | Upside Down Text detaches combining accents | Fixed. Reverse grapheme clusters, preserving combining marks and line order. Unit coverage. |
| Low | Photo/signature width 0 says “Enter a whole number” | Fixed. State the allowed integer range and show locale grouping. Browser checks for zero input and disabled output. |
| Low | Australia preset omits under-3 exemption | Added the under-three exception and sole-subject guidance. Browser verified the country listing. |

## Official photo references reviewed on 12 December 2026

- [US Department of State passport photos](https://travel.state.gov/en/passports/apply/help/photos.html)
- [Canadian passport photo requirements](https://www.canada.ca/en/immigration-refugees-citizenship/services/canadian-passports/photos.html)
- [Australian Passport Office photo requirements](https://www.passports.gov.au/help/passport-photos)

## Video finding — independently investigated during flagship work

The reported small synthetic video + unmuted WAV case already produced audible AAC MP4 and Opus WebM before the premium Video Studio changes (four checks). No original reporter media or device was supplied, so the precise original case is not declared reproduced. A separate confirmed variant was reproduced: WebCodecs audio decoding unavailable while native audio decoding works caused the importer to discard audio metadata and export silently. Fixed by retaining metadata and using the existing native decoder; genuine decode failure now blocks export and explains mute/replace/WAV recovery. Saved video/audio tracks are reopened before result publication. Before evidence: `video-native-audio-before.log` and `studio-native-audio-before-*.json`; after evidence: `studio-native-audio-after-*.json`, saved MP4/WebM and decoded signal measurements. Explicit AAC-unavailable Opus preflight and audible H.264/Opus output pass in both Chromium viewport projects. Original-media/device confirmation remains untested.


The inspected desktop MP4 contained AVC and AAC audio at approximately 0.276 RMS across two channels. The WebM contained VP9 and Opus at approximately 0.276 RMS. The muted and unavailable-decoder cases were tested separately. F-D1 is still conditional on browser AAC support. When unavailable, the user sees the Opus compatibility warning before export. The automated verification includes decoding sound, not a human listening session on the reporter’s device.
