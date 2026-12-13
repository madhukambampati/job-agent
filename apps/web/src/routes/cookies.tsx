import { createFileRoute } from "@tanstack/react-router";
import { TrustPage } from "@/components/TrustPage";

export const Route = createFileRoute("/cookies")({
  component: () => <TrustPage topic="cookies" />,
});
