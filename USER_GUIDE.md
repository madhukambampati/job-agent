# AspirantsForYou user guide

## Applying for one job in the local 0.6.39 build

Start in **Profile** with your default resume, contact details and answers. Select a job in **Jobs** and read the line under its action. The destination determines who can submit.

- **Private owner access, eligible Greenhouse or Ashby form.** After completing private setup, select **Apply**. Check the employer and account, choose Off for the original file or Honest or Aggressive for a reviewed DOCX, and decide whether to include a cover letter. Check the evidence and answers. By default the service fills the form and shows you the completed answers first. Choose **Approve and submit** to send them within 24 hours. Turn off **Show me the completed form before it is submitted** to send in one step with **Approve and send**. The progress dialog shows the service's last known result. **Undo** works only while queued. Closing the window does not cancel an accepted request.
- **Needs input.** Answer all requested questions and select **Approve answers and send** to continue with the same documents. Stay in the same tab. Its reviewed copy expires after one hour. A login, code, CAPTCHA, additional file or unsupported declaration can require you to finish on the employer's site.
- **Participating employer.** No public employer is connected yet. An authorized website intake would ask you to check requirements, review requested facts and press **Send application**. A recognized receipt identifies this job and send attempt.
- **Manual application.** For ordinary job links, including Vena on Pinpoint and Veeva on Lever, use the employer form. Prepare your documents here if useful. Where available the desktop extension assists with supported fields. You still submit on the employer site.

**Submission unverified** means the employer may have received your application. Look for a confirmation before taking another action. Do not send again merely because you lost the connection. A draft or a queue entry does not establish receipt.

When the employer supports receipt recovery, choose **View in Tracker → Check receipt** in the same tab. You can add a note or follow-up. Keep the application details, attempt reference and status unchanged. This asks the employer to look up that attempt without sending your resume again. It can work for up to 24 hours. If no verified reference comes back, leave the record unverified. Check with the employer using the attempt reference before submitting elsewhere. Never share your resume or private records to troubleshoot a connection.

### Bringing messages into Tracker

Open **Tracker → Inbox → Sync messages**. Choose a small folder of exported .eml messages, or select files directly. For each new message check the category, suggested application and message text. Tick **Include this message** for each one you want and choose **Save selected**. Select **View application** to return to the linked record. **Scan again** rereads the folder on demand. Only its top level is scanned. Select smaller batches if a limit is reached. Close Inbox to forget the folder.

Outlook reads are disabled in the standard build. On an approved build, enter your expected Microsoft address, choose Inbox or Archive, a period and a limit of 10, 20 or 30 headers. Authorize one read, review the senders and subjects, pick up to ten messages and choose **Read selected**. Check the suggested job and category before saving. Microsoft's permission covers your whole mailbox. Use local files to avoid that permission. No application is sent or verified by a message category.

## Tracker inbox in 0.6.36 · Local build

1. Choose **Tracker → Inbox → Import email**. Choose one original .eml file or paste the full message source with its headers. Do not include passwords, active verification codes or confidential attachments.
2. Check the preview. Choose a category, link the right application and select **Save message**. Imported mail can be misleading. Verify important messages in your regular email app.
3. Use the category counts, search or the message link beside a job in Tracker. You can correct a category or link later. An **Applied** message is a filing label only. Check the application's own status and receipt separately.
4. Export private mail separately before clearing storage. Tracker CSV and application backups omit message bodies. Clearing application records leaves mail in the Inbox. Use **Clear inbox** or **Clear all site data** to remove it.

## A directly connected employer · Simulated only

No public employer currently provides this connection. For a participating test listing, choose **Apply** from Jobs and review your resume and cover letter. Confirm that the documents are accurate. **Check employer requirements** contacts the listed employer with the public job identifier. It sends no profile or files.

