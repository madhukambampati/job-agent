# Changelog

## 0.6.79 · Local candidate

- Jobs and Apply can now match an exact Lever URL to a separately authorized employer publication. The release list is empty. Ordinary Lever applications still require the applicant to submit on the employer site.
- Recheck prior sends, including uncertain outcomes and alternate job-board URLs, at the final handoff. Keep receipts attached to the original record.
- Compare a new estimate with the saved Tracker score. Allow an explicit update for a matching, unsent local draft. Preserve submitted history.
- Paste a work question into the draft review for an editable answer with source lines. Decline unsupported questions and avoid turning other people's work or learning goals into personal claims.
- Aggressive tailoring can reorder complete, independent summary lines from a PDF. It keeps the introduction and original evidence.
- Open unread recruiter messages for the right application from Tracker. Only suggest a sender’s display name after reading that linked message. The applicant decides whether to use it in a draft.
- Check Remote OK timestamps against receipt time so a valid response generated during collection is not incorrectly treated as future data.

## 0.6.78 · Local candidate

- Review time limits are visible, uncertain deliveries keep the lookup information needed for receipt recovery, and a company-only Gmail match no longer confirms delivery.
- Tracker highlights relevant unread messages and offers local review of a licensed hiring-team export. A proposed Monid search contains the company domain and role filters only.
- Profile supports encrypted file transfer with review before restore. Optional account, Gmail read and Monid adapters remain isolated from the public build.
- Added a 48-hour queue window, company holds, a plan summary and rotating page selection. Time-limited authorized Lever boards can opt into bounded pagination.
- Static verification now checks the notification worker, both icons and install manifest against their exact public sources.

## 0.6.77 · Local candidate

- Keep eligible cached jobs, show source snapshot age when supplied and distinguish validation failures from a shared provider cooldown. A 429 on a file request also suspends scheduled reads on the same provider.
- Employer links only shows jobs with missing hours or workplace information below confirmed matches. Remove the unconfirmed filter to require stated terms. Known conflicts stay excluded.
- Apply keeps typed values, clears imported values when the link is cleared, and explains manual entry for unsupported links.
- Short generic descriptions can stay unscored even with several keywords. Match database validation examples and wrapped criteria. Screen out unverified and third-party examples when drafting. Optional saved employment examples show the source text and line.
- The extension recognizes more contact labels, rechecks fields at fill time and avoids submit controls in custom lists. Applicants still submit on the employer site.
- Start with the resume picker on Jobs. Tracker surfaces the next action and explicit follow-up dates.

## 0.6.76

Fixes from the fourth QA report.

- **Paste a job link and the details fill in.** In Apply, a public Greenhouse or Ashby link loads the title, company and full description. What you typed yourself stays. Other sites still need the description pasted.
- **Years of experience** now count for "test automation" when your title says automation, such as "QA Automation Engineer with 8 years".
- **Data validation** is recognised when your resume says you validated data or a database, or did SQL or backend validation.
- **No more half sentences** such as "is wrong." listed as a requirement when a posting breaks a line in the middle of a sentence.
- **Very short descriptions** show the terms found and ask for the full posting. They no longer show a percentage.
- **Aggressive tailoring** now says plainly when it moves summary sentences.

## 0.6.75

Fixes from the third QA report.

- **Cover letters for jobs outside your field** no longer fill space with general advice. They name what the job asks for and your resume has, then show your examples.
- **Better example choice.** A posting that only calls its company "AI-first", or says it uses AI in hiring, no longer moves AI work to the top of your letter.
- **Weak match notice.** Below 50%, the match report says how many of the job's requirements your resume shows and links to closer jobs.
- **More skills recognised.** "Unit, API and UI tests" counts as unit testing, and code or merge request reviews count as code review.
- **Requirements are no longer cut off** at "i.e." or in the middle of a word.
- **Opening the same job again** points to its draft in Tracker. It used to say the company limit was reached.
- **Draft answers** are now called "Draft answers to likely screening questions", so they are easier to find in Apply.

## 0.6.74

Fixes from the second QA report.

- **Honest and Aggressive are different now.** Honest moves matching rows and bullets up. Aggressive also puts the matching tools first in each skill row, leads the summary with what the job asks for, and uses up to five examples in the letter. If the resume still comes out the same, the page says so.
- **Better cover letter opening.** It starts with the job, who you are and which of the posting's skills your examples show. General advice no longer fills the page when you have real examples.
- **No extra keyword line** under a summary you wrote.
- **Working profile links.** A bare "LinkedIn" or "GitHub" in the resume header becomes the address saved in your Profile. If none is saved, the page asks for it.
- **Already applied is a stop, not a warning.** The employer form stays closed for that job, even when the earlier record came from another site's link.
- **Why a skill is not counted.** Each one now has a short reason. What the employer sells is no longer read as a requirement.
- **Older drafts** with a shortened name are marked in Tracker.

## 0.6.73

- **French forms.** Your approved answers now fill French questions about name, email, work permit, sponsorship, salary and where you heard about the job. Lists in French and English work too.
- **More question wordings** for work permit, sponsorship, age, referral, salary and start date. A question that adds another condition still comes to you.
- **Street address and postal code** are optional in Apply, Settings and in Profile. They go only to employer forms that ask for them.

## 0.6.72

- **Claim check.** Before you download or send, each resume and letter is compared with your resume. Any skill, number, employer or date that is not in it is named.
- **Draft answers.** Apply drafts up to five answers to common questions from your resume lines. Profile lists the facts it found.
- **Clearer match results.** A requirement is supported, not found in your resume, or left for you to check. Benefits and company text no longer count as requirements.
- **Replies.** Interview, assessment, offer and rejection emails are recognised in more wordings. If you use the Gmail script, copy it again from Apply, Settings.
- **Follow-up.** Tracker suggests a date five weekdays after you apply. **I sent it** records your message.
- **Apply limits.** 5 a day by default and up to 50, and one application in 30 days for each company. You can change the days. Apply shows your use, the steps of each application and results by application system.
- **Disconnect other devices** in Apply, Settings removes a lost phone or laptop.
- Added reports for phases 2 to 5, [a runbook](docs/runbook.md) and [a release note](docs/release-note.md).

