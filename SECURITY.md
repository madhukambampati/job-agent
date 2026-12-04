# Security

- Static CSP restricts scripts, connections and workers to same-origin and blocks framing, form submission on CareerKit, plugins and remote assets. React renders public and imported text without HTML interpretation.
- The job source is pinned, redirects rejected, response size capped and public link scheme/host checked. Unsuccessful refreshes leave the previous manifest readable.
- Document file sizes, PDF pages, retained text and DOCX entries are bounded. DOCX processing reads document XML only and rejects entity declarations. PDF parsing runs with patched dependencies in a worker with WASM and system font loading disabled.
- CSV export neutralizes formula prefixes and escapes quotes. Backup imports rebuild known fields and enforce record/field limits.
- The extension uses restricted local storage, activeTab and temporary script execution. No persistent host permission, external message listener, credential handling, automatic submit or hidden input collection.
- Report vulnerabilities privately using the project owner's nominated security channel when available. Avoid posting private data in public issues.
