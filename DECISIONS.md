# Decisions

- Preserve original commits and the multi-tenant branch. Replace incompatible active code on a new migration branch. Development has no dependency on deployed Shipper infrastructure.
- Use the source-authorized Remotive link for discovery. Treat that URL as a listing handoff and combine it with user-approved local employer URLs when applying.
- Keep employer submission manual until an authorized portal has a verified submission and confirmation workflow. The queue keeps confirmed-by-user and unverified outcomes separate.
- Use local browser storage for the first implementation. Document retention, export, reset and shared-device behavior.
- Use an annualised England tax estimate with explicit assumptions and official versioned rates.
