import { createFileRoute } from "@tanstack/react-router";
import AcademyHome from "@platform/learning-academy/academy";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/learn/")({
  component: () => (
    <ToolPage id="learning-academy">
      <AcademyHome />
    </ToolPage>
  ),
});
