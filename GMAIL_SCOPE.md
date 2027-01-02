# Gmail · separate feasibility decision

**Live integration remains off.** Version 0.6.78 has a local, stub-tested [read adapter](integrations/gmail-read.mjs). It requires explicit short-lived read-only approval for an expected account. Its time window is 1, 3 or 7 days, limited to ten inbox headers, followed by a one-time selection of matching MIME originals. It performs no automatic polling, user sign-in, refresh or write. The optional existing Apps Script has separate behavior and permissions. See [pilot gates](PILOT_READINESS.md).

**Initial assessment.** This assessment uses the existing local import design and Google's public developer documentation as reference points. No Google client, account, scope or API call was created or tested. Recheck policy and any verification or assessment costs before deciding. Outlook approval would not authorize Google access.

## What an applicant can do now

In Gmail on desktop, an applicant can choose **More → Download message** on a single relevant message. Import the exported .eml in **Tracker → Inbox → Sync messages → Choose .eml files**. Review the text, category and suggested link. Include only wanted messages, then choose **Save selected**. This leaves a separate file in Downloads, which the applicant can remove. Use synthetic files only in tests. The importer has size and format limits. A message labeled Applied cannot verify a send.

## Options to assess separately

| Option | Access and trade-off |
| --- | --- |
| Keep explicit .eml selection | No Google integration or Gmail API scope. One manual export per message. This is the recommended default. |
| Gmail add-on for the open message | Consider a separate Workspace add-on and the contextual current-message read scope only while the user interacts with it. This cannot offer a general inbox scan. It adds a new distribution surface and may need hosting, policy review and a separate secure transfer design. |
| Read messages in a browser session | A dedicated Google OAuth web client could request `https://www.googleapis.com/auth/gmail.readonly` for read-only listing and reading, plus only the identity scopes needed for an account check. It is a restricted scope with broad mailbox access. `gmail.metadata` is also restricted and omits message bodies. Neither is an inexpensive assumption about production approval. |

For a proposed public integration, first establish a verified domain, eligible HTTPS origins, account audience, app ownership, accessible privacy and deletion information, consent text and permitted use under Google API Services User Data Policy and Gmail's Limited Use requirements. Confirm whether the hosting origin is eligible for Google verification. Review OAuth verification, scope justification and any required security assessment, particularly if restricted data passes through or is stored on servers. Do not start a project, accept charges, enable an API, change CSP or request consent without explicit approval. A test-user exemption would not establish public release eligibility.

A later approved implementation should use a separate short-lived provider adapter, confirm the intended account, show bounded headers and obtain a second selection before a message read. Google raw messages can contain attachments. Prefer selected plain-text parts, enforce sizes before decoding and never fetch remote images or attachment URLs. Keep tokens out of browser storage and URLs managed by this app. No send, write, offline grant, scheduled reads, notifications or transfer of inbox data to the owner service. Support revocation and local deletion separately. Reuse local category review, duplicate checks and manual linking. Keep email evidence separate from employer receipts.

Before an authorized test, plan synthetic fixtures for wrong account, denied and expired access, malicious MIME, moved mail, rate limits, cancel, repeated imports, recipient mismatch and unchanged Tracker. A live pilot needs a separate decision, an approved synthetic mailbox, no test sends, no production applicants and independent verification of the provider's item state.

## References to verify before a pilot

- [Google Gmail API scopes](https://developers.google.com/workspace/gmail/api/auth/scopes)
- [Messages list](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/list) and [message retrieval](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/get)
- [Restricted scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification)
- [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy)
- [Gmail message download](https://support.google.com/mail/answer/9261412)
