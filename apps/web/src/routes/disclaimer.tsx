import { createFileRoute } from "@tanstack/react-router";
import { TrustPage } from "@/components/TrustPage";

export const Route = createFileRoute("/disclaimer")({
  component: () => <TrustPage topic="disclaimer" />,
});