Supply missing facts, check the company, role, destination and every answer, then choose **Send application** to authorize one transfer. Keep the tab open. **Sent** shows the returned receipt. **Submission unverified** means the employer may already have your application. Check the record and contact the employer with the attempt ID before considering another application. **Stopped before sending** means no submission was attempted. Account setup, sign-in, codes, legal declarations and unknown questions require the employer's own process.

The following instructions describe the public website you can use today.

## Apply from Jobs in 0.6.35 (production)

### For applicants

1. Save your default resume and contact details in Profile. Add reusable factual answers if you have them. You can use Jobs without GitHub.
2. Choose **Apply** on a direct job. You’ll see a local draft and its destination. **Off** keeps your resume wording. **Honest** emphasizes existing evidence for this job. **Aggressive** also reorders your summary for this job and names more matching skills and up to two work examples. All three produce a cover letter. Review the text and its sources. If only a title is available, check the actual description before relying on the draft.
3. Select **Check details and answers** or **Answer missing questions**. Fill missing facts yourself. Correct the draft, decide what answers to include and confirm accuracy. These actions alone send nothing.
4. Check the route shown for that job. On a compatible Greenhouse, Lever or Ashby form with the paired desktop extension, **With extension** starts selected. Choose **Include reviewed answers** if you want to share them. Confirm the documents, select **Open form with extension** and leave Apply open. On the employer tab, open the toolbar, authorize this page and choose **Review fields to fill**. Supply missing facts or leave them for manual entry. Verify the proposed answers and DOCX files, then choose **Approve and fill**. The employer can read filled values immediately.
5. For a manual destination such as Vena on Pinpoint, download the files and open the employer form. It starts blank. Paste the details and attach the files yourself. The same approach works without the extension. Opening an employer link directly skips the document review.
6. Check the employer form and attachments, complete declarations and verification yourself and submit there only when ready. A saved draft, a new tab or a successful fill provides no evidence of delivery.
7. Check the result. On a compatible receipt page, reopen the toolbar and select **Review result in Apply** if offered. Review the evidence and choose **Record Applied in Tracker** only if confirmed. You can also record the result manually. If you are unsure, choose **Submission unverified** and check with the employer before any further attempt.

**Review queue** prepares local drafts only. **Open form** skips the drafting step. If all you see is a board listing, follow the original posting to find the employer. The site has no verified form for that listing.

### For the site owner

The private service can submit eligible Greenhouse and Ashby applications. GitHub verifies the designated owner to protect private records, approved application information and the daily browser allowance. Ordinary applicants do not need to do this.

### Set up a trusted owner browser

1. If you see **Apply is on**, go straight to Jobs. On a new browser, expand **Site owner sign-in** and choose **Sign in with GitHub** in Profile if the site has [owner verification](OWNER_SIGN_IN.md) configured. Only the designated owner can enable direct submission. If you started editing first, keep the original tab open and finish sign-in in the new tab. Your edits and selected file stay in the original tab.
2. Choose your original PDF or DOCX up to 1 MB under **Default resume**. A saved text copy alone cannot be attached. Check your first name, last name, email and phone under **Contact details**. Review salary, notice and job preferences. Leave uncertain declarations unanswered.
3. Under **Apply from Jobs**, review the file and permission. If you agree, tick the box and choose **Save profile & enable Apply**. This saves the file and your answers in this browser. It sends no application and leaves scheduled Auto-apply unchanged. Keep Auto-apply off during your first real test.

### Choose a job

