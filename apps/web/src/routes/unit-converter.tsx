import { createFileRoute } from "@tanstack/react-router";
import UnitConverter from "@platform/everyday-tools/unit-converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/unit-converter")({
  component: () => (
    <ToolPage id="unit-converter">
      <UnitConverter />
    </ToolPage>
  ),
});
