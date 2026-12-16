import { createFileRoute } from "@tanstack/react-router";
import AcademyHome from "@platform/learning-academy/academy";
import { techVisualLive } from "@/lib/products";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/learn/")({
  component: () => (
    <ToolPage id="learning-academy">
      <AcademyHome showLabs={techVisualLive} />
    </ToolPage>
  ),
});
