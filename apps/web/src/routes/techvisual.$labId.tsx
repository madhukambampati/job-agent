import { techVisualLive } from "@/lib/products";
import { ToolLink } from "@/components/ToolLink";
import { Link } from "@tanstack/react-router";
import { useT } from "@/i18n";
import { notFound, createFileRoute } from "@tanstack/react-router";
import LabPage from "@platform/techvisual/lab-page";
import { labById } from "@platform/techvisual/labs";
import { recordScore } from "@platform/learning-academy/engine";
import { setProgress, todayYmd } from "@platform/learning-academy/store";
import { usePageTitle } from "@/lib/site";

function Page() {
  const t = useT();
  const { labId } = Route.useParams();
  usePageTitle(labById(labId)?.title ?? "Lab not found");
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <div className="mb-3 flex flex-wrap gap-3 text-sm font-medium text-primary underline underline-offset-4">
        <Link to="/learn" className="inline-flex min-h-11 items-center">{t("nav.learn")}</Link>
        <Link to="/techvisual" className="inline-flex min-h-11 items-center">{t("nav.techvisual")}</Link>
        <ToolLink to="/techvisual" className="inline-flex min-h-11 items-center">TechVisual</ToolLink>
      </div>
      <LabPage key={labId} id={labId} onQuizScore={(pct) => setProgress((p) => recordScore(p, `lab/${labId}`, pct, todayYmd()))} />
    </div>
  );
}

export const Route = createFileRoute("/techvisual/$labId")({
  beforeLoad: () => { if (!techVisualLive) throw notFound(); },
  component: Page,
});