## 0.6.71

- **Stop everything.** One switch in Apply, Settings stops single applications, approved forms, Auto-apply and the extension queue. Nothing is checked or sent until you turn it on again. An application that was already submitted cannot be called back.
- Added [a build plan](docs/build-plan.md) against the phased brief and [the phase 1 report](docs/phase-1-report.md).

## 0.6.70

- **Open form.** The button is now a normal link, so the employer page opens in a new tab in every browser. The outcome step keeps a link in case it did not.
- **Resume modes differ.** Honest moves the skill rows and work the job asks for to the top. Aggressive also reorders the summary for the job and names more matching skills. Neither adds a claim. A single leftover skill is no longer added under a written summary.
- **Cover letters.** The letter starts with your name, contact line and date, then says which job it is for. Addresses printed in a resume or letter are clickable in PDF and Word. A normal bullet is no longer split across pages.
- **One name.** If your resume shows an initial and your profile has the full name, both documents use the full name.
- **Application details** now include saved work permit answers to copy yourself and a button that copies the letter text.
- **Tracker** points out a leftover draft of a job you already applied to and can merge the two.
- **Matches.** Named test frameworks count as evidence for test frameworks, and risk-based testing is shown next to risk management. When nothing meets your target, you see the closest jobs.
- Answer errors name the line and show an example. Resume import reads LinkedIn and GitHub links printed on one line. File size limits say what each limit is for.

## 0.6.69

- **Lists on employer forms.** The desktop extension can now choose your saved country, province, city and answers from lists that open when clicked. It chooses only an option that matches your saved value. Anything else is listed for you to finish.
- **Match shown.** Applications that Auto-apply chose now show how well the job matched your resume.

## 0.6.68

- **Copy my profile.** Open the desktop extension on this site and it can copy your saved details, answers and approved resume file, so you no longer type them twice. You see the list before you save it. Work permit, legal and identity answers are not copied.
- **Address, province and postal code.** Save them once in Profile. The extension writes the province the way each form asks, such as ON or Ontario. A list without your province is left to you.
- **I submitted it.** After you send a form yourself, mark it in the extension. It warns you if you open the same job again, and Tracker opens the application as a draft for you to check and save.

## 0.6.67

- **Auto-apply limits.** Choose job titles, remote, hybrid or on-site, the type of job, the lowest yearly pay in CAD and the lowest match with your resume. A job whose employer does not state one of these stays in, so check it before you approve. With a lowest match, a job without enough detail for a score is left out.
- **Auto-apply leaves out companies you are talking to.** It skips a company with an interview, assessment or offer in the last 30 days of reply alerts, or at that stage in your Tracker.
- Auto-apply shows what its recent checks found, started and left out, and a summary of the last 7 days.
- **Fill this form.** On Workday, Workable, BambooHR, SmartRecruiters, iCIMS and more application sites, the desktop extension reads the open form when you ask, shows each value and fills only what you select. Work permit, legal, identity and consent questions are left to you. It never presses Submit.
- **Receipt emails.** The Gmail script can now report a receipt or a waiting code, without the message or the code. A receipt updates an application whose result was unknown when it is the only one at that company.
- **Find hiring manager** shows a recruiter or a contact address printed in the job posting, with the sentence it came from. Message drafts can name skills that your resume and the posting share. An email opens as a draft in your own mail app.

## 0.6.66

- **Auto-apply can ask you first, and now does by default.** It finds new matching QA jobs at the companies you follow, fills each form and waits up to 24 hours for your approval. Your phone and computer can be off. **Submit without asking** is a separate choice. Auto-apply stays off until you start it.
- **Phone alerts.** Turn them on under Apply, Settings. A connected device gets an alert when a form is ready for approval, asks something or meets a human check, or when a new employer reply is found. The alert names no job or employer.
- Turning Auto-apply off also deletes forms that still wait for your approval. An application you already approved goes on. Changing your settings keeps waiting forms.
- The site can be added to a phone's Home Screen. On iPhone, alerts need this.

## 0.6.65

- **Remember these answers for other jobs.** When an employer form asks something new, you can save your answer and the next form that asks the same question gets it. It is off until you tick it. Pay, notice, legal and personal questions, and questions about one office, team or role, are never saved this way. Apply has a **Saved answers** list under Settings where you can remove any of them.
- Missing answers no longer depend on one browser tab. With the completed form shown before sending, the private service keeps your reviewed files for up to 24 hours while it waits. You can answer from any connected device, then approve the completed form. Cancel deletes the files at once.
- Saving an answer no longer cancels another reviewed job that waits for you.
- Answers to employer questions can be sent only by your own tap, not by a script click on the button.

## 0.6.64

- You can see the completed form before it is submitted. The private service fills the employer's form, stops before Submit and shows every answer as the page holds it, plus optional questions left blank. **Approve and submit** sends it only if the form fills in the same way again. Otherwise it comes back to you. A waiting form is deleted after 24 hours. Turn this off in the review to keep the shorter flow.
- A question that appears only after another answer no longer stops an application. The service and the laptop extension read the form again, ask you for a missing answer and continue.

## 0.6.63

- Apply asks fewer repeat questions. Your approved answers about the right to work in Canada, sponsorship, where you live, pay, start date, employer and name now cover more wordings, including some English and French pairs.
- A question with an extra condition is still yours to answer. So are legal names, work status in another country, subsidiaries, relatives, background checks and non-compete terms.

## 0.6.62

- Jobs from employers that show Greenhouse openings on their own site are now in the list, such as Okta, Konrad, T2 Systems, Stripe and Dropbox. They work with one-tap Apply. Greenhouse and Ashby jobs in Canada go from 818 to 990, and testing roles among them from 37 to 49.

## 0.6.61

