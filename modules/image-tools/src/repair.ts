/** Shared, lazily loaded local area repair interface for image/PDF/video tools. */
export * from "./engine/repair";
export { RepairClient } from "./browser/repair";
export { RepairArea, RepairControls, DEFAULT_AREA, DEFAULT_DONOR } from "./components/RepairArea";
export { useBlobUrl } from "./components/useBlobUrl";
export { ComparePreview } from "./components/ComparePreview";
