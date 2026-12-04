# Local AI strategy

Standard Mode uses deterministic tools and remains available without models. Interview preparation can request feedback using the built-in Chrome Prompt API only when the browser reports a model already available. The user requests feedback deliberately. It never calls model creation for downloadable or downloading states and never uses hosted inference. Chrome manages model installation, updates, eligibility, storage and removal. It does not expose a stable exact model size to CareerKit. Availability checks occur only on explicit use.

Other candidates include WebLLM with an open-weight generated model, or Transformers.js with a commercially permitted ONNX embedding model running via WebGPU or WASM. Review the specific weight distribution license, tokenizer license, runtime assets, browser compatibility, quality, memory and transfer costs before enabling a bundled model. There is no CareerKit-managed model download. Chrome's browser-provided model is not redistributed by CareerKit.

[Prompt API](https://developer.chrome.com/docs/ai/prompt-api) · [Chrome model management](https://developer.chrome.com/docs/ai/understand-built-in-model-management) · [Built-in AI requirements](https://developer.chrome.com/docs/ai/get-started)
