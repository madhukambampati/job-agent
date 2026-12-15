# Privacy

Your personal career data stays on your device until you choose to share it with an employer.

CareerKit has no account system, analytics tracker, cloud sync, remote model inference or career-data API. Public feed requests have static paths. Imported resumes are held in memory until deliberately saved. Trackers and saved versions are retained in site storage. Extension contact information, deliberately imported resume files, and approval configuration are held in separate local extension storage.

The static host receives routine connection information such as IP address, user agent, requested URL and timestamps. Employers may read fields as soon as the user chooses to populate them. Use the Privacy & data button in the footer to clear website storage and the extension options to remove its profile. Remove the extension to clear its local storage. Backups are readable files. Use a trusted browser profile on shared devices and securely store or delete exported copies.

The application dialog keeps a session resume in page memory for additional jobs. Reload the page to discard it. The one-minute handoff requires an exact website origin and a user click on each side. The popup checks that the approved data is still present and unchanged before copying it to extension session storage. Clear that copy separately using Clear application. Keep downloaded DOCX and JSON copies private. After a field or file is filled, the employer page can access it immediately, before submission.

The review queue stores preferences, a reference to the selected saved resume, and queue identifiers locally when you start. Clear queue removes those preferences and identifiers. Approved tracker entries and saved resumes remain until deleted separately. An optional checkbox in the paired extension allows retaining the public posting link locally for Tracker outcome matching. The extension keeps employer review paths without their query strings or fragments. An employer may read values immediately upon filling, even before submission. Site data deletion cannot remove employer copies, extension storage or downloaded files.

The optional example selector runs only on request with Chrome’s installed local model. It receives up to eight candidate examples and a short posting excerpt. CareerKit accepts only two valid indexes into the examples and uses the original resume text. There is no network fallback. See [local AI](LOCAL_AI_STRATEGY.md).

A tracked draft can include its source resume name and score. Sharing with the extension temporarily places a hidden read-only packet in the approved site tab. Hiding it keeps raw data out of the interface. The security checks are the exact site and tab, expiry, fresh approval, unchanged content and separate extension confirmation. Do not use an untrusted browser profile or install extensions that can read sensitive pages.
