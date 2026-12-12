import { createFileRoute } from "@tanstack/react-router";
import { ToolLink } from "@/components/ToolLink";
import LabList from "@platform/techvisual/lab-list";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/techvisual/")({
  component: () => (
    <ToolPage id="techvisual">
      <ToolLink to="/techvisual" className="mb-3 inline-flex min-h-11 items-center gap-1 rounded-xl bg-primary px-4 font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
        TechVisual
      </ToolLink>
      <LabList />
    </ToolPage>
  ),
});
