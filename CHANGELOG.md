# Changelog

## December 13, 2026 · SDET search

- Fixed Explore replacing the original query with “software testing”. It now keeps the query, other keywords and filters, shows related QA titles separately and lets applicants return to the direct results.
- Recognize equivalent English and French SDET titles. Exclude jobs that only mention testing in the description. Offer an optional correction for “adet”.
- Added Canadian search and employer links for empty SDET results and a shortcut to prepare an externally found posting in Apply.

## December 13, 2026 · Auto Apply

- Added opt-in local ranking, paired evidence from a job and resume, tailored drafts, separate approval and an interrupted-session recovery flow.
- Added approved employer field review and pending, confirmed or unverified outcomes in extension 0.3.0. Preserved the active-tab permission model and manual submission.
- Added regression tests for duplicate listings, geographic overlap, application review, failed checks, private markers and changes to login or verification forms.

## December 13, 2026 · Jobs, Apply and Tracker

- Open directly on search, with saved jobs and filters in Jobs. Move document preparation, resume versions and desktop extension setup into Apply.
- Track a job from the listing or draft. Keep submission manual and preserve existing tracker data and backups.
- Redirect older bookmarks and keep site data controls in the footer. Remove stand-alone toolkit pages from the build and sitemap.

## CareerKit migration

- Replaced legacy account, cloud and paid-model dependencies with independent static website, public feed collector and local extension packages.
- Added permitted job discovery, country views, freshness and sponsorship evidence.
- Added local resume tooling, tracking, interview preparation, application writing, salary calculators and sponsorship configuration.
- Added explicit active-tab contact autofill, explicit local job transfer and persistent assisted review queue.