- More Canadian jobs. The Canada list grows by about 1,280 openings, from about 2,010 to about 3,300, with 173 more employers.
- More testing jobs. A testing role now stays in the list for up to 180 days while the employer's own board still lists it. Older ones are labelled **Older than 30 days**. Testing roles in Canada go from 98 to 161. 37 of them are on Greenhouse or Ashby, up from 12.
- Jobs at Veeva Systems no longer show a page error as the company name.

## 0.6.60

- **Find hiring manager** now reads the employer's public posting for Greenhouse and Ashby jobs. When it names the person or title the role reports to, that appears first with a LinkedIn search, and a named person is added to the message. Nothing is guessed. Your own entry is never replaced.

## 0.6.59

- Employer questions about skills and experience now show the matching lines from your own resume. **Use as a draft** puts those lines in the answer box for you to edit. A skill the resume does not mention is named, so it is not claimed by mistake.
- Years of experience are never counted for you. Questions about work permission, pay, consent, background checks, relocation and motivation show no lines and are still yours to answer.

## 0.6.58

- Apply asks fewer repeat questions. Approved details now also fill English and French contact labels, a combined city, province and country field, more wordings for start date and notice, and yearly pay when the saved answer names the same period.
- Legal names, skills, experience and declarations are still asked. A different pay period or country is never filled from a saved answer.

## 0.6.57

- Apply → Jobs now lists companies on supported forms that are hiring testers in Canada today, with their openings. Add one or all of them. Jobs already applied to are left out, and no company is added by itself.
- The submission note appears once above the list instead of beside every job.

## 0.6.56

- Jobs no longer shows the same opening twice when a job board repeats an employer’s own posting. The direct posting stays. Separate openings with the same title are all kept.
- The owner sign-in is now one closed line. Visitors no longer see a GitHub prompt on Apply.

## 0.6.55

- When an employer asks for a human check or an emailed code, Applications and the progress window now list the last steps in order: check your email, save the prepared files, open the form, finish the check, then update Tracker. The answers given for that job are shown there. The app never asks for the code.
- The prepared resume can be downloaded after an emailed code too.
- The job list can now be refreshed by Cloudflare's own two-hour schedule. It starts working once the owner adds a private build address. GitHub's schedule stays as a backup.
- A new release also refreshes the job list when it is older than 100 minutes.

## 0.6.54

- Fixed 1-tap Apply with a reviewed resume on Greenhouse. The real form replaces the upload box with the file name once a file is attached. The app then looked for the box, did not find it, and stopped with "Check the selected documents". Every tailored Greenhouse application was affected.
- Fixed Greenhouse forms that have no cover letter field. After the resume was attached, the form was no longer recognised.
- Before Submit, the app checks that the form still shows the name of each approved file. If a file was removed, nothing is sent.

## 0.6.53

- 1-tap Apply now recognises the confirmation pages that employers really use. On 60 public Greenhouse confirmation pages, the old check knew 32 and the new one knows 57. Before, a sent application could be shown as "unverified". Unclear pages still stay unverified.
- When an employer asks for a human check, Applications shows "Open form" and lets you download the tailored resume and cover letter you approved, so you can finish the form yourself. The files stay in that tab for up to an hour.
- When a form has no place for a cover letter, "Try again without the cover letter" sends the rest of what you approved.
- Added an optional choice, off by default: agree that the employer may store and process your data for that one application, when its form requires it. Keeping data for future jobs, sharing it and marketing are still asked every time.

## 0.6.52

- Fixed 1-tap Apply for Ashby. On real Ashby forms the Submit button sits beside the fields, not inside their panel, so every prepared application stopped with "the form changed" before Submit was pressed.

## 0.6.51

- On a connected device, Apply now loads the job description by itself. The sheet opens with a match score, an honestly tailored resume and a cover letter written for that posting. Before, jobs from company lists had only a title.
- If the description cannot be read, or its title does not match, the sheet works as before and you can paste the text.

## 0.6.50

- Added recent on-site, hybrid and remote jobs in Canada from about 780 reviewed employer boards on Greenhouse, Ashby, Lever, Workday and SmartRecruiters. Each job links to the employer's own form. In a trial, the Canadian list went from 275 to about 1,550 openings before the new Himalayas searches.
- These jobs show the title, employer, location, date and any listed pay with a stated period. The description stays on the employer's page.
- Testing roles come first, one employer cannot fill the list, and jobs leave the site when the daily file is two days old.
- Each data credit now names its own licence.

## 0.6.49

- Added recent remote jobs in Canada from every occupation, through the permitted Himalayas API. A trial collection raised the Canadian list from 275 to 715 openings and those with a listed salary from 61 to 296. Each new job has a full description.
- The testing searches run first and stay complete. If the wider list stops early, earlier listings are kept.
- When the feed nears the site size limit, the oldest listings outside Canada are left out instead of failing the update.

## 0.6.48

- Redesigned every page around one idea, a job as a ticket. Each page opens on a coloured band, each job is a ticket, and the tear-off stub holds its next action. New typeface, colours, icon and share image, in light and dark.
- Jobs on desktop keep steps, filters and the resume at the side and the list in the main column. On phones the jobs start higher, and the feed date and saved searches sit below the list.
- Added a short motion sequence to the home page. The sample ticket fills in, its stub tears off and a paper plane flies to the heading. Saving, opening a job and pointing at Apply get small movements. All of it is off when the device asks for reduced motion.
- Restyled the extension popup and pages to match.
- Removed the old landscape artwork and typeface.

## 0.6.47

- Added **Employer questions** in Settings. The owner reads and answers the required questions of followed Greenhouse employers before applying. Each answer is kept for that employer and used only when the question and choices are the same. Nothing is preselected or suggested.
- Added optional facts for an unrestricted right to work in Canada, no referral and the current employer. More wordings of the existing facts are recognized. A posting's "the country you are applying in" means Canada only for a Canadian posting.
- When an application stops for questions, the owner can choose to reuse all of those answers at the same employer. The choice is off by default.

