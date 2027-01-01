# Phase 2 report · Documents and matching

January 1, 2027 UTC · 0.6.72. Test counts are in [the test report](../TEST_REPORT.md).

## Changed

- **One list of facts.** Profile shows the skills, employers, titles, dates, numbers, schools and certificates found in the active resume, each with the line it came from.
- **Claim check before download.** Every resume and letter is compared with that list. Anything that is not in the resume is named on screen before the applicant downloads or sends. Auto-apply falls back to the original resume wording if a tailored one fails the check.
- **Draft answers.** Apply drafts up to five answers to common questions for the role. Each shows the resume lines it used. Motivation, years of experience and personal declarations are never drafted.
- **Four results for a requirement.** Supported, not found in your resume, check yourself, or not a requirement. Listings without a description are not scored.

## Evidence

| Milestone | Result |
| --- | --- |
| No invented facts on 20 jobs | None in 568 documents made from 142 public postings in two modes |
| 20 of 20 PDFs | Passed on the 20-posting check in 0.6.71 |
| 90% precision on "not found" labels | About 94%. 83 labels on 40 postings, 5 doubtful. One person's reading |
| Answers for sampled jobs | 5 drafts for each of 6 testing postings, no unsupported claim |
| Honest and Aggressive differ on every job | **Not met.** Since 0.6.74 the resumes differ on 16 of 20 testing jobs and the letters on all 20. In the first check they differed on 6 of 20, and on 5 of 9 testing postings. Where they match, the resume had nothing more to add |

Postings and the resume used for these checks stay outside the repository.

## Risks

- The claim check compares words and numbers. It cannot tell whether a true fact is described fairly. The applicant still reads each document.
- The check covers the kinds of facts listed above. A claim of another kind can pass.
