import { createFileRoute } from "@tanstack/react-router";
import LabPage from "@platform/techvisual/lab-page";
import { labById } from "@platform/techvisual/labs";
import { recordScore } from "@platform/learning-academy/engine";
import { setProgress, todayYmd } from "@platform/learning-academy/store";
import { usePageTitle } from "@/lib/site";

function Page() {
  const { labId } = Route.useParams();
  usePageTitle(labById(labId)?.title ?? "Lab not found");
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <LabPage key={labId} id={labId} onQuizScore={(pct) => setProgress((p) => recordScore(p, `lab/${labId}`, pct, todayYmd()))} />
    </div>
  );
}

export const Route = createFileRoute("/techvisual/$labId")({ component: Page });