## 0.6.46

- Settings suggests 26 more employers with open Canadian jobs on a supported form, checked on December 31, 2026. They are followed only when the owner adds them.

## 0.6.45

- Added **Find hiring manager** to applied jobs in Tracker and Apply. It opens LinkedIn and Google searches for the likely manager and recruiter, drafts a short note or email from saved facts, and saves the contact and follow-up date. The applicant checks the person and sends the message.
- Added **Reply alerts from Gmail**. A read-only script runs in the applicant's own Google account about every 15 minutes and emails an alert for interviews, offers, assessments, rejections and replies. No mail reaches this site.
- The owner's connected site can also list those replies. The script's own key can read company names and report a company, type and time. It opens nothing else.
- Follow up to 45 companies instead of 30. Settings suggests employers with a Canadian job in today's public feed.
- Fixed the owner sign-in test on the headless browser used by GitHub.

## 0.6.44 · Local only

- Fixed a 0.6.43 regression in the private owner queue. Saving changed settings stopped every waiting automatic job, blamed the employer's form and kept the job marked as tried, so it was never chosen again. Waiting jobs are now released to the new plan. Nothing prepared from old settings is sent.
- Show why an automatic job was stopped after a pause, stop or settings change.
- Blocked host lookup and proxies in all browser suites. Request interception alone let preconnects and popups leave for real employer and job board hosts.
- Run the owner sign-in suite with the other browser suites. It builds its own temporary owner site.

## 0.6.43 · Local only

- Made the employer's handling of the resume and letter visible before approval. Added receipt lifetime, dispatch-claim and paused-upgrade checks for the optional Lever host.
- Bounded delayed Outlook callback and provider reads, preserved selection consent and checked repeat imports against linked Inbox records.
- Prevented stale private owner decisions from advancing after pause, stop or replacement. Documented the gap between offline practice and real applications. No public integration was activated.

## 0.6.42 · Local only

- Added the separate [offline Auto Apply rehearsal](AUTO_APPLY_SIMULATION.md) and checks excluding it from website releases.
- Rechecked Lever host authorization at upload, reservation, dispatch and receipt release. Direct custom adapters now need a synchronous final dispatch claim.
- Enforced Outlook read deadlines even when a tab is delayed. Clear address and consent if a popup cannot open.
- Kept all public employer and Outlook connections disabled.

## 0.6.41

- Restore document preparation on an unsent job board draft. Keep uncertain outcomes on the application history path.
- Keep the job and status visible on narrow Tracker cards when receipt recovery cannot save. Explain that Tracker has no saved confirmation.
- Restore the real loopback Tracker route in the Inbox regression. Cover consent cancellation, interrupted Outlook reads, employer revocation, exact resume bytes and scheduled refresh boundaries.
- Recheck authorization before reading and disclosing a delayed Lever receipt.
- Preserve a verified reference on screen if saving the lookup to Tracker fails. Keep duplicate protection and the original lookup window.
- Align the Outlook controls, worker and static callback with one explicit build setting. Added [independent sandbox checks](PILOT_CHECKLIST.md). No provider activated.

## 0.6.40 · Local, unpublished

- Added receipt checks in Apply and an optional local record for a manual handoff. Protected pending outcomes against unrelated extension imports and checked for previous attempts again before an owner request.
- Hardened employer pause, throttling and admission deadlines. Added regression coverage for the complete employer pilot wrapper through Tracker using a stub provider.
- Bound selected Outlook mail to the returned headers, tightened quoted-reply suggestions and removed implicit links to a filtered application.
- Stopped repeated feed reads on local matching failures. Public send permissions and Outlook remain disabled. Auto Apply is deferred.

## 0.6.39 · Local, unpublished

- Stage one approved application and its no-retry marker as one local Tracker update. Preserve receipt checks across notes and distinguish the source of confirmation.
- Gate employer-side Lever dispatch on scanning, independent approval and capacity. Add a default-paused ledger, aggregate counts and disconnected-response handling.
- Keep selected Outlook MIME parsing inside the temporary worker. Stop on access and provider failures. Clear pending reviews on reset.
- Add offline release verification and a staging and rollback guide. Retain empty public grants, existing owner controls and deferred Auto Apply.

## 0.6.38 · Local, unpublished

- Check the approved Lever site, posting and title before passing on reviewed materials. Add an optional private employer ledger and receipt lookup after interrupted delivery.
- Show manual fallback when the browser lacks the safeguards for sending. Remove the extra tracking button that could create a blocking draft.
- Let applicants select which Outlook headers and messages to read on a configured site. Disambiguate repeated job titles with a unique matching receipt. Keep Tracker statuses independent.
- Add an offline build check and an employer and mailbox validation guide. Leave Auto Apply and private access unchanged.

## 0.6.37 · Local, unpublished

- Open a per-job review for protected Apply and follow the actual worker result, including missing questions and uncertain receipts.
- Add a disabled employer-side Lever intake and tighten receipt and duplicate handling.
- Add read-only mail folder scans, reviewed message linking and a disabled Outlook connector.
- Exercise the Inbox and controlled submission paths in Chromium. Give the existing single CI job more time for verification.

## 0.6.36 · Unpublished

- Add an individually authorized, receipt-checked website submission option for approved employers. Only a synthetic employer is configured in tests.
- Require a positive, job-specific acknowledgment in the private Greenhouse and Ashby path. Carry the source and timestamp into Tracker.
- Link selected messages to Tracker in a local Inbox, with reviewable categories, search, backup and deletion.
- Correct the draft-only browser regression assertion. Document [operating costs and discovery rights](DISCOVERY_AND_COSTS.md). No billing, provider setup or production permissions added.

## 0.6.35 · Published as e005bda

- Show the actual form route before opening a job. Prefer reviewed Chrome assistance on compatible connected forms. Explain blank Pinpoint forms and preserve the reviewed files for manual completion.
- Return progress and a user-approved receipt preview to the originating review. Check the job and unchanged documents before updating Tracker. Distinguish drafts, unknown results, self-reports and observed receipts.
- Keep the private owner service and scheduled application behavior unchanged.

