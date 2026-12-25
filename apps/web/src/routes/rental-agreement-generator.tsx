import { createFileRoute } from "@tanstack/react-router";
import PaperMaker from "@platform/file-center/papers";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/rental-agreement-generator")({
  component: () => <ToolPage id="rental-agreement-generator"><PaperMaker id="rental-agreement-generator" /></ToolPage>,
});
