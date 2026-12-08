import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useLocale, useT } from "@/i18n";
import { usePageTitle } from "@/lib/site";

export const Route = createFileRoute("/help")({
  component: Help,
});

/** Guides are English for now, like the tool pages. */
const GUIDES: { id: string; q: string; a: ReactNode }[] = [
  { id: "start", q: "How do I start?", a: <>Search for what you need at the top of any page (press <kbd>Ctrl</kbd>+<kbd>K</kbd> or <kbd>/</kbd>), or open <Link to="/tools" className="underline">All tools</Link>. Every tool page begins with numbered “How to use” steps.</> },
  { id: "upload", q: "Are my files uploaded?", a: <>No. Files and text are read and processed inside your browser tab. They are not sent to a server. You can check this yourself: tools keep working with the internet switched off once they have loaded.</> },
  { id: "account", q: "Do I need an account? Is it really free?", a: <>No account, no subscription and no watermarks. The site runs without paid servers or databases, so it can stay free.</> },
  { id: "saving", q: "Is my work saved?", a: <>Only if you choose. Tools that can keep your work (budgets, invoices, flashcards, the careers workspace, your asset library) have a “Remember” option that is off by default. Turning it off deletes the saved copy. You can make an encrypted backup or delete everything in <Link to="/settings" className="underline">Settings</Link>.</> },
  { id: "offline", q: "Does it work offline?", a: <>Yes. After your first visit the site keeps a copy of its own program files (never your files) so tools open without internet. <Link to="/settings" className="underline">Settings → Offline use</Link> shows whether everything is ready and can download the rest now. If your browser asks to save data, only the basic pages are kept until you choose to download the rest.</> },
  { id: "passport", q: "Will my passport photo be accepted?", a: <>The photo tool crops and sizes your photo to the published rules and checks the file. It never retouches your face. The authority that issues the document makes the final decision, so read its official page (linked on every standard).</> },
  { id: "pdf", q: "My PDF won't open or is too big", a: <>Password-protected PDFs must be unlocked with their password first (<Link to="/unlock-pdf" className="underline">Unlock PDF</Link>). To make a PDF smaller, try <Link to="/compress-pdf" className="underline">Compress PDF</Link>: clean-up keeps text sharp; turning pages into pictures shrinks scans the most.</> },
  { id: "soon", q: "Why do some tools say “Coming soon”?", a: <>Some tools are still being built to the same rules: on your device, free, no uploads. They are shown so you know what is coming; they are not links until they work. Video, audio, recording and text recognition (OCR) are already available.</> },
  { id: "language", q: "Can I use it in my language?", a: <>The menus and home page are available in English, Telugu, Hindi, Spanish and Arabic (draft translations; Arabic reads right to left). Tool pages are in English for now. Change the language at the top of the page.</> },
];

function Help() {
  const t = useT();
  const { locale } = useLocale();
  usePageTitle(t("help.title"));
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6">
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-tight">{t("help.title")}</h1>
        <p className="mt-1 text-muted-foreground">{t("help.intro")}</p>
        {locale !== "en" && <p role="note" className="mt-2 rounded-lg bg-muted p-3 text-sm">{t("help.englishOnly")}</p>}
      </header>
      <div lang="en" className="space-y-3">
        {GUIDES.map((g) => (
          <details key={g.id} id={g.id} className="group rounded-2xl border bg-card p-4 shadow-sm open:shadow-md">
            <summary className="cursor-pointer list-none font-semibold marker:hidden">
              <span className="flex items-center justify-between gap-3">{g.q}<span aria-hidden className="text-muted-foreground transition group-open:rotate-45">+</span></span>
            </summary>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{g.a}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
