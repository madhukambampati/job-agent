import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/everyday-tools/barcode-generator";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/barcode-generator")({
  component: () => (
    <ToolPage id="barcode-generator">
      <Tool />
    </ToolPage>
  ),
});
