import { createFileRoute } from "@tanstack/react-router";
import PaperMaker from "@platform/file-center/papers";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/medicine-schedule")({
  component: () => <ToolPage id="medicine-schedule"><PaperMaker id="medicine-schedule" /></ToolPage>,
});
