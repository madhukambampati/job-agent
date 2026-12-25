import { createFileRoute } from "@tanstack/react-router";
import ImageInspect from "@platform/image-tools/inspect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/image-to-ascii")({
  component: () => <ToolPage id="image-to-ascii"><ImageInspect mode="ascii" /></ToolPage>,
});
