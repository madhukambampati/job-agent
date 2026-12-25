import { createFileRoute } from "@tanstack/react-router";
import FormQr from "@platform/everyday-tools/form-qr";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/contact-qr-code")({
  component: () => <ToolPage id="contact-qr-code"><FormQr kind="contact" /></ToolPage>,
});
