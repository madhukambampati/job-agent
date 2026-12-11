# Browser-local image inpainting evaluation

Reviewed 11 December 2026 for the premium UX request. This is a feasibility review, not a claim that a new model has been integrated or benchmarked.

## Existing verified fallback

Toolkit's bounded worker blends surrounding edge colours or copies a user-selected clean patch. It works on the synthetic plain-background fixtures and preserves pixels outside the selected region. It does not reconstruct covered detail, infer hidden text, track moving marks or reliably repair large diagonal watermarks. The public name is Watermark Repair; legacy remover routes and search aliases remain compatible. Real before/after comparison is available without a model download.

## Candidates

| Candidate | Primary evidence | Assessment |
|---|---|---|
| OpenCV Telea / Navier–Stokes inpainting | [OpenCV photo API](https://github.com/opencv/opencv/blob/529546d011a0d87bc5592fb131e4b835e96f2d9f/modules/photo/include/opencv2/photo.hpp#L53-L126) describes boundary-based region reconstruction. [OpenCV.js package declarations](https://github.com/techstark/opencv-js/blob/efcfe27c4c042d3545c324f00e305b111b25ba1a/src/types/opencv/photo_inpaint.d.ts) expose the API. | Promising non-AI option for thin scratches and small marks. Declarations alone do not prove a particular shipped WASM build includes and correctly executes it. Requires a pinned, licensed lazy worker build and comparative image-quality / memory testing before adoption. It cannot recover the original hidden content. |
| LaMa ONNX | [OpenCV Zoo's LaMa directory](https://github.com/opencv/opencv_zoo/blob/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/inpainting_lama/README.md) identifies the ONNX model, its upstream source and Apache licensing for directory files. | Potentially better large-region synthesis, but model weights, redistribution, exact size/hash, runtime operators, quality and mid-range-device memory have not been verified here. No model is bundled or offered for download. A repository code licence alone is insufficient model-provenance validation. |
| ONNX Runtime Web | [Official browser deployment guide](https://onnxruntime.ai/docs/tutorials/web/) supports local inference and notes that accelerated execution providers support a subset of operators; [WebGPU guide](https://onnxruntime.ai/docs/tutorials/web/ep-webgpu.html) and [large-model guidance](https://onnxruntime.ai/docs/tutorials/web/large-models.html) describe setup and resource constraints. | A possible runtime, not an inpainting feature by itself. Must demonstrate the chosen model on supported WASM/WebGPU paths and avoid unsupported-device promises. Heavy runtime and weights must remain absent from the homepage. |

## Adoption gate

Before any AI release: verify a commercially redistributable pinned npm model source under the existing private-AI rules; record exact model/runtime versions, bytes, hashes and licences; compare real output on authorized synthetic samples (small/diagonal/textured/transparent cases); independently inspect saved pixels and outside-region preservation; bound memory and dimensions; test cancellation and offline reuse; expose size/device requirements and require an explicit download action; retain the manual fallback. No cloud or paid API fallback, extra CSP origin or automatic model download is permitted.

Decision for this batch: improve the honest manual workflow and keep AI unshipped. No AI badge, fabricated quality demo or new dependency has been added. Physical Android benchmarks and comparative learned-inpainting quality remain untested.
