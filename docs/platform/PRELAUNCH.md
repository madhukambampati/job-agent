# Toolkit pre-launch gates

Owner decision on 12 December 2026. These controls supersede earlier inventory and release notes. The approved target is the existing Toolkit preview. No production publish or AppDoctor changes.

## December 17 release update

The owner requested production deployment after verification. The redaction review below was performed with synthetic documents and independent PDF readers. See RELEASE.md for scope and limitations. The current release enables PDF redaction, keeps the other paused tools disabled and leaves AppDoctor unchanged.

## Original distribution policy, December 12

Image, video and PDF watermark-removal tools and the card checker have been removed. Existing watermark addition remains available. The Aadhaar, PAN, SIN and TOTP checkers, which were disabled, have since been removed as well (D-162). PDF redaction is controlled in `packages/core/src/release.ts`. Registry filtering, catalogue generation, route generation and processing specs all use the release policy. Changes require a new build. No query string or browser setting enables a tool. Earlier deployments, installed copies and open tabs are outside the control of this build.

Before reconsidering redaction, commission independent verification with text, raster, vectors, metadata, attachments, alternate layers, annotations, forms, object history and hidden content. Inspect extracted objects as well as rendering and search. A re-enable requires tests and release review. Maintain the route and shortcut tests when flags change. Disabled source is retained for review.

## Local inputs and recovery

- Unlock requires a successful open with a nonempty password and a per-document permission confirmation. Files that open without a password cannot use this action to strip owner restrictions.
- CSV conversion preserves text by default. Empty and duplicate names receive stable keys, long rows get columns, short rows are padded, malformed UTF-8 and syntax stop processing. File limit is 5 MB. For large tables split inputs, check the chosen separator and turn off headers when needed.
- File hashes are limited to 64 MB. Checksums and large CSV conversions use terminable browser workers. Program assets can be cached as visited. Settings offers an explicit offline download and cancellation. Model files use a separate consent and integrity mechanism.
- Never put secrets into links, log messages, test artifacts or remote resources. Optional remote images in Markdown contact other hosts. Closing tools releases references without guaranteeing physical erasure. No guarantee applies to browser history, the clipboard, exported files, optional storage, extensions or host logs.

## Verification

Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm --filter @platform/mcp-server test`, `pnpm build` and `pnpm --filter @platform/web budget`. Run the Playwright suite against the built site and check the final alias independently. The new launch-safety spec checks closed direct URLs, search, handoffs, corruption and size errors, independent downloaded JSON, anti-harvesting limits, password gating, blocked storage, network canaries, policies and notices. The live suite is restricted to Toolkit preview. Use only synthetic fixtures.

## Production hold

Confirm hosting logs, processor terms, applicable jurisdictions, notices and a working private complaint channel. Review translation quality, licence/source obligations and codec rights. Check actual hardware, Safari, Firefox, assistive technology, storage pressure, large-file cancellation and all unverified tool cases. Check the account for service bindings, spending settings, third-party scripts and retention. No change here purchases any service.
