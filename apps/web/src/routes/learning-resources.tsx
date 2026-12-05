import { createFileRoute } from "@tanstack/react-router";
import LearningResources from "@platform/learning-academy/resources";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/learning-resources")({
  component: () => (
    <ToolPage id="free-learning-resources">
      <LearningResources />
    </ToolPage>
  ),
});
