import { createFileRoute } from "@tanstack/react-router";
import LabList from "@platform/techvisual/lab-list";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/techvisual/")({
  component: () => (
    <ToolPage id="techvisual">
      <LabList />
    </ToolPage>
  ),
});