## 0.6.34 · Deployed

- Open Apply without loading the queue or document editor first. If either fails, return to the job without clearing saved data. The resume reader loads on file selection.
- Isolate the extension checksum widget from the Help page and test unavailable optional scripts during Apply navigation and reload.

## 0.6.33 · Released December 30, 2026 · 729a23f

- Start a direct application from Jobs with the default resume, local profile and reviewed answers. Keep GitHub access within owner settings.
- Add three evidence-based tailoring modes, a cover letter and per-job answer prompts. Distinguish drafts, manual completion, confirmed outcomes and unverified attempts.
- Keep the owner's approved original fast path and add optional per-job file review with guarded question recovery on eligible Greenhouse and Ashby forms.

## 0.6.32 · Local candidate · December 30, 2026

- Offer the owner a direct GitHub sign-in on Profile and Apply when configured. Eligible job cards can remember a selection through setup.
- Rename the owner action to Apply, including the menu and history display. Preserve existing URLs, stored records and browser keys. Prioritize the real employer action over optional draft tools.
- Refresh Jobs with a lightweight landscape, compact phone controls, a collapsible checklist and side-by-side desktop details. Keep the approved application file distinct from the resume used for match estimates.
- Keep the selected original and contact edits in their tab during verification. The owner can approve the default resume and original attachment with one profile save.
- Pause sign-in and save during parsing. Clear the current approval checkbox when replacing a file, including when that replacement fails.
- Keep the original invitation route working for existing devices. Manual application links stay available to everyone. No change to application limits or Auto-apply.

## 0.6.31 · Local candidate · December 30, 2026

- Prioritize eligible one-tap jobs and employer destinations on Recommended. Reuse those actions in the Apply shortlist.
- Keep publisher links visible, add a direct employer filter shortcut and recognize public Pinpoint destinations for manual use.
- Keep the next step visible while reviewing optional documents. Offer ready records a way to continue in Tracker. Existing files, consent and application outcomes are preserved.

## 0.6.30 · Local candidate · December 30, 2026

- Added optional owner verification via GitHub in Profile. It stays off until configured and approved.
- Combined owner activation, contact details, explicit screening choices and the original resume upload in Profile. Eligible job cards send on one deliberate tap.
- Checked profile and resume changes before submission. Existing independent settings and the original invitation route remain usable.

## 0.6.29 · Released · December 30, 2026

- Replaced manual private-code entry with a one-time owner invitation. Connected Jobs tabs pick up setup changes automatically.
- Kept supported Greenhouse and Ashby jobs ahead of scheduled Auto-apply settings. The card and detail share a pending action and update as the service works.
- Added strict routing for legacy Greenhouse board addresses, checked posting identity again at submission and rejected mismatched confirmations.
- Tracker checks outcomes when opened directly and preserves the queued filename and outcome date. No extra submission is needed to refresh a status.

## 0.6.28 · Local candidate · December 30, 2026

- Combined verified openings from followed Greenhouse and Ashby companies with public Jobs on paired devices. Kept employer failures isolated and removed duplicate postings by employer and posting ID.
- Reused saved search preferences on 1-tap Jobs and separated incomplete listings from confirmed matches. Preserved independent Auto-apply rules.
- Retained a selected posting through setup for up to 30 minutes. The application still requires a fresh tap after verification.

## 0.6.27 · Local candidate · December 29, 2026

- Added a four-step start, Canada defaults, remembered filters, QA title synonyms and labelled search alternatives.
- Added age warnings, posted pay, eligibility and evidence details, with a single primary action based on the portal, device and setup.
- Shared the confirmed default resume across Profile, Apply and Resume Studio. Protected unsaved work during cross-tab preference changes.
- Tightened question matching for individual declarations and pay or notice conflicts. Existing duplicate checks, 1-tap tabs and Auto-apply schedule remain in place.

## 0.6.26 · Release candidate · December 29, 2026

- The 1-tap page now has three tabs: Jobs, Applications and Settings. Jobs opens with matching jobs from the suggested employers, so nothing has to be added first. Filters, Auto-apply options and the import are folded away until needed.
- An application that needs an answer shows a link on the Jobs tab and a count on Applications. A reload keeps the open tab.
- Connected devices no longer see two kinds of automation. 1-tap Apply takes the place of Autopilot in the menu, and the Dashboard keeps extra activity under one heading. The Autopilot page stays reachable from Settings on the 1-tap page. Other visitors see no change.
- Jobs that 1-tap supports say so on the card.
- Private **Already applied** list. The owner can import applications made with other tools from a CSV file. The list also takes in 1-tap results and dated Tracker records.
- The same posting is never sent twice, whichever address it has. A job with the same title at the same company shows **Same title applied** and needs a deliberate **Apply anyway**. Auto-apply skips both and lists what it skipped.
- A pasted link whose form shows a known title stops before Submit.
- The Dashboard and the 1-tap page show Applied, In progress, Needs you and Failed on the owner's connected devices. Failed jobs no longer mix with jobs that need an answer.
- **1-tap Apply** now appears only on jobs that the private service can finish with every device off, which are Greenhouse and Ashby. The **Apply on laptop** button is gone. Lever and Workday jobs show **Open form**, which the owner can fill with the extension.
- **1-tap jobs only** filter on Jobs for connected devices. Company jobs hides applied jobs and employers with their own forms by default.
- Company jobs can check the public Greenhouse and Ashby lists of employers in the private Already applied list and follow those with a Canadian testing job. TTC Global, Zafin and Kaseya join the suggestions.
- Auto-apply can pause and resume. A pause keeps the settings and stored resume, cancels waiting auto-apply jobs and checks nothing.

## 0.6.25 · Released · December 27, 2026

