# Security

- Static CSP restricts scripts, connections and workers to same-origin and blocks framing, form submission on CareerKit, plugins and remote assets. React renders public and imported text without HTML interpretation.
- The job source is pinned, redirects rejected, response size capped and public link scheme/host checked. Unsuccessful refreshes leave the previous manifest readable.
- Document file sizes, PDF pages, retained text and DOCX entries are bounded. DOCX processing reads document XML only and rejects entity declarations. PDF parsing runs with patched dependencies in a worker with WASM and system font loading disabled.
- CSV export neutralizes formula prefixes and escapes quotes. Backup imports rebuild known fields and enforce record/field limits.
- The extension uses restricted local storage, activeTab and temporary script execution. No persistent host permission, external message listener, credential handling, automatic submit or hidden input collection.
- Report vulnerabilities privately using the project owner's nominated security channel when available. Avoid posting private data in public issues.

## Document and receipt boundaries

PDF generation loads local pdf-lib, fontkit and the two bundled Liberation Sans fonts on demand. Font and document bytes stay local. Imported DOCX archive sizes and XML are bounded. Profile bank fields, versioned extension packets and imported tracker packs are validated separately. A website draft cannot enable submission or grant an origin. Event-based receipt import requires the exact paired Tracker, explicit approval, an existing matching review and timestamp checks. No password, extension secret or standing permission is exchanged. An offline test fixture simulation is restricted to the loopback QA pairing and reserved test origins. It must remain absent from real employer workflows.
