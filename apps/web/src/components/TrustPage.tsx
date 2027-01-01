import { Link } from "@tanstack/react-router";
import { FileText, Mail } from "lucide-react";
import { InfoPageHeader } from "@/components/InfoPageHeader";
import { brand, usePageTitle, usePageDescription } from "@/lib/site";
import { policyMetadata } from "@/lib/report-routes";

const reporting = brand.supportEmail
  ? "Use the support email below. Your mail provider and the recipient will handle your address and message."
  : "Use the owner’s X profile below to ask for a private channel. X controls message availability and requires an account. There is currently no dedicated reporting inbox.";

const policy = policyMetadata(brand.name);
const pages = {
  "privacy": [
    ...policy["privacy"],
    [
      [
        "Files and text",
        `${brand.name} runs its file and text tools in your browser. We do not provide a file upload service, an account or cloud storage for your work. Files passed between tools stay in memory. Closing a tool can discard work that you have not downloaded or chosen to save.`
      ],
      [
        "What goes over the network",
        "Our host, Cloudflare, receives requests for pages and software, including your IP address, requested address, time and browser information. It can process those requests for delivery, security and diagnostics. We have not verified a hosting log retention period. Never put private data in a URL. Ordinary tool searches stay in memory. Links shared with a search parameter already contain that text."
      ],
      [
        "Optional connections",
        "The OCR tools fetch selected language and processing files from this site after you approve a download. Recognition runs here on your device. Loading remote images in Markdown is optional. It exposes the requested image addresses and connection information to their hosts. Leave it off for private documents. Exported HTML may refer to remote content."
      ],
      [
        "Choices and deletion",
        "Some tools can remember selected work in this browser. Check My data and Settings before sharing a device. A person with access to this profile may be able to read saved work. Removing site data does not delete downloads, clipboard copies, backups, browser history or messages you sent to others."
      ],
      [
        "Recording and external searches",
        "Start recording only with everyone’s permission. The browser asks for access or uses an existing permission. Stop the recording before leaving the tool. Job Bank searches include your keywords in an external URL when you open the link. Avoid personal details. Your browser may keep a history of these visits."
      ],
      [
        "Privacy requests",
        "Madhu Babu K handles privacy questions and complaints. Use Contact to ask about access, correction or deletion. Include only enough information to locate the relevant communication. The operator cannot access or erase your local workspace. Use My data and your browser’s site settings to remove local data."
      ],
      [
        "International processing",
        "Hosting, external websites and communication providers may process information outside your country. Their policies and applicable laws may differ. Messages sent to the operator are used to review and respond to reports. No fixed retention period for correspondence has been confirmed."
      ],
      [
        "Third parties",
        "We do not load advertising trackers or third-party analytics scripts. External links such as AppDoctor, X and Buy Me a Coffee open separate services with their own terms. Contact messages go through the service you use. Do not send private files, passwords or IDs. See Contact for privacy questions or requests."
      ]
    ]
  ],
  "terms": [
    ...policy["terms"],
    [
      [
        `Using ${brand.name}`,
        "Core browser tools are free. You need permission to process every file, record a person, use a signature or share a result. Keep original files and check results before relying on them. If you cannot accept these terms, do not use the tools."
      ],
      [
        "Your work",
        `${brand.name} does not claim ownership of your inputs or exports. You remain responsible for rights, accuracy, required disclosures and where you share them. Template examples do not grant rights to third-party material.`
      ],
      [
        "Availability",
        "Features and browser support can change. Offline copies may be evicted, updates may replace cached software and unfinished work may be lost. Save your own copies. Third-party services are independent. These terms do not limit rights that cannot be waived under applicable law."
      ]
    ]
  ],
  "acceptable-use": [
    ...policy["acceptable-use"],
    [
      [
        "Use authorized material",
        "Do not process stolen information, bypass document protection, misuse intellectual property, impersonate someone or create fraudulent invoices, identity documents or signatures."
      ],
      [
        "Respect privacy",
        "Obtain permission before recording. Never extract addresses for spam, bulk harvesting or harassment. Do not use the tools to obtain credentials, evade access controls, distribute malware or interfere with services."
      ],
      [
        "Reporting",
        "Report suspected abuse using the Contact page. We can review our public pages and tools. We cannot inspect a private browser workspace or remove copies downloaded by others."
      ]
    ]
  ],
  "copyright": [
    ...policy["copyright"],
    [
      [
        "Copyright and DMCA requests",
        "Start with the operator contact below to ask for a private reporting channel. This is an informal complaint process. Do not post personal details publicly."
      ],
      [
        "Identify the material",
        `Request a private channel before sharing identifying details. Give the public ${brand.name} page without query parameters, the title of the work, where the original can be found and which part you believe infringes your rights.`
      ],
      [
        "Explain your authority",
        "Include your name, a way to reply, your relationship to the rights holder and a concise good-faith explanation. Confirm that your statement is accurate. Do not send identity documents or private files."
      ],
      [
        "What can be reviewed",
        `The owner can review public ${brand.name} material and may ask for clarification, correct it or remove it. For material hosted elsewhere, contact that service. This process is for informal reports and does not claim to be a registered statutory notice channel.`
      ]
    ]
  ],
  "disclaimer": [
    ...policy["disclaimer"],
    [
      [
        "Check the result",
        "Keep an original copy. Conversion, compression and editing can affect quality, accessibility, links, metadata, forms and signatures. Check exported files in the intended application. Do not rely on visual covering or blurring to protect secrets."
      ],
      [
        "Estimates and official decisions",
        "Calculators provide estimates based on the inputs shown. Verify financial and tax results with the relevant institution or authority. Health estimates cannot diagnose conditions or prescribe treatment. Passport and visa authorities decide acceptance. Always check the linked official instructions."
      ],
      [
        "Signatures and documents",
        "A visible signature image does not authenticate identity or certify a document. Confirm the receiving organization accepts the format. Seek qualified advice when a decision has legal, medical or financial consequences."
      ]
    ]
  ],
  "contact": [
    ...policy["contact"],
    [
      [
        "Report abuse",
        "Report suspected misuse, impersonation or harmful material to the operator below. Share the public page and a short description. For a copyright concern, follow the copyright complaint process."
      ],
      [
        "What to include",
        "Give the tool name, public URL without private query parameters, date and a short description. For a technical issue include your browser and steps using fictional data."
      ],
      [
        "Keep reports safe",
        "Do not post private details publicly. Never send passwords, identity numbers, signatures, private documents or recordings."
      ]
    ]
  ],
  "cookies": [
    ...policy["cookies"],
    [
      [
        "Cookies",
        `${brand.name}’s application code does not set advertising or tracking cookies. The hosting provider may use technical cookies for security. Linked services have separate cookie policies.`
      ],
      [
        "Browser storage",
        "Language, theme, preferences and chosen favourites can be saved in local storage. We store counting choices in this browser without a visitor ID. Clearing them restores the default visitor setting and turns off optional tool counts. Recent tool IDs use tab storage unless you opt to keep them. Optional saved work and assets may use local storage or IndexedDB. Unencrypted backups can include personal information."
      ],
      [
        "Offline files",
        "The service worker caches public program files. You can request more in Settings. Approved OCR packages can remain in the browser cache until removed or evicted. Use the model manager to delete them."
      ],
      [
        "Your controls",
        "Review saved items in My data. Download anything you want to keep first. To remove all local copies for this origin, clear site data in your browser. Repeat in any other profiles or preview addresses you used. This does not erase files saved outside the browser."
      ]
    ]
  ]
} as const;