- Private laptop queue for Lever and Workday. The owner taps **Apply on laptop** on any connected device, and Chrome on the laptop collects the job within a minute or two while it is running.
- Lever: the extension fills the form in a background tab and presses Submit. It returns unknown required questions to **Needs you** and leaves the filled form open at a human check.
- Workday: the extension opens the job. After the owner signs in, it fills contact details, the resume and saved answers on the steps it can read, and never presses a button or touches sign-in, disclosures or self-identification.
- The queue is off until the owner connects it in the extension's settings. Chrome asks for access to Lever, Workday and this site at that point. Other visitors see no change.
- A pasted Lever or Workday link now works on the 1-tap page. **I submitted it** records a job the owner finished by hand.

## 0.6.24 · Released · December 27, 2026

- Private auto-apply. The owner turns it on once, after seeing which jobs match. It then checks followed companies every 3 hours and applies to new Canadian QA jobs with every device off, within a daily limit and two a week for each company. Turning it off deletes the stored resume and answers.
- 1-tap now works for employers that show Greenhouse jobs on their own site, such as Okta and Konrad.
- A question about working in Canada without sponsorship is answered when both saved facts cover it.
- On the owner's connected devices, jobs without 1-tap say **Prepare documents** instead of **Apply**.

## AspirantsForYou interface update · December 26, 2026

- Added a collapsible sidebar, a five-item phone navigation bar, new light and dark themes and locally hosted typography.
- Find Jobs now has a split preview on desktop, a focused detail view on phones, and quick access to filters, saved searches, source information and matching. Phones and small tablets start with ten visible jobs and skip the desktop background images.
- The Dashboard surfaces local matches and upcoming dates. Tracker brings together board, list and calendar views.
- Autopilot and the document tools now show draft progress, evidence, zoomable previews and reversible resume selection. Changing the resume requires a fresh review.
- The website keeps the existing storage format, extension protocol, employer handoffs and private 1-tap permissions.

## 0.6.23 · Release candidate · December 26, 2026

- Private 1-tap asks fewer questions. A new **I live in Canada** box answers questions about living in Canada, and the saved city answers typed "where are you located" questions. Sponsorship questions that name no country use the saved answer only on jobs in Canada alone.
- Word resumes keep the web address behind a bare "LinkedIn", "GitHub", "Portfolio" or "Website" link, as PDF resumes already did.

## 0.6.22 · Released · December 26, 2026

- **Company jobs** on the private 1-tap page. The owner adds a company by name or link and sees its open jobs live from the employer's public Greenhouse or Ashby list, with filters for software testing and Canada, a **New** mark and **1-tap Apply** where the form is supported.
- Fixed Ashby multiple-choice questions. The cloud form reader missed their question text and treated required ones as optional.
- A saved right to work in Canada now answers "entitled to work in Canada or the US". Questions about the US alone, both countries, or sponsorship still go to the owner.

## 0.6.21 · Released · December 26, 2026

- Private **1-tap Apply** for the site owner. One tap on a direct Greenhouse or Ashby job sends it to the owner's Cloudflare service, which fills the form and presses Submit, even after the site is closed.
- It stops before Submit at an unanswered required question or a human check, and lists the job under **Needs you**. Answers are saved on the device and reused for the same question.
- The service keeps the resume and answers only until the attempt ends. Results update Tracker.
- Other visitors see no change. Lever refuses cloud browsers, so Lever jobs keep the normal Apply flow.

## 0.6.20 · Released · December 26, 2026

- The StoreSignal source accepts smaller holiday samples after checking the publisher's stated row count. It had rejected every sample since December 25.
- Sorting by resume match lists direct jobs without descriptions by closest title, starting with roles in the same field as the resume.
- Find Jobs points to higher scored job board listings when only direct jobs are shown.

## 0.6.19 · Released · December 26, 2026

- Match scores no longer count benefits, company descriptions, interview steps, pay lines or background checks as requirements missing from a resume.
- "Tested apps end to end", "UI automation" and "API automation" in a resume count as evidence for the matching skills.
- Scores in job lists update after the next feed refresh.

## 0.6.18 · Released · December 26, 2026

- Word resumes use the same two-page fit as PDF resumes. A resume that would run slightly onto a third page gets tighter margins and spacing. Longer resumes keep their natural layout, and no text is removed.
- Word resumes no longer add extra space between lines.
- Descriptive project headings, such as "Engineering & AI Projects", are styled as sections.

## 0.6.17 · Released · December 26, 2026

- PDF resumes keep each wrapped bullet and full paragraph line together. Earlier versions could leave the end of a bullet as a separate paragraph in the exported resume.
- A bare LinkedIn, GitHub, Portfolio or Website label at the top of a PDF resume is replaced by the web address already linked to it, so the address survives export. Tracking parameters are removed.
- The extension explains when Chrome has not shared a page that was still loading, and asks the applicant to reopen it.

## 0.6.16 · Released · December 25, 2026

- Reading a Lever job now includes the duties, requirements and other listed sections. Earlier versions read only the introduction, so matches and documents were based on an incomplete posting.
- Resume bullets that open with a topic, such as "API testing: Tested ...", now count as work examples in the cover letter. Topics that describe a team, goal or plan are still left out.
- A cover letter can use the opening sentence of a longer resume summary to introduce the applicant.

## 0.6.15 · Released · December 25, 2026

- The desktop extension recognizes common French contact, resume, cover letter and salary labels. French questions about work permits, status, criminal records, consent and similar topics stay manual.

## 0.6.14 · Released · December 25, 2026

- Importing a description no longer fails when the listing shows an employer's board name and the posting shows its full name, such as Veeva and Veeva Systems. The board in the link and the job title must still match. New drafts use the name on the posting.
- Reviews for Greenhouse jobs ask for a first and last name, because its forms need them separately. AspirantsForYou never guesses where a name splits.

## 0.6.13 · Released · December 25, 2026

- The desktop extension recognizes “Link to LinkedIn Profile” and similar labels as the LinkedIn field.

## 0.6.12 · Released · December 25, 2026

