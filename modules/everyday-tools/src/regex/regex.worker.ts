import { runRegex, type RegexRequest } from "./engine";

(self as unknown as Worker).onmessage = (event: MessageEvent<{ id: number; req: RegexRequest }>) => {
  const { id, req } = event.data;
  let res;
  try {
    res = runRegex(req);
  } catch (e) {
    res = { ok: false as const, error: e instanceof Error ? e.message : String(e) };
  }
  (self as unknown as Worker).postMessage({ id, res });
};
