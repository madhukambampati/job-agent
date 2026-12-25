# Visa sponsorship classification

AspirantsForYou checks nearby sponsorship terminology and applies contextual rules to classify listings as available, conditional, unavailable or unknown. The displayed source excerpt supports each non-unknown result. A direct negation takes precedence over conditional phrasing. Conflicting positive and negative evidence yields conditional and both observed excerpts. Questions do not establish availability.

Relocation alone, employer registration, sponsor accreditation and general work authorization eligibility do not establish sponsorship for a particular role. Verify the posting and employer requirements. Current matching supports a subset of English phrases and cannot resolve all languages, qualifications or policy contexts. The source's active feed determines verification, with no promise of eligibility or employment.

## Reading Canadian coverage

The sponsorship filter summarizes the active collection before the search filters when its regional index is available. It counts explicit offers, conditional wording, explicit exclusions and unknowns separately. A partially loaded page cannot establish coverage for a whole country. The detail view distinguishes work permit support from Labour Market Impact Assessment (LMIA) support for Canadian jobs.

These values come from the public text available for each opening. They are not government records of approved LMIAs. A missing description, a requirement to hold a permit or a mention of an LMIA exemption alone leaves support unspecified. Zero offers found means the available text did not establish any offers. Confirm current terms in the original posting.

For example, a position explicitly eligible for visa sponsorship is conditional. A statement that the employer cannot consider candidates requiring sponsorship is unavailable. A service provided to immigration clients does not establish support for an employee. The public collector inspects up to 60,000 characters of permitted source text. If an explicit claim falls beyond the published 12,000-character excerpt, the detail record can retain a short supporting quote. Reindexing rechecks preserved quotes. The compact index stores classifications, with supporting excerpts kept on the detail page.

Run `node --test --test-isolation=none scripts/sponsorship-coverage.test.mjs` to check missing data, segmentation, quoted evidence and reindexing.
