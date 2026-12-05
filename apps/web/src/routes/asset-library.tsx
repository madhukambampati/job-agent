import { createFileRoute } from "@tanstack/react-router";
import AssetLibraryPage from "@platform/studios/assets";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/asset-library")({
  component: () => (
    <ToolPage id="asset-library">
      <AssetLibraryPage />
    </ToolPage>
  ),
});
