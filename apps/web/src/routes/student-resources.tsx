import { createFileRoute } from "@tanstack/react-router";
import StudentResources from "@platform/student-tools/resources";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/student-resources")({
  component: () => (
    <ToolPage id="student-resources">
      <StudentResources />
    </ToolPage>
  ),
});
