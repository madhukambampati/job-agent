import { createFileRoute } from "@tanstack/react-router";
import InvitationMaker from "@platform/file-center/invitation";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/invitation-maker")({
  component: () => <ToolPage id="invitation-maker"><InvitationMaker /></ToolPage>,
});
