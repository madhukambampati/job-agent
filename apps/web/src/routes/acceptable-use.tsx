import { createFileRoute } from "@tanstack/react-router";
import { TrustPage } from "@/components/TrustPage";

export const Route = createFileRoute("/acceptable-use")({
  component: () => <TrustPage topic="acceptable-use" />,
});
