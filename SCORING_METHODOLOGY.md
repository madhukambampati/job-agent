# Scoring methodology

**Estimated resume-to-job match score.** This browser-side estimate measures how much of the available job description can be supported by text in a resume. The employer may use different criteria. A gap means CareerKit could not establish a match from the document. Applicants should verify the underlying requirement before revising their resume.

## What earns credit

CareerKit looks for distinct skills, credentials, education and stated years of experience. It retains excerpts from the description and the resume for review. The same criterion counts once, at its strongest detected priority. A list such as “Java, Ruby or Python” or “Go/Rust” counts once and accepts any listed choice. Adjacent skills such as Selenium for Playwright and exact title matches can provide context but earn no bonus.

The vocabulary groups specific synonyms and inflections, including GCP and Google Cloud, “debugged” and “debugging,” and “tested APIs” and “API testing.” Resume quotes preserve the wording the applicant used. End-to-end quality engineering and E2E test suites can support an end-to-end testing requirement. An unrelated use such as E2E encryption receives no credit. An explicit shared noun such as “mobile and API testing” supports both test categories. Similar spellings alone earn no points.

Experience limits apply to the stated field. For example, “4 years in test automation using frameworks such as Playwright, Selenium or Cypress” checks four years in test automation, then checks the tools as alternatives. A separate duration for a specific tool remains a separate requirement. The match summary shows the evidenced choice. Expand the evidence to see the full source phrase. Java and JavaScript remain separate skills.

| Criterion | Points |
| --- | ---: |
| Explicit requirement or required-section item | 4 |
| Stated years, education or credential unless marked preferred | 4 |
| Other detected skill | 3 |
| Preferred or optional criterion | 1 |

CareerKit divides the points with supporting text by the total available points and rounds to the nearest percent. The most restrictive applicable ceiling then applies.

| Evidence limit | Maximum |
| --- | ---: |
| Fewer than five distinct criteria | 79% |
| One unverified must-have | 69% |
| Two or more unverified must-haves | 59% |

These limits are product heuristics. For example, ten matched ordinary skills earn 30 points. With an unverified mandatory certification and a 10-year requirement supported only by an 8-year claim, the raw fraction is 30/38. The two gaps limit the displayed estimate to 59%. A description with no comparable criteria receives no score.

## Evidence limits

- The matcher removes email and link tokens before examining the surrounding text. It separates clear statements of contrast and local qualifiers. In “Used Python but never used SQL,” Python earns credit and SQL remains unverified. A negative or ambiguous mention, a shorter duration or a different certification level may appear as a quote for manual review. These quotes earn zero points.
- A single positive statement must meet the stated experience minimum and any recognized technology or domain in that requirement. The lower bound of a range is used. Separate roles, overlapping dates and repeated claims are never added together. CareerKit does not infer experience from dates.
- ISTQB Foundation and Advanced are distinct. A course, an exam in preparation, a negative statement or a goal is insufficient evidence for a completed credential. Named degree fields and levels are checked where recognized. Some unrecognized explicit requirements remain open for manual review.
- A positive mention cannot establish proficiency, the authenticity or validity of a credential, or the employer's acceptance of an equivalent degree. Section headings, lists, qualifiers, profession-specific vocabulary and abbreviations are interpreted with English-language rules. Unusual layouts, incomplete source excerpts and ambiguous phrasing can affect matches and gaps. Up to 200 distinct criteria are evaluated.
- Repeating a recognized term in the resume adds no points. A missing qualification is never supplied by the scorer. Review any suggested edits against the original document before sharing them.

## Jobs and the review queue

Jobs uses unweighted **term coverage** for fast local filtering. The compact regional index contains distinct skill terms and omits most of the description, priority language and qualifications. A single covered term can yield 100% coverage without establishing a full match.

The review queue uses compact terms to prioritize up to five pages, then evaluates available descriptions with the weighted rules and ceilings above. The minimum score applies to that second pass. Results sort by score, recency and stable ID. Unscored roles come last and only appear at a zero threshold. Each application starts from the selected base resume.
