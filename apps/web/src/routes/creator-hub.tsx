import { lazy, Suspense } from "react";
import { createFileRoute } from "@tanstack/react-router";
import CreatorHub from "@platform/studios/creator";
import { ToolPage } from "@/lib/ToolPage";
import { useToolText } from "@platform/ui";

const Stage = lazy(()=>import("@/components/CreatorProduction"));

function Production(props:{script:string;onCaptions:()=>void}) {
  const tx=useToolText();
  return <Suspense fallback={<p role="status">{tx("Loading…")}</p>}><Stage {...props}/></Suspense>;
}
export const Route = createFileRoute("/creator-hub")({
  component: () => <ToolPage id="creator-hub"><CreatorHub Production={Production}/></ToolPage>,
});
