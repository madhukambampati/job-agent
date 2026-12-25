import { createFileRoute } from "@tanstack/react-router";
import PaperMaker from "@platform/file-center/papers";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/exam-seating-plan")({
  component: () => <ToolPage id="exam-seating-plan"><PaperMaker id="exam-seating-plan" /></ToolPage>,
});
