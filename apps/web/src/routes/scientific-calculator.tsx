import { createFileRoute } from "@tanstack/react-router";
import Calculator from "@platform/everyday-tools/calculator";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/scientific-calculator")({
  component: () => (
    <ToolPage id="scientific-calculator">
      <Calculator />
    </ToolPage>
  ),
});