Open [Jobs](https://job-agent.madhukambampatiqat.workers.dev/jobs/). On a connected browser, choose **Apply here only** to see eligible Greenhouse and Ashby jobs. Results include followed companies. The button on each job tells you what happens.

| Button | What happens |
| --- | --- |
| **Apply** | Authorizes one real submission. The owner’s Cloudflare service receives the approved original and answers for that job. Wait until the site says you can close it. The service can then finish with your devices off. |
| **Auto-apply** | Optional and off by default. Under **Apply**, **Jobs**, keep **Ask me first**, choose **Set up Auto-apply**, check the matching jobs and choose **Start auto-apply**. Approve each filled form under **Applications** within 24 hours. Turn on **Phone alerts** under **Settings** to know when one is ready. Under **Options** you can limit job titles, work mode, type of job, pay and match. |
| **Review before sending** | Check the selected resume, choose a tailoring mode, optionally include a cover letter and review your answers. Off sends the original file. The other modes send the generated DOCX. Choose **Approve and fill the form**, then **Approve and submit** when the completed form is ready. **Approve and send** does both in one step. If the form asks something more, answer it under **Applications** on any connected device within 24 hours. Tick **Remember these answers for other jobs** to reuse general answers. Remove them under **Settings**, **Saved answers**. With **Approve and send**, use the same tab within one hour. |
| **Complete profile** | Finish setup first. If you selected a job, the site checks that posting again for up to 30 minutes. Tap **Apply** on the verified job when ready. |
| **Open form** | Complete the application on the employer’s site, including Lever and Workday. On supported desktop forms the extension can help fill fields. Review and submit yourself. |
| **View on Himalayas** or another board | Opens the source listing. Follow its instructions to reach the employer. |
| **Prepare documents** | Optional local drafts. Saving them leaves a **Ready for review** record in Tracker. No application has been sent. |

Check [Tracker](https://job-agent.madhukambampatiqat.workers.dev/application-tracker/) for the result. **Applying…** means work is in progress. **Applied** requires confirmation. If a declaration, extra attachment or human check is required, open **Applications** to see what needs attention. For an uncertain outcome, check the employer’s receipt before taking any further action. The service blocks the same posting and asks **Apply anyway** for a similar title at the same company. The free allowance is 10 browser minutes per day.

If job details are incomplete, use **Review unconfirmed jobs** when offered. Temporary filters on the private Jobs tab leave your Profile and scheduled rules intact. Private results expire after 30 minutes. Choose **Check for updates** to refresh.

Public browsing, local preparation and Tracker require no sign-in. Use **More tools** for Dashboard, Calendar, Insights, document tools and settings. The Apply page also accepts a job you found elsewhere.

## 1. Set up your resume and profile

1. In [Profile](https://job-agent.madhukambampatiqat.workers.dev/profile/), choose a profile label and enter the details you want to reuse. **New profile** creates a separate set of saved resumes and answers after **Save and use profile**. Switching profiles changes which set new applications use. Existing Tracker records and extension data stay separate.
2. Choose **Upload resume** for a PDF, DOCX or TXT file up to 5 MB, or **Paste resume**. Check extracted text for missing lines. A warning about a short file or a possible cover letter means you should verify the file before continuing. If a scanned PDF has no readable text layer, paste the text instead.
3. Use the file picker, drop a file or paste text. In Autopilot you can switch between One job and Review queue with a temporary resume. Leaving the page or refreshing discards unsaved text. To reuse it, select **Save as default**, give it a name and confirm **Save and set default**. You can also set the default from the queue. Use **Swap resume** to change the selection. For a saved version use **Set as default**. Jobs can select the only saved resume automatically. **Clear selection** affects this page. To delete a copy, expand **Saved resumes** in Profile and choose **Remove resume**.
4. Check **Review details found in your resume** and accept individual suggestions. Visible city and LinkedIn or GitHub addresses can be suggested. Enter icon-only links yourself. Enter optional career notes, preferences and screening answers. Use one line per entry, such as `SQL | 3`, only when accurate. Keep work authorization, sponsorship and sensitive declarations for manual review. Career history notes do not automatically become resume evidence.
5. Choose **Save profile**. Confirm a file import to save the shared default for Profile, Apply and Resume Studio. Decline to use it temporarily. Other people who use this browser profile can read saved information. The private service needs a separately confirmed original PDF or DOCX. It never substitutes the text extracted for local matching.

## 2. Find a role and understand the results

The navy card shows the first job in the current search order. Choose **View role** or a job title for the full details. The icons outline the application steps. A check on Match means an estimate is available. It does not mean you have applied. With a resume selected, expand **Why this match?** to see the available skill evidence.

For example, search for `SDET`, choose **Canada**, pick **Last 7 days** and select **Search jobs**. Open **Filters** to choose **Full-time** and other requirements. Use **Any time** to include undated listings. The other date options include 24 hours, 3 days, 30 days and a custom date.

- New visitors start in Canada where available. Fresh jobs from followed companies get priority when they appear in the public feed. Changing your country, role, work mode, job type or pay filters saves those choices on this device. A saved target title starts your next search. **Reset** clears the remembered filters for Jobs. Edit target titles in Profile.
- [Direct to employer](https://job-agent.madhukambampatiqat.workers.dev/jobs/canada/#direct) includes direct links without descriptions. For one portal choose **Filters → Application site**. **External listing — no direct apply** lets you prepare and save documents. The source link credits the board. **Show direct jobs instead** keeps your search and looks for a direct opening.
- Select a job title to open its detail view. Check **Source** for provenance and **Requirements** for skills and sponsorship evidence. A remote job can restrict eligible locations. Unknown sponsorship means the listing has insufficient evidence. Verify work permit requirements directly with the employer.
- Use the bookmark to save a job. Open the three-dot menu to compare two listings, skip one or add an eligible job to the review queue. **Restore skipped** brings hidden results back. **Saved searches** keeps named filters in this browser.
- Recommended puts fresh results first. Dated jobs over 30 days carry a warning. Public search hides postings at 90 days and may remove unverified or link-only listings sooner. **SDET QA Automation** also finds **Software Engineer in Test** and related QA titles. A labelled alternative list may omit search words or role family. It keeps the other filters. **Back to search** restores the exact view.
- Upload your resume and use **Sort by → Best resume match**. Highest match estimates appear first across all pages of the selected region. **Latest jobs** sorts by posting date. Compare starting pay within a currency and pay period. Use **Entire range within my limits** to enforce a salary floor. Roles without a score have insufficient detail. Check the evidence in the application sheet.
- [My Matches](https://job-agent.madhukambampatiqat.workers.dev/jobs/matches/) is the **Matches** tab in Find Jobs. It ranks estimates using available criteria. Set the region and strong-match threshold in [Settings](https://job-agent.madhukambampatiqat.workers.dev/settings/). A full description enables a more detailed resume match report. Both measures are estimates.

The feed contains supported sources only. **Check for updates** checks the latest published snapshot. Collection is scheduled, individual sources can delay listings and jobs can close between updates. Zero matches may mean limited coverage or missing details. Check active filters and the employer's current posting.

## 3. Prepare one application

The document preview lets you zoom in on a resume or letter without changing the exported file. Select an evidence link to check the source line. **Use original resume** restores the text you provided and **Restore tailored resume** returns to the generated version. Switching the text clears approval. Check your edits before exporting or continuing to an employer.

1. Choose **Apply** on a public direct job or **Prepare documents** on a board listing to work locally. For a manual form, **Open form** opens the employer and the desktop extension can help with supported fields. Use the three-dot menu for **Prepare documents** when available. If the full description is missing, open the original listing and check its requirements before relying on drafts.
2. If you see **Load from Greenhouse & prepare**, choose it to load the selected public description and prepare both drafts with your resume. To see the employer’s questions too, select **Include public application questions** before loading. AspirantsForYou fills matching answers locally and shows questions that need personal attention. This gives Greenhouse the job ID, board, site origin, IP address and browser information. Your resume and answers stay here. If the listing lacks this option or the lookup fails, use the desktop shortcut below or paste the employer’s requirements. Select a resume and choose **Prepare both documents** if drafts do not appear automatically.
3. Open **Why this match?** and compare the job's requirements with your own evidence. A missing term means the tool could not verify it in the text. The estimate cannot predict the employer's decision. Inspect the changes, review the resume and letter, correct the wording and **Recalculate match** after resume edits.
4. Choose **Preview** in the four-step bar. Open the document previews and check **Review answers**. Remove any field you want to withhold. Suggested contacts and reusable answers stay out of the transfer unless you choose **Include reviewed answers**. The documents themselves may contain personal information.
5. Confirm both documents are accurate. The last step shows the available handoff or local save option. A handoff is recorded as a review until you have evidence of submission. If you change the layout, check the new preview and confirm again. For manual applications, download PDF or DOCX copies and use the button naming the destination. Upload the reviewed files, finish questions and submit there. **Save documents in Tracker** stores an optional local copy. Nothing is sent when you save.

### Apply in an active Autopilot queue

Start a review queue with your chosen resume and preferences. For employers who have separately enabled browser filling, **Apply** opens an eligible draft. Check the documents and contact information and choose **Include reviewed answers**. Confirm accuracy. **Fill employer form** shares only the reviewed contact details and the two documents with that employer. Check the completed form and submit there yourself. Check for a receipt before updating Tracker.

**No live employer has enabled this browser connection.** For the listed ATS portals today, choose **Review**, check the files and use the employer’s page. Permission to display a listing gives AspirantsForYou no control over that site.

### Start from another job site

Follow the job to the employer’s actual application page. LinkedIn Easy Apply and arbitrary third-party pages are unsupported. On an eligible Greenhouse, Lever or Ashby posting or form that permits assistance, open the desktop toolbar, select a saved master resume and choose **Apply**. You can also provide a resume in the editor. If the page omits the job description or employer, supply the missing text. Check the estimate and documents, confirm accuracy and choose **Use drafts and return to employer** or **Use drafts and open application form**. Open the toolbar on that form and choose **Apply** to preview proposed fields and attachments. Deselect anything private. **Approve and fill** makes your selection visible to the employer, which could save fields immediately. Check the results, complete missing or sensitive questions and press Submit yourself.

### Work on a document separately

[Resume Studio](https://job-agent.madhukambampatiqat.workers.dev/resume-studio/) can format a resume without a job description. Add a description for **Tailor resume**, then compare the original and revised lines, reorder recognized sections and choose Classic, Modern or Compact. [Cover Letters](https://job-agent.madhukambampatiqat.workers.dev/cover-letters/) takes the role, company and description, plus optional signature, tone and length. Review the preview and any warnings about new claims. Confirm accuracy before downloading. These checks can miss unsupported statements.

[Interview Preparation](https://job-agent.madhukambampatiqat.workers.dev/interview-preparation/) offers practice questions and a timed five-question mock interview. Copy any notes you want to keep.

## 4. Install and activate desktop Copilot

1. In desktop Chrome on a trusted device, open [Installation and checksum](https://job-agent.madhukambampatiqat.workers.dev/help/#extension). Select **Download extension ZIP** and then **Verify extension ZIP**. Choose the downloaded file. If the checksum differs, discard the file and download again.
2. Extract the ZIP into a permanent folder. Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select the extracted folder containing `manifest.json`. Keep the extension enabled. Pin AspirantsForYou from Chrome’s Extensions menu for quick access.
3. Reload Find Jobs on this same site and look for **Extension connected**. If you see **Update desktop extension**, back up the extension profile and review outcomes first. Replace the unpacked files with the verified download in the same folder, select **Reload** in Chrome and reopen Jobs.
4. The paired extension connects to this site’s home, Jobs, Apply and Autopilot pages. Under **More tools**, choose **Check extension** to run a local practice form with sample values. It never uses your profile or contacts an employer. Employer access requires a separate action. On a phone, an unsupported portal or a browser without the extension, use the manual workflow.

Eligible direct forms prefer the paired extension when available. Choose **Manual** to keep the documents on the website. Under **Profile, origins and queue → Authorized form origins**, you can manage approved employer sites. Only approve an exact HTTPS origin if that employer permits autofill. A saved origin still requires a toolbar action in the active tab. Disable the extension at `chrome://extensions` and reload AspirantsForYou to disconnect it. Back up anything you need before removing it.

### Continue from an AspirantsForYou job

- For a missing description, choose **Get job from** the displayed portal. On the public posting, open the toolbar extension and choose **Read job & return to AspirantsForYou** only where permitted. Keep the original sheet open. The one-time request expires in ten minutes. Start again from that job or paste the description if the listing changed.
- Review the drafts, check **With extension**, confirm accuracy and choose **Open form with extension**. This saves a website review, replaces the extension's session drafts, keeps the public link and opens the matching form. The extension checks the employer and job. A failed handoff may still leave a review in Tracker.
- On the permitted form, open AspirantsForYou in the toolbar. Approve this tab, choose **Review fields to fill**, deselect anything you want to withhold and verify the destination and attachments. A separately saved extension profile can also supply suggestions. Choose **Approve and fill** (or **Fill selected fields** for a manual import) only when ready to disclose those values. **The employer can read them immediately**, including before submission.
- Check the completed form, verify that uploads succeeded, complete manual questions and press the employer's Submit button yourself.

Recognized Greenhouse, Lever and Ashby forms have controlled test coverage. Individual employers can change layouts or prohibit assistance. Workday, SmartRecruiters and iCIMS are **Prepare only**. Sign in with your browser’s password manager and enter codes directly on the employer site. AspirantsForYou cannot create employer accounts, bypass sign-in or guarantee that a portal will accept a file.

### Start from an employer or recover a handoff

On a supported public posting, open the toolbar, choose **Other extension tools** if needed, authorize reading once and select **Import this job**. Keeping the link and preparing drafts with a sole saved extension resume are separate choices. Review the drafts before returning to the employer.

For a reviewed website application, the optional **Share with extension** route gives you one minute to open AspirantsForYou on that same tab, select **Import from AspirantsForYou**, inspect the packet and choose **Confirm application**. Keep the posting link for matching outcomes. **Export for extension** and **Import AspirantsForYou application** provide a private JSON alternative. Keep this file secure. Both sharing and exporting for the extension lock the reviewed copy in Tracker and reserve one daily slot. Reusing the same unchanged handoff in the open sheet consumes no extra slot. Ordinary PDF and DOCX downloads do not reserve a slot.

## 5. Start, pause and stop Autopilot

Start at **Autopilot → Review queue**. A new queue suggests your first preferred role and location where available. Inspect all filters. If a saved queue differs from your current Jobs search, choose **Use Find Jobs filters** or **Keep saved filters**. Start or continue the queue when ready.

You can switch to **One job** and back without losing the current queue. Starting a separate draft or editing its resume pauses checks. When another tab is running the queue, the status shows **Active in another tab**. Continue there or move the queue to this tab. An unsaved resume stays in its original tab.

**Job board matches** lists scored openings from boards such as Himalayas and Jobicy. Choose **Prepare documents** to draft a resume and cover letter, then **View on** the board to find the employer’s application. If it is on Greenhouse, Lever or Ashby, paste that page’s address under **Employer application link** to use the desktop extension with the same documents. These jobs do not count toward the queue size. Lower **Minimum match** if few appear. Estimates for short descriptions are capped, so 60% can still be a relevant job.

**Direct jobs awaiting descriptions** lists openings that pass the available filters but lack enough source text for scoring. Titles closest to your resume come first. Choose **Check Greenhouse descriptions** to read up to ten public postings, one at a time. Jobs that meet your minimum match move to **Hand-picked jobs**. For a single job, choose **Load & review from Greenhouse** where offered. This requests one public job and keeps its verified description in the tab for up to 24 hours. For another portal, choose **Prepare application**, then **Get job from** the portal with the desktop extension or enter the employer text. In a dry run, use manual text. This individual review does not change the automatic minimum. A lower threshold cannot recover missing descriptions.

Only direct postings qualify. A direct job without text can use a description you approve under **Use this description in Autopilot** after preparing it. This copy stays in the tab for up to 24 hours. Autopilot starts at 70%. If no eligible listing clears your minimum, you can see up to five closest scored jobs and terms to check. The best positive estimate among the checked jobs offers a button such as **Preview from 68% once**. This shows drafts for review on this device only. The queue, application permissions and saved minimum stay unchanged. To use a different minimum for regular checks, edit your preferences. One unverified must-have can limit a score to 69%.

If Autopilot is slow to download, you can wait for the page to open. **Reload Autopilot** retries all page files and clears unsaved input in the current tab.

Open [Autopilot](https://job-agent.madhukambampatiqat.workers.dev/autopilot/) or choose **Review queue** in Jobs to bring over your filters. **Add to Autopilot** puts a specific listing under **Added from Jobs**. Choose **Prepare** to inspect it. Hand-picked roles can still need a description.

| Control | How to use it |
| --- | --- |
| **Job preferences** | Select your resume, role, country, dates, keywords and other filters. The initial minimum match is 70% and the queue size is 3, up to 10. |
| **Daily limit** and **Per company per day** | Start at 5 daily and 2 per company. The website counts local Tracker activity, including opened reviews without confirmation. The daily maximum is 50. |
| **Run mode** | **Review first** requires approval for each job. **Dry run · Preview only** lets you inspect automatic matches and drafts without opening forms or recording submissions. |
| **Save preferences** and **Start review queue** | Saving stores settings. Start performs a check now. Use **Review**, **Skip** or **Remove** on individual results. |
| **Check hourly while this tab is visible** | Optional and off initially. Choose hours and time zone. Keep the queue open and your device awake. The separate **Also check while this tab is in the background** switch allows scheduled public feed checks while hidden. The browser can throttle or suspend checks. Leaving the queue page stops them. |
| **Pause** and **Continue queue** | Pause preserves waiting work. Continue rechecks availability and rebuilds drafts. Add an unsaved resume again after reloading. An interview scheduled in Tracker pauses new reviews by default. |
| **Stop** and **Clear queue** | Stop ends the run and removes stored queue state. Clear queue also resets the current settings. Saved resumes and Tracker entries remain. |

The extension has separate limits under **Profile, origins and queue**. **Start new session** applies its session and rolling 24-hour limits. Starting a new session does not reset the rolling count. The extension has its own pause and interview controls. Keep an eye on [Dashboard](https://job-agent.madhukambampatiqat.workers.dev/dashboard/) for local activity. AspirantsForYou cannot run the queue while your computer is off.

## 6. Handle verification and record the outcome

- **Fill this form.** Open the application form on Workday, Workable, BambooHR, SmartRecruiters, iCIMS or another listed site, sign in yourself if asked, and open AspirantsForYou in the toolbar. Choose **Read this form**, clear anything you do not want to share and choose **Fill selected**. Lists may open and close while it fills. Finish the questions it lists, check the page and submit it yourself. On a form with several steps, repeat this on each step. After you submit, open the extension again and choose **I submitted it**. Then open Tracker, open the extension there and select the application to add it.
- **Copy my profile.** Save your details in Profile on this site in the same desktop browser. Open the extension on that page, choose **Copy my profile**, check the list and choose **Save in extension**. Repeat this after you change your profile.
- On Workday, SmartRecruiters and iCIMS pages the toolbar can show **Copy my details into this form**. Each button copies one detail from your saved extension profile. Paste it yourself.
- Search lists such as country and location on Greenhouse, Lever and Ashby are left for you. The extension names each one under fields to check.
- If Chrome shows **Verification needed**, use **Complete verification** to return to the relevant tab when available. Handle login, CAPTCHA or multi-factor verification yourself. Reopen the extension on the original form, reauthorize if prompted and choose **I completed verification · recheck**. If filling was interrupted, inspect fields manually. The extension will not repeat a potentially completed write.
- **Cancel reminder** dismisses the check. A started review stays unverified to guard against duplicates. If the extension lost the tab after a restart, reopen the correct posting and check the result with the employer.
- If you are still working on the application, choose **Still reviewing** and **Save outcome**. Tracker keeps it **Ready for review** without a submission date. You can save a later outcome on the same sheet or update Tracker.
- After submitting, check for an employer receipt. Reopen the toolbar for **Check portal confirmation** when available. If you saw confirmation, record it. Otherwise use **I submitted but cannot verify receipt**. **Never submit again just to obtain a receipt.**
- Open [Applications](https://job-agent.madhukambampatiqat.workers.dev/application-tracker/) to see Tracker. Open the extension there, select the matching recorded application, choose **Send update to Tracker** and confirm the update. You can instead import an exported outcome under **Backup and import**. Send progress after a fill, verification stop or failure. An interrupted attempt needs manual review. Only a matching receipt or your confirmed outcome records an application. Use **Add application** for a missing record or **Edit** to update an existing one.

Use **List**, **Board** or **Calendar** to manage status, interviews and follow-ups. Record next steps and receipt references without storing passwords or verification codes. A reviewed copy reflects the draft you approved. Later edits on the employer site may differ.

## 7. Back up, control reminders and clear data

- **Profile → Backup and privacy → Export profiles** saves profiles, answers and saved resume text. Use **Import profiles**, inspect the preview, then **Restore profiles**. This replaces all current website profiles, resumes and answers.
- **Applications → Backup and import → Backup JSON** saves Tracker records. **Restore JSON** replaces current records after confirmation. **Export CSV** is for spreadsheets. Keep separate backups before either restore.
- **Settings → Enable desktop reminders** controls website Tracker counts while AspirantsForYou is visible. Autopilot has its own optional check notifications. In extension settings, **Enable local desktop notifications** requests separate Chrome permission for verification, review and confirmation counts. Counts may appear on a locked screen.
- **Settings → Export or clear local data** opens website controls. **Download my data** provides a readable export. Use the dedicated backups above for restoration. **Clear all site data** removes website storage. The extension's **Clear application** removes its current packet. **Clear all extension data** also removes saved extension profiles, originals, review records and duplicate protection.

There is no account recovery or cloud sync. Keep backups and downloaded documents in a private location. Remove unwanted files separately. Clearing local data cannot retract anything already shared with an employer.

## 8. Check automatic submission availability

**No employer is approved in the public 0.6.9 extension.** On Autopilot, expand **Automatic submission**. In Chrome, open AspirantsForYou → **Profile, origins and queue** → **Check employers and manage submissions**. The extension displays current access and instructions. You cannot enable a company by entering its URL. Use supervised application steps for all current jobs.

For a future eligible job, check the full description and drafts, include your reviewed contact details and confirm accuracy. **Open review in extension** saves a Tracker record and opens an unchecked draft in paired desktop Chrome. No upload has occurred. If the extension does not open or you want to combine applications, choose the private file option. Import up to ten reviewed files on the extension’s Automatic submission page. Select the intended jobs, check each recipient, set your company limit and explicitly authorize one batch. This does not grant standing permission. No screening or legal questions can be answered through this channel.

If both tabs closed unexpectedly, check the extension history first. For a review that never started sending, go to **Applications → Edit → Reviewed application → Download review file**. This recovers the original job ID and reviewed documents. A changed, confirmed, unverified or ineligible record cannot be recovered through this action. Never send a recovered file when acceptance is uncertain.

Keep the tab open. Pause cancels the current authorization and lets you review remaining files again. Stop clears the selection. Neither can recall an upload. Confirmed deliveries display an employer reference. Check uncertain outcomes directly with the employer and never submit twice. Open Applications, choose the recorded job in the paired extension and use **Send update to Tracker**. For a file instead, use **Export application outcomes** in extension settings and **Applications → Backup and import → Import extension outcomes** to reconcile local records. Remove downloaded files when finished.