- Job board listings accept an employer application link. If the board leads to a supported posting, paste its address to open that form with your reviewed documents or send them to the desktop extension. Tracking parameters are removed and other sites are refused.

## 0.6.11 · Released · December 25, 2026

- The review queue page now scores job board listings with public descriptions and shows up to ten matches in their own section. Prepare documents there and follow the original board link to apply. These listings never join the direct queue or an employer handoff.
- When few jobs reach the minimum match, the page shows how many scored within ten points of it.

## 0.6.10 · Released · December 25, 2026

- The review queue can read up to ten public Greenhouse descriptions after one click. Requests run one at a time with a two second pause and stop on cancel or a rate limit. Each job is scored on the device. Jobs at or above the minimum match move to Hand-picked jobs. The rest show a count and the best score.
- Direct jobs awaiting descriptions are ordered by how much of the title appears in the resume, then by date. This order is not a score.
- Match estimates with little evidence have lower ceilings: 50% for one criterion, 60% for two and 70% for three. Four keep the 79% ceiling. One shared word could previously reach 79%.

## 0.6.9 · Released · December 25, 2026

- Fixed autofill on current public form layouts. Lever forms were always stopped by an inactive hCaptcha widget, Ashby forms were not recognized because they have no form element, and Greenhouse documents were not attached because the file controls are labelled "Attach".
- An inactive anti-abuse badge no longer stops a review. A visible challenge still does. The extension never interacts with either.
- Searchable lists, such as country and location, are reported for manual selection. Earlier versions could type text there and count it as filled.
- Job import reads current Ashby descriptions and the title on Lever application pages.
- After a completed handoff, closing the review opens the next ready draft. It starts unapproved.
- Workday, SmartRecruiters and iCIMS pages offer one-click copy buttons for saved profile details.
- The sidebar name fits with wider system fonts. This failed the 0.6.8 GitHub check after release.

## 0.6.8 · Released · December 25, 2026

- Renamed the product from CareerKit to AspirantsForYou in the website, extension, downloads and current documentation. Browser storage keys, import formats, the repository, the Worker and the public URL keep their earlier names so saved records and backups still work.
- The extension download is now `aspirantsforyou-extension.zip`. The old `careerkit-extension.zip` address is no longer built.
- StoreSignal listings now accept a tenant with a one or two digit suffix, such as `Nagarro1`, or an omitted legal suffix. The rest of the employer name must still match. The sample limit rose from 650 to 1,200.
- Earlier entries, test reports and decision records keep the original name.

## 0.6.7 · Local release candidate · December 16, 2026

- Added paginated direct employer listings with portal filtering, recovery and an All sources option.
- Apply drafts a resume and cover letter, creates DOCX files and fills contact details locally. It distinguishes a preliminary role draft from an evidence-backed job-specific match. Greenhouse public questions require opt-in.
- Added a separate authorized website form protocol with a controlled employer receiver. It fills contact details and attaches both files after review. No employer is enabled in the public configuration.
- Toolbar Apply can start on a supported employer tab or reuse documents reviewed in CareerKit. Approval to fill is separate from the applicant's final submission.

## 0.6.6 · Local employer pilot · December 16, 2026

Added a separately authorized first-party job feed, revoked-feed retirement and exact discovery-to-review routing. Added a one-use, file-free review in paired Chrome with a private file fallback. Fixed ambiguous Lever description selection. No new live employers, extension permissions, hosting services or automated portal clicks.

## December 16, 2026 · Audit fixes and extension 0.6.5

- Moved Matches into Find Jobs and combined one job and review queue controls. Added two navigation aliases and one feed health summary.
- Added named local defaults from the queue, preference suggestions, short resume tailoring and the four-step document and answer review.
- Separated missing descriptions from scored rejections. Added single-job Greenhouse review, optional background checks while open, and up to five near misses.
- Filtered unrelated QA jobs and isolated small invalid provider batches. The paired extension now includes Apply and a local practice form. A direct extension export reuses one guarded Tracker review.

## December 16, 2026 · Direct applications and extension 0.6.4

- Source links remain available for attribution. Application handoffs and queue additions require a supported ATS vacancy. The public employer intake registry remains empty.
- Reviewed jobs retain their own documents, answers and identity. In desktop Chrome, review the proposed fields, fill selected items and check the summary on the form. Finish any verification yourself. Send a status update or receipt to the matching local Tracker record.
- One-time Greenhouse and supported extension reads can supply a public description for a picked job. Review it before saving it in this tab for at most 24 hours. The earlier posting deadline wins.
- The score report now shows points, keeps mandatory gaps visible and avoids double penalties. Resume revisions use evidenced terms and grounded examples. Layout changes explain when you must reapprove.
- Added first-visit system theme, accessible sorting without a resume, pay range options, local sponsorship coverage and discovery expiry rules. Existing bookmarks and Tracker history are retained.

## December 16, 2026 · Round 5 and extension 0.6.3

- Load one eligible Greenhouse description on request and generate the match, resume and letter with a selected resume.
- Rank filtered jobs by the same local estimate used in review, with a date-order option.
- Correct QA evidence, noisy skill gaps and redundant tailoring. Explain near misses and allow a one-time, local draft preview.
- Defer document code until needed and preserve navigation with recovery controls on slow or failed page downloads.

## December 16, 2026 · Round 4 and extension 0.6.2

- Saved **Still reviewing** outcomes keep the application ready for review without recording a submission. Changed templates explain the need to confirm accuracy again.
- Ranked recent descriptions above sparse listings. Added an age filter, related requisitions, conservative sponsorship exclusions and one retry for an unavailable release file.
- Replaced conflicting card percentages with skill counts and the same selected-job estimate as the review. Improved evidence for tenure, leadership, distributed systems and alternative data integration skills.
- Added local import warnings and visible location and profile link suggestions. Updated factual phrasing, letter examples, PDF pagination and bullet cleanup in the site and shared document engine.
- Enlarged touch targets and fixed overlapping source information. Added distinct home and worldwide search metadata and a standalone share image. No new services, extension permissions or employer access.

