import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/data-lab/python";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/python-playground")({
  component: () => (
    <ToolPage id="python-playground">
      <Tool />
    </ToolPage>
  ),
});
