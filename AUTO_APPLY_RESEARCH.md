# Should CareerKit offer Auto Apply?

## December 16, 2026 · Which applications can run unattended?

Start with one employer that can provide a complete job feed and a tested submission route. Ask SmartRecruiters about a job-board partnership in parallel. A profile, an AI model or an MCP connection can help prepare an application. The hiring system still decides whether to accept it.

### What competing products document

| Service | How the applicant delegates work | Limits of the public evidence |
| --- | --- | --- |
| [Tsenta](https://tsenta.com/) and [MCP](https://tsenta.com/mcp) | A click sends a role to Tsenta's cloud. Power allows submission within filters without approval of every job. The MCP client invokes the same account service. | This depends on off-device processing and usage allowances. The pages do not establish an open employer submission API. |
| [Dreamwork](https://www.dreamworkhq.com/auto-apply-to-jobs) and [data practices](https://www.dreamworkhq.com/security-and-data) | Dreamwork lists Greenhouse, Ashby, Workday, SmartRecruiters and iCIMS for Autopilot. It lists Lever for user-initiated Apply. It describes agents, providers and team members handling some account creation, and an email relay. | Portal and workflow coverage differ. Human intervention is possible. Account handling and remote processing would change CareerKit’s privacy model. |
| [Simplify](https://simplify.jobs/ai-auto-apply) | A user picks a supported role for Autopilot to tailor and submit. Copilot fills for the applicant to submit. | The supported-job condition is important. Selection and unattended discovery are different capabilities. |
| [Jobright](https://jobright.ai/tools/ai-job-apply) | The documented autofill flow leaves review and final submission with the applicant. | This observation applies to the cited workflow only. |

These are vendor statements checked on December 16. We did not test paid products, verify individual employer agreements or infer undocumented techniques. No first-party Careerfonia documentation was verified. An applicant can authorize an agent to act on their behalf. That alone does not establish an ATS's terms, permission to republish job text or access to a protected API.

### What the applicant actually sees in Canada

CareerKit's public [feed manifest](https://job-agent.madhukambampatiqat.workers.dev/feed/index.json) was refreshed at 03:53 UTC on December 16. Applying the local title matcher for SDET, Canada and Any time, with the publication and expiry checks, returned 24 results. Two were direct Lever openings at Veeva. Both came from a metadata-only source. The remaining 22 had board links. This measurement is a snapshot of CareerKit's coverage. It is not a count of vacancies across Canada.

The match threshold cannot rank a job without requirements. On a permitted posting, an applicant can explicitly load an eligible Greenhouse description or ask the desktop extension to read one selected page. Keep that text local. Avoid grafting a board description onto a direct opening solely from similar titles. The two jobs may have different requisitions, terms or locations.

### Getting a real submission route

1. **Direct pilot.** Obtain the employer's permission for one named hiring site, eligible jobs, an application limit, approved fields, an expiry and revocation. Ask separately for display and caching rights. Use a synthetic posting and non-production endpoint under the employer's control. Compare a receipt with the employer's test records and check the duplicate count after interruption. [Technical protocol](EMPLOYER_PROTOCOL.md).
2. **ATS partnership.** [SmartRecruiters](https://developers.smartrecruiters.com/docs/application-api) documents a protected partner API for application questions, creation and status. Ask for sandbox access, allowed delegated workflows, per-tenant approval, limits, cost and a browser-safe authorization design. OAuth scope alone cannot grant access to every tenant. If credentials must remain confidential, keep them with the employer. No CareerKit server or secret in the ZIP.
3. **Existing boards.** [Greenhouse](https://developers.greenhouse.io/job-board.html) distinguishes public listing reads from application writes using a secret Job Board key. [Lever](https://github.com/lever/postings-api) limits cross-origin requests and requires an employer administrator's API key for submission. Neither key belongs in the applicant's browser. Continue supervised help and use the employer form for legal declarations, sign-in and verification.
4. **Release proof.** Measure full-description coverage, eligible jobs, accepted test applications, matching receipts, unverified outcomes and duplicates. Require zero unauthorized sends and zero duplicates. Enable only the verified scope in an owner-approved release. A local batch needs its tab and computer available. Fully independent operation during sleep would require another trusted device or service.

### Draft pilot request for the owner

> We are testing CareerKit, a browser-based application assistant. Would your hiring team permit a limited pilot using a non-production requisition and synthetic applicants? We would like to check whether you can share a complete job description for display, accept a small batch of applications explicitly approved by the applicant, reject duplicates and return a verifiable receipt. Please specify eligible jobs, permitted fields, retention and removal terms, the application limit and how to revoke access. We do not need production credentials or any real applicant data.

This draft has not been sent. No employer, paid plan, portal account or production submission was activated.

## Original product proposal · December 13

**Recommendation.** Put Auto Apply inside **Apply**. Let a job seeker prepare up to ten relevant applications from one resume, inspect each draft and decide what to share. Make **Start Auto Apply** a request to prepare drafts. Explain up front that the applicant submits each form on the employer’s site. The most useful first test is whether applicants can prepare a stronger shortlist in less time.

This is a product proposal based on a representative sample of vendor documentation reviewed December 13, 2026. The review did not include hands-on testing or independent verification of performance, employer coverage, interviews or hiring outcomes. The name “Tessenta” likely refers to Tsenta. Careerfonia.com failed DNS resolution and no matching search results surfaced. Careerflow is a separate product.

## What the market offers

Model Context Protocol (MCP) lets an AI client call tools a provider makes available. The provider decides whether those tools can search, prepare documents or submit applications. Connecting an AI client alone tells us little about who authorizes a submission or where personal data goes.

| Product | What the provider describes | Lesson for CareerKit |
| --- | --- | --- |
| [Dreamwork](https://www.dreamworkhq.com/agents) | Individual MCP tools search, tailor, apply and track. A confirmation summary and two-minute token bind approval to an exact version. Separate paid Autopilot offers a match threshold and optional review first. | Tie approval to a specific job and document version. Invalidate it after edits. |
| [Tsenta](https://tsenta.com/mcp) | An AI client connects to an account via OAuth. Single, batch and link-based requests use a cloud submission allowance on supported sites. Power Auto Apply can proceed without individual approval. Resume review is optional and some cases pause. | Show why a job paused and what the applicant must resolve. |
| [Simplify Copilot](https://simplify.jobs/copilot) and [AI Auto Apply](https://simplify.jobs/ai-auto-apply) | Copilot fills from a profile for the user to review and submit. Auto Apply can tailor, fill, submit and track selected supported jobs. | Name the exact action a click authorizes. |
| [LoopCV](https://www.loopcv.pro/apply-with-claude/) and [6figr JobGPT](https://github.com/6figr-com/jobgpt-mcp-server) | Both describe search, submission and status tracking through MCP. LoopCV emphasizes conversational filtering and JobGPT lists custom resumes. | Keep selection, preparation and status connected. |
| [Dice](https://www.dice.com/career-advice/create-your-own-ai-job-search-assistant-with-the-dice-mcp-server) | Its MCP tutorial ranks search results and explicitly instructs the assistant to avoid submitting. | Ranking alone can save review time. |
| [JobCopilot](https://jobcopilot.com/) and [Careerflow](https://www.careerflow.ai/autofill) | JobCopilot offers filters, automatic tailoring and optional review. Careerflow fills from a profile and [advises review before submission](https://help.careerflow.ai/en/articles/10008754-using-the-autofill-feature). | Put document changes and proposed field values where applicants can inspect them. |
| [AIApply](https://aiapply.co/auto-apply), [LazyApply](https://lazyapply.com/) and [JobHire](https://jobhire.ai/) | AIApply describes quiz-based setup and operation after logout. LazyApply promotes high-volume, multi-platform applications in one click. JobHire promotes automated applications. | Submission volume alone cannot establish relevance or accuracy. |
| [Jobright](https://jobright.ai/) and [Teal](https://www.tealhq.com/tools/job-tracker) | Jobright combines matching, tailoring, one-click autofill and insider recommendations. Teal connects extension bookmarks to a tracker. | Let users save and revisit decisions without submitting. |

## What the employer platforms allow

Being able to read a listing does not confer permission to submit. [Greenhouse’s Job Board API](https://docs.greenhouse.io/job-board.html#authentication) requires an employer Job Board API key for application POSTs. [Lever’s Postings API](https://github.com/lever/postings-api#apply-to-a-job-posting) requires a key generated by the account’s Super Admin and imposes application rate limits. [Ashby’s lightweight listing guide](https://docs.ashbyhq.com/using-the-lightweight-job-posting-api-to-list-openings-on-your-site) instructs integrations to link to the hosted application form. Never put employer secrets in a public static bundle. Verify each employer and provider’s terms separately before authorizing automation.

## Where CareerKit can stand out

A QA engineer looking in Canada should be able to tell if “Playwright” in a requisition is supported by an actual line of their resume. Put those two passages side by side, show unverified requirements, and explain the estimate. Let the applicant compare the original and proposed resume before approving. Preserve an empty Canadian result if there is no qualifying opening. A different country, lower threshold or loosely related role needs a deliberate change.

Prioritize this audit trail, account-free local processing, and honest outcomes together. Each is testable. The research cannot establish that a competitor has never offered a similar feature. The alternative of unattended volume would require an always-available executor, permissions for each target, controls against duplicate sends and previously excluded personal data processing. Defer that decision. Sign-in alone does not provide those capabilities.

## Proposed experience

1. **Jobs.** Filter by role, country and posting age. Show source freshness and geographic limits. Explain an empty result and offer to broaden the search without silently changing filters.
2. **Apply.** Rank 1–10 eligible jobs locally, excluding prior applications. For each, show resume evidence, unverified requirements, a proposed resume and a cover letter. Let users edit, skip or pause. Offer opt-in desktop extension autofill on permitted forms. Show the destination and selected fields and documents before sharing. Leave sensitive questions, authentication, verification and the employer’s final Submit action to the applicant.
3. **Tracker.** Keep drafts distinct from completed applications. Record an unverified outcome when confirmation is missing. Never retry an uncertain submission automatically.

No sign-up, hosted profile, remote application agent or MCP service is needed for this approach. The device and browser must be available. Applying while the device is off would require another trusted machine to hold credentials or personal documents and act remotely. That architecture falls outside CareerKit’s privacy and cost constraints. Only public listings may refresh independently.

## How to test the decision

Test two hypotheses with volunteers using synthetic resumes and controlled forms. First, visible evidence may help applicants reject unsuitable matches faster. Compare time to shortlist and the share of shortlisted jobs meeting stated criteria against ordinary keyword search. Second, reviewed drafts may reduce repetitive work. Compare median time to a ready application and corrected fields per form against manual preparation. Count unsupported claims, duplicate attempts and unauthorized disclosures separately. Any such failure should block release.

Keep timings and counts on the test device. Volunteers can share aggregate results deliberately, without resumes, searches, employers or application histories. No tracking scripts are needed.

## December 15, 2026 · Product comparison update

Official public product pages were checked again for this upgrade. These describe their vendors’ claims. No paid trials, sign-ins, live auto-apply experiments or employment outcomes were used.

| Product and public evidence | Relevant experience | CareerKit decision |
|---|---|---|
| [Tsenta](https://tsenta.com/) | Resume review presents changes before sending when enabled. | Link edits to resume evidence, invalidate approval after editing and preserve manual controls. |
| [Dreamwork](https://www.dreamworkhq.com/auto-apply-to-jobs) | Opt-in matching and application automation, with uneven coverage for different types of work. | Show the active mode, eligibility reasons, caps and human steps. Keep search available for casual, student and internship roles. |
| [Simplify](https://simplify.jobs/) and [Copilot](https://simplify.jobs/copilot) | Browser autofill and a separate delegated flow on supported jobs. | Keep document preparation, per-tab form permission and outcome confirmation distinct. |
| [Jobright](https://jobright.ai/) and [autofill](https://jobright.ai/job-autofill) | Recommendations, tailored resumes, profile reuse and professional connections. | Explain skill overlap on cards and use a separate evidence-based document report. No harvesting contact networks. |
| Careerfonia | A secondary extension directory mentions a product with this name. Search did not establish a current first-party product page or permission model. | Unverified. No feature parity, integration or identity assumption. |

CareerKit focuses on the steps a candidate can inspect and correct while their documents stay local. An approved employer may see form values immediately when populated. No current employer integration has been certified for unsupervised submission. Browser operation stops when the device is unavailable.
