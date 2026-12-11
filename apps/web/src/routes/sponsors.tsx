import { createFileRoute, Link } from "@tanstack/react-router";
import { SponsorSlot } from "@/components/home/Community";
import { useT } from "@/i18n";
import { brand, registry, usePageTitle } from "@/lib/site";

export const Route = createFileRoute("/sponsors")({
  component: Sponsors,
});

/**
 * Sponsorship information (Phase 20, D-121). Describes what a sponsor could get and the rules
 * that protect users. It lists no sponsors and no audience numbers: none exist yet, and the brief
 * forbids inventing them. Activation and prices need the owner's approval. English, like tool pages.
 */
const AUDIENCES = ["Students", "Job seekers", "International students and newcomers", "Creators", "Small businesses and freelancers", "Developers"];

const PLACEMENTS = [
  "A labelled sponsor panel on the home page and on group pages (for example Students or Move Abroad).",
  "A labelled mention on a related guide or learning page.",
  "Images and text are hosted on this site; no advertising scripts, trackers or pixels.",
];

const RULES = [
  "Sponsored content is always labelled “Sponsored”.",
  "No sponsor placements inside tools that handle your files, documents, résumé or money.",
  "Sponsors never get your files, documents, résumé, browsing activity or any personal data. The site doesn't collect them in the first place.",
  "Sponsorship never changes job matches, résumé scores, housing information, learning recommendations or search results.",
  "No fake sponsors, ratings or audience statistics.",
];

function Sponsors() {
  const t = useT();
  usePageTitle(t("sponsors.title"));
  const tools = registry.filter((x) => x.status === "available" && !x.variantOf).length;
  const contact = brand.businessContact ?? { kind: "url" as const, value: brand.ownerXUrl };
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6">
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-tight">{t("sponsors.title")}</h1>
        <p className="mt-1 text-muted-foreground">{t("sponsors.intro")}</p>
      </header>
      <SponsorSlot />
      <div lang="en" className="space-y-5">
        <section aria-labelledby="sp-product" className="rounded-2xl border bg-card p-5 shadow-sm">
          <h2 id="sp-product" className="text-lg font-semibold">What {brand.name} is</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {tools} free tools that run in the browser: PDF, image, video and audio tools, calculators, study and career helpers, newcomer guides and learning courses. No account, no uploads, no subscriptions. See <Link to="/tools" className="underline">all tools</Link>.
          </p>
        </section>
        <section aria-labelledby="sp-audience" className="rounded-2xl border bg-card p-5 shadow-sm">
          <h2 id="sp-audience" className="text-lg font-semibold">Who it is for</h2>
          <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-muted-foreground">{AUDIENCES.map((a) => <li key={a}>{a}</li>)}</ul>
          <p className="mt-2 text-sm text-muted-foreground">The site has no analytics, so there are no visitor numbers to share.</p>
        </section>
        <section aria-labelledby="sp-places" className="rounded-2xl border bg-card p-5 shadow-sm">
          <h2 id="sp-places" className="text-lg font-semibold">Placements</h2>
          <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-muted-foreground">{PLACEMENTS.map((a) => <li key={a}>{a}</li>)}</ul>
        </section>
        <section aria-labelledby="sp-rules" className="rounded-2xl border bg-card p-5 shadow-sm">
          <h2 id="sp-rules" className="text-lg font-semibold">Rules that protect users</h2>
          <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-muted-foreground">{RULES.map((a) => <li key={a}>{a}</li>)}</ul>
        </section>
        <section aria-labelledby="sp-contact" className="rounded-2xl border bg-card p-5 shadow-sm">
          <h2 id="sp-contact" className="text-lg font-semibold">Enquiries</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">There are no sponsors yet. Placements and prices are agreed with the site owner before anything is shown.</p>
          {contact ? (
            <p className="mt-2 text-sm">
              Contact:{" "}
              <a className="font-medium underline" href={contact.kind === "email" ? `mailto:${contact.value}` : contact.value} {...(contact.kind === "url" ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                {contact.value}
              </a>
            </p>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground" data-testid="no-contact">Business contact details haven't been published yet.</p>
          )}
        </section>
      </div>
    </div>
  );
}
