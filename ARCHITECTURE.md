# Architecture

1. Public sources → bounded Node collection → normalization, deduplication and classification → immutable JSON pages and compact on-demand regional indexes → atomic manifest update → static hosting.
2. Vite/React website → same-origin public feeds → client-side query and optional private resume matching. React renders untrusted copy as text. Local and session storage hold deliberately saved data and local handoffs. PDF.js uses a local worker; DOCX extraction accepts only bounded document XML.
3. Chromium Manifest V3 extension → local storage in trusted contexts → approved active tab with exact origin and document binding → visible field review → isolated script that fills approved contact fields, files and letter text. There is no privileged external messaging or background service.

An explicit one-way, paired-site transfer reads only approved application text for up to 60 seconds with activeTab and separate popup confirmation. The extension and website also exchange approved job, application, contact and outcome files through manual export/import. The separate data formats avoid silent transfer. Hosting CSP and other headers are in `public/_headers`. The scheduled job never touches career data.