export function TrustPage({topic}: {topic: keyof typeof pages}) {
  const [title, description, sections] = pages[topic];
  usePageTitle(title);
  usePageDescription(description);
  return <article lang="en" dir="ltr" className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
    <InfoPageHeader icon={topic === "contact" ? Mail : FileText} title={title} intro={description}>
      <p className="text-sm font-semibold text-primary">{brand.name} · {topic === "privacy" || topic === "cookies" ? "1 January 2027" : "19 December 2026"}{!import.meta.env.TOOLKIT_PUBLIC_SITE && " · Preview"}</p>
      <p className="text-sm leading-6 text-muted-foreground">Madhu Babu K independently operates {brand.name} from Canada. This free, privacy-first platform is intended for worldwide use where local law allows.</p>
      {topic === "contact" && <Link className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4" to="/copyright">Copyright complaint process</Link>}
    </InfoPageHeader>
    <div className="divide-y rounded-2xl border bg-card px-4 shadow-sm sm:px-6">
      {topic === "privacy" && <section id="analytics" className="scroll-mt-24 space-y-2 py-6">
        <h2 className="text-lg font-semibold tracking-tight sm:text-xl">Analytics choices</h2>
        <p className="leading-7">Tool counts are off by default. Choose “Allow counts” in the first-visit message or turn sharing on in <Link to="/settings" className="font-medium text-primary underline">Settings</Link> to help us improve tools. “No thanks” remembers your refusal for tool counts only. Ignoring the message keeps sharing off. You can use every tool either way. Umami stays disabled.</p>
        <p className="leading-7">If you agree, this site receives the tool ID and the type of action when supported tools finish, fail or start a download. Support link clicks are counted separately without a tool ID. The tool ID can reveal what you used. The reports exclude your files, file names, typed values, error messages, page addresses and referrers.</p>
        <p className="leading-7">Our tool counter saves daily totals by UTC date in Cloudflare D1 without individual event records or visitor IDs. It does not use the separate footer counter to identify you. As our host, Cloudflare still receives connection information such as your IP address and browser details.</p>
        <p className="leading-7">Uncheck sharing in Settings to stop future reports. Select “Opt out of analytics and visitor counting” to stop both tool and visitor counting. The footer can still request totals. Global Privacy Control and Do Not Track take priority. These choices cannot remove past totals.</p>
        <p className="leading-7">Your choices stay in this browser and are excluded from backups. Restoring a backup turns off tool counts and keeps any visitor opt-out. Clearing site data or removing the opt-out restores default visitor counting without enabling tool counts.</p>
      </section>}
      {topic === "privacy" && import.meta.env.VITE_VISITORS === "1" && <section id="visitor-count" className="scroll-mt-24 space-y-2 py-6">
        <h2 className="text-lg font-semibold tracking-tight sm:text-xl">Visitor estimates</h2>
        <p className="leading-7">While the site is visible, your browser requests the footer totals from this site. The request includes no files, form entries, page address, cookies or saved browser identifier. Cloudflare receives ordinary connection details. The counter uses your network address to calculate a keyed number. Its database stores just that number and the most recent visit time, with a separate total. It does not store the address itself.</p>
        <p className="leading-7">Monthly visitors covers the last 30 days of available data. Live covers the last five minutes. Networks shared by several people, changes of address and automated traffic can affect the estimates. Inactive entries expire after 30 days and are cleared as new requests arrive. With Global Privacy Control or Do Not Track enabled, the counter returns totals without adding your visit.</p>
      </section>}
      {sections.map(([heading, text]) => <section key={heading} className="space-y-2 py-6">
        <h2 className="text-lg font-semibold tracking-tight sm:text-xl">{heading}</h2><p className="leading-7">{text}</p>
      </section>)}
      {topic === "terms" && <section className="space-y-2 py-6">
        <h2 className="text-lg font-semibold tracking-tight sm:text-xl">Open-source software</h2>
        <p className="leading-7">Third-party components retain their own licences. These terms do not restrict rights those licences give you, including modifying or replacing libraries and debugging changes.</p>
        <div className="flex flex-wrap gap-x-5 text-primary underline">
          <a className="inline-flex min-h-11 items-center" href="/licenses/THIRD_PARTY_NOTICES.txt">Notices and source code</a>
          <a className="inline-flex min-h-11 items-center" href="/licenses/third-party-licenses.txt">Package licence texts</a>
          <a className="inline-flex min-h-11 items-center" href="/licenses/OCR-NOTICES.txt">OCR credits</a>
          <a className="inline-flex min-h-11 items-center" href="/licenses/mediabunny-1.66.5-source.tgz" download>Media library source</a>
          <a className="inline-flex min-h-11 items-center" href="/licenses/liberation-fonts-1.07.4-source.tgz" download>PDF font source</a>
        </div>
      </section>}
    </div>
    {(topic === "contact" || topic === "copyright" || topic === "privacy") && <section className="space-y-3 rounded-2xl border bg-accent p-4 sm:p-6">
      <h2 className="text-lg font-semibold tracking-tight sm:text-xl">Contact the operator</h2>
      <p className="leading-7">{reporting} Never post private information publicly or send personal documents.</p>
      <a className="inline-flex min-h-11 max-w-full items-center rounded-xl bg-primary px-4 py-2 font-semibold text-primary-foreground [overflow-wrap:anywhere]" href={brand.supportEmail ? "mailto:" + brand.supportEmail : brand.ownerXUrl} rel="noreferrer">
        {brand.supportEmail || "Contact the owner on X"}
      </a>
    </section>}
    {(topic === "cookies" || topic === "privacy") && <p className="flex flex-wrap gap-x-5 text-primary underline underline-offset-4">
      <Link className="inline-flex min-h-11 items-center" to="/my-data">My data</Link>
      <Link className="inline-flex min-h-11 items-center" to="/settings">Settings</Link>
      <Link className="inline-flex min-h-11 items-center" to="/ai-models">Model manager</Link>
    </p>}
    <nav aria-label="Policies and contact" className="flex flex-wrap gap-2 border-t pt-4">
      {Object.entries(pages).map(([id, [label]]) => <Link key={id} to={"/"+id} aria-current={topic === id ? "page" : undefined} className={topic === id
        ? "inline-flex min-h-11 items-center rounded-xl bg-accent px-3 text-sm font-semibold text-accent-foreground"
        : "inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-primary underline-offset-4 hover:underline"}>{label}</Link>)}
    </nav>
  </article>;
}