## December 15, 2026 · Employer intake and extension 0.6.1

- Added a separate, default-off application batch with exact employer permissions, a fresh check for each job and a single explicit authorization covering selected reviewed documents.
- Reserved each attempt locally before transmission. Handled verification, interruptions, duplicate blocks, receipt references and Tracker imports.
- Published visibility into eligibility and an employer pilot guide. No live employer destinations are configured.

## December 15, 2026 · Local workspace and extension 0.6.0

- Added workspace navigation, local dashboard metrics, saved searches, comparison, explicit handling of unknown terms, source health, queue activity and tracker history.
- Connected an approved employer posting and reviewed drafts through an origin-bound extension. Added verification recovery, opt-in count notifications and a toolbar reminder.
- Added profile management, Studio, configurable letters and interview practice. Final submission remains an employer action.

## December 15, 2026 · Direct jobs and desktop extension 0.5.0

- Added four licensed sources of direct employer links, portal filters, a shortcut for direct results and a way to leave an intermediary board while keeping the search.
- Added local job-description entry for metadata-only listings and optional one-posting import with explicit permission in Chrome. Imported drafts require review and separate form authorization. Submission remains with the applicant.

## December 15, 2026 · Mobile Apply

- Keep the Apply destination visible throughout review. Separate optional desktop transfer from document downloads. Allow reopening the original posting in a pending Tracker review.
- Add four external employer boards under Jobs and allow a public link to be added to linkless drafts. Preserve posting URLs up to 2,048 characters in Tracker. Employer feeds and extension permissions remain unchanged.

## December 15, 2026 · Round 3 and extension 0.4.2

- Place supported highlights after a complete summary, rank evidence using the job description and select letter examples from work and projects. Preserve source links and collapse repetitive formatting evidence.
- Recognize E2E language and shared test categories. Distinguish example frameworks from tenure and show a matched alternative by name.
- Compare mirrored listings without board footers or email placeholders. Rebuild existing public indexes without changing the recorded refresh time. Keep hourly pay separate from employment status.
- Load desktop descriptions automatically, shorten location lists, warn about external job board accounts, and clarify application preparation and queue controls. The review checkbox begins empty. Show friendly resume names and the match estimate in Tracker.

## December 15, 2026 · Extension 0.4.1

- Wait for the Tracker receipt listener on slow connections. Opening the toolbar early no longer races the page load. A readiness probe carries no applicant details.
- Added a paired ZIP regression test that holds the Tracker script until the toolbar is open.

## December 15, 2026 · Local review and extension 0.4.0

- Added source-line evidence, three extractable PDF and DOCX layouts, role-specific letters and precise import errors.
- Added the local answer bank, saved review snapshots and applicant-approved Tracker receipts. The extension checks field identity and rechecks the destination before filling.
- Added optional hourly scans, local count alerts, limits, interview pause, stopped-queue recovery and private cross-tab reset.
- Added typo corrections, workplace and Canada-specific filters, controlled company feed adapters, eligibility-based landing pages, support pages and ZIP checksum verification.

## December 15, 2026 · Job filters and application review

- Keep Full-time, dates and country across related QA results. Clear filters retains the typed query. Explicit contract and mixed offers no longer inherit full-time tags.
- Decode listing text, deduplicate matching cross-board posts, show equal pay bounds once and withhold suspect currencies.
- Use existing work examples, repair wrapped text, highlight relevant achievements, show the source version and offer a side-by-side comparison. Preview styled single-column DOCX documents before export.
- Score required qualifications with visible evidence, gaps and confidence limits. Optional local AI can select existing examples after an explicit click on a compatible browser.
- Rename the website queue to Review queue. Clarify the employer handoff. Keep scores in Tracker and provide a repair action for eligible blank scores.
- Version 0.3.1 of the unpacked extension rejects visible or expired sharing controls. The site shows a summary and expiry during sharing.

## December 13, 2026 · Canadian job coverage and date filters

- Added Canadian testing listings from Himalayas and the international Remote First Jobs QA catalog in the scheduled site build. Original source links, dates, eligibility and available expiry times stay attached.
- Any time clears custom filters in both Jobs and Auto Apply. Custom date stays visible when the advanced panel closes. Extended French title and Canadian city matching and excluded ambiguous US place names and physical testing roles.

## December 13, 2026 · SDET search

- Fixed Explore replacing the original query with “software testing”. It now keeps the query, other keywords and filters, shows related QA titles separately and lets applicants return to the direct results.
- Recognize equivalent English and French SDET titles. Exclude jobs that only mention testing in the description. Offer an optional correction for “adet”.
- Added Canadian search and employer links for empty SDET results and a shortcut to prepare an externally found posting in Apply.

## December 13, 2026 · Auto Apply

- Added opt-in local ranking, paired evidence from a job and resume, tailored drafts, separate approval and an interrupted-session recovery flow.
- Added approved employer field review and pending, confirmed or unverified outcomes in extension 0.3.0. Preserved the active-tab permission model and manual submission.
- Added regression tests for duplicate listings, geographic overlap, application review, failed checks, private markers and changes to login or verification forms.

## December 13, 2026 · Jobs, Apply and Tracker

- Open directly on search, with saved jobs and filters in Jobs. Move document preparation, resume versions and desktop extension setup into Apply.
- Track a job from the listing or draft. Keep submission manual and preserve existing tracker data and backups.
- Redirect older bookmarks and keep site data controls in the footer. Remove stand-alone toolkit pages from the build and sitemap.

## CareerKit migration

- Replaced legacy account, cloud and paid-model dependencies with independent static website, public feed collector and local extension packages.
- Added permitted job discovery, country views, freshness and sponsorship evidence.
- Added local resume tooling, tracking, interview preparation, application writing, salary calculators and sponsorship configuration.
- Added explicit active-tab contact autofill, explicit local job transfer and persistent assisted review queue.
