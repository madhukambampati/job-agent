import { createFileRoute } from "@tanstack/react-router";
import CollageMaker from "@platform/studios/collage";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/collage-maker")({
  component: () => (
    <ToolPage id="collage-maker">
      <CollageMaker />
    </ToolPage>
  ),
});
