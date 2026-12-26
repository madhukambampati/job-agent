// Keep static copy, browser content and FAQ structured data consistent.
export const issues = 'https://github.com/madhukambampati/job-agent/issues';
export const supportPages = {
  '/help': {
    title:'Help',
    intro:'Find a role, prepare your documents and keep a record of your application.',
    sections:[
      ['Find a job','Start in Jobs. Choose a country, then enter a role, skill or company. Country and worldwide searches start with Direct to employer where available. Choose a portal under the search bar or switch to All sources to include job boards. Date filters use the source’s posting date. A short window can hide undated jobs and listings delayed by the source. With a resume, jobs with higher estimates come first. Choose Latest jobs to sort by date. Check the original posting for location and work permit requirements.'],
      ['Reuse a resume','Drop a PDF, DOCX or TXT file in the resume area or paste your text. Choose Save as default and confirm only on a private device. Your current profile can reuse the saved text across Jobs, Apply and Autopilot. Unsaved text is temporary.'],
      ['Prepare a resume and cover letter','Choose Apply on a direct listing. A saved or uploaded resume starts both drafts. A title-only draft needs a description for scoring. On board listings choose Prepare application. On eligible Greenhouse listings, choose Load from Greenhouse to request the public description. If your resume is ready, AspirantsForYou prepares both drafts. For other links or a failed lookup, use the paired desktop extension to bring back a supported posting or paste the description from the employer. Import a text-based PDF, DOCX or TXT file, or paste the resume text. If a scan has no selectable text, paste a readable copy. Compare each suggested change with your original before exporting.'],
      ['Review and submit','Review your local Application details. Choose Review first at the bottom of the draft. Check both documents and confirm they are accurate. On eligible desktop forms choose Continue with AspirantsForYou, approve the fields and attachments in the toolbar, and submit on the employer form. For manual applications download the documents and use the named employer portal button. On mobile, attach the files yourself. An external listing without a verified direct link lets you save your drafts in Tracker. It cannot open an application or enter Autopilot.'],
      ['Record the outcome','Use Tracker to edit a status, schedule a follow-up or back up records. Mark an application as Applied only after seeing confirmation. If the outcome is unclear, use Submission unverified and check with the employer before trying again.'],
    ],
  },
  '/faq': {
    title:'Frequently asked questions',
    intro:'Answers about coverage, privacy and application review.',
    sections:[
      ['Do I need an account?','AspirantsForYou’s core tools are free and require no sign-up. An employer or job board may ask you to sign in on its own site.'],
      ['Where are Workday, Greenhouse, Ashby and Lever jobs?','Pick a portal under the search bar. If a country has no matching jobs, choose Search worldwide to keep the portal and other filters. Filters → Application site lists more options. AspirantsForYou checks Greenhouse, Lever, Ashby, Workday, SmartRecruiters and iCIMS posting links in selected licensed feeds. Some portals have no available jobs. Some include only job details and a link. Choose Any time to include undated roles. More employers opens a directory of individual careers pages. A direct link can still require an employer account. The link alone cannot authorize Autopilot to submit.'],
      ['Why is my Autopilot queue empty?','Only verified direct openings with enough job text qualify. Direct jobs awaiting descriptions lists matching openings that still need text. Choose Load & review from Greenhouse when available, or Prepare application for desktop import and manual options. Each public lookup needs your action. No score is assigned until the job has text. The default minimum is 70%. An unverified must-have can keep a score below that. If the best checked match is positive and below your minimum, choose Preview once to review drafts at that score. This keeps your saved minimum and cannot open an application or send anything. Public listings without descriptions require separate review.'],
      ['Can I leave Autopilot running overnight?','Hourly checks normally need a visible tab. You can opt into background checks while the tab stays open and the device is awake and online. Browsers can throttle or suspend background tabs. Closing the tab stops checks. Autopilot can prepare a queue locally. You handle authentication, approve data and submit applications on employer forms. If a verification challenge interrupts a form, reopen the extension on that tab after completing the check yourself.'],
      ['Why did the remote or full-time filter remove a posting?','A listing must state its workplace or schedule to match. To consider listings without those details, choose Include unconfirmed hours or work arrangements in Filters. Known conflicting terms stay excluded.'],
      ['Why are some recent jobs missing?','AspirantsForYou checks supported sources on a schedule. Jobicy delays listings by three hours. Remotive and the free Remote First Jobs API delay them by 24 hours. An empty search only describes the current feed and selected filters.'],
      ['How can I check freshness?','Open Updated on the Jobs page for the feed and source check times. Check for updates looks for a newer published snapshot. Undated or link-only results need a source check within 48 hours. Dated links expire from discovery after 30 days and dated descriptions after 90 days or seven days without a check. Verify the opening before applying.'],
      ['Does a match score predict an interview?','No. The estimated resume-to-job match score compares evidence in your resume with the available description. It cannot verify credentials, predict a hiring decision or reproduce an employer’s screening system.'],
      ['Does a Canadian listing include sponsorship?','A location alone does not establish sponsorship or a positive LMIA. Check the evidence in the posting and ask the employer about work authorization. Only the relevant authorities can decide immigration eligibility.'],
      ['What if autofill cannot read the form?','Keep your reviewed documents and copy answers manually on the original application page. Complete consent, work authorization and identity questions yourself. Never bypass a login or CAPTCHA.'],
      ['How can I move my tracker?','In Tracker, open Backup and import. Save Backup JSON and keep it private. Restore JSON on the other browser replaces the records there after confirmation. Export CSV is for reading the records in a spreadsheet.'],
    ],
  },
  '/terms': {
    title:'Terms of use',
    intro:'AspirantsForYou provides free job discovery, application preparation and tracking tools.',
    sections:[
      ['Your applications','Use your own information or material you have permission to use. Check every answer, claim, date and document for accuracy. You decide which information to share and when to submit.'],
      ['Permitted use','Follow each job board’s and employer’s terms. Use assistance only where allowed. Do not bypass security checks, send bulk applications or use someone else’s identity.'],
      ['Job listings and third parties','Employers and source sites control their content, deadlines and hiring decisions. Listings may change or close before a feed update. Use the attributed source links. Do not republish or resell the feed. External sites have their own terms and privacy practices.'],
      ['Estimates and availability','Match scores, pay details and immigration indicators are informational. Verify the details with the employer and consult a qualified adviser for legal or immigration questions. AspirantsForYou cannot guarantee access, employment, sponsorship, visa approval or a particular outcome.'],
      ['Local records','Keep backups of records you need. Clearing browser data, removing the extension or switching devices can remove access to local copies. AspirantsForYou has no account from which to recover them.'],
    ],
  },
  '/privacy': {
    title:'Privacy policy',
    intro:'Your personal career data stays on your device until you choose to share it with an employer.',
    sections:[
      ['What runs on this device','Search text, resume analysis, document preparation and matching run locally. AspirantsForYou has no account database, advertising trackers or cloud sync. An optional installed model can rank supplied examples locally when you request it.'],
      ['What this browser saves','Unsaved resume text stays in page memory. Saved resumes, viewed and saved listings, application records, review preferences and selected settings can remain in this browser profile. People sharing the profile may be able to read them. Treat downloaded files as private.'],
      ['What the host receives','The static host processes the requested public URL, IP address, browser information and request time. A country, role or city page identifies that public collection. AspirantsForYou does not add your typed query, resume, profile, match score or tracker records to these requests. The site owner has a separate private application tool for their own paired devices. It is not available to visitors and their browsers never contact it.'],
      ['Optional Greenhouse lookup','Load from Greenhouse requests one public job description when you choose it. You can also request public form questions. Matching answers are filled on your device. Greenhouse receives the board and job ID, this site’s origin, your IP address and browser information. The request omits cookies, credentials, page address and application data. You can also paste the description yourself.'],
      ['What you share','An external link opens another site with its own privacy policy. With your permission, the desktop extension can read one visible public job and retain its public link for review. It uses separate browser storage and can receive approved data through an explicit handoff or file import. A site can read form values and attachments as soon as you fill them, even before submission.'],
      ['How to remove data','Use Privacy & data in the footer to clear AspirantsForYou site storage. Close other open AspirantsForYou tabs and remove the extension to clear its separate local storage. Delete exported files separately. These steps cannot remove copies already received by employers or external sites.'],
    ],
  },
  '/contact': {
    title:'Contact',
    intro:'Use the public project issue tracker for a reproducible website problem or a feature request.',
    sections:[
      ['Report a website issue','Search existing issues first. To open a public issue, describe the page, browser version, steps, expected result and actual result. Use a fictional example. GitHub requires its own account to post.'],
      ['Protect your information','Leave out resumes, application links, personal details, access tokens, screenshots of private forms and tracker exports. Never post security exploit details publicly. A private support address has not been published.'],
      ['Questions about a job','For hiring updates, pay, sponsorship or a correction to a listing, contact the employer or the attributed job board through the original posting. AspirantsForYou cannot view your applications or contact recruiters on your behalf.'],
    ],
  },
};
