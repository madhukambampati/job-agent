import { createFileRoute } from "@tanstack/react-router";
import RegexTester from "@platform/everyday-tools/regex";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/regex-tester")({
  component: () => (
    <ToolPage id="regex-tester">
      <RegexTester />
    </ToolPage>
  ),
});
