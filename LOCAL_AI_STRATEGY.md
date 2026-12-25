# Local AI strategy

## Standard drafts

Apply prepares the résumé and cover letter with local rules. Users can edit, review and export both documents without a model. The match score is independent of model output.

## Optional ranking of work examples

The applicant can deliberately ask the browser to choose two relevant work examples for the summary and cover letter. The website checks the English text capabilities of Chrome’s built-in Prompt API only after this action. The check contains no application text. AspirantsForYou creates a session only when the browser reports an installed, available model. It skips downloadable, downloading, unavailable and unknown states. If the browser reports intermediate download progress during creation, the app cancels the request. There is no model installer, hosted inference, network fallback or AI subscription in AspirantsForYou.

The prompt contains two to eight eligible examples of at most 280 characters each and an excerpt from the first 3,200 characters of the job description. Common contact strings are masked. The excerpts may still contain identifying information. The ranking module does not read profile or tracker stores and makes no network requests. It does not write the prompt, output or underlying browser errors to storage or logs.

All excerpts are untrusted JSON values. A separate system message asks the model to rank evidence and ignore instructions within that evidence. The model has no tools. A schema requests exactly two integers and an independent parser permits only a pair of distinct, in-range indexes. The app uses those indexes to select existing examples and prepares the drafts again with its usual templates. No model prose reaches a document or employer form. An injected instruction could still bias the choice of examples. Review the revised drafts before use. Standard drafts can be restored.

The 20-second deadline covers the availability check, session creation and ranking together. Cancellation, an invalid answer, a browser error or a timeout leaves the drafts unchanged. The session is destroyed after use, including when it arrives after cancellation.

## Validation and compatibility

Run `node --test --test-isolation=none scripts/local-rank.test.mjs` for synthetic API tests. They cover data minimization, hostile input and responses, model readiness, cancellation, timeouts and cleanup. They do not establish performance, ranking quality, actual browser network behavior or compatibility with a live model. Before claiming support on a specific Chrome configuration, check an installed English model with synthetic examples, inspect network activity, verify cancellation and restoration, and compare the resulting drafts against the source.

Chrome manages eligibility, storage, installation, updates and removal. AspirantsForYou does not distribute weights or request installation. Exact installation size, memory use and speed depend on the browser and device. Browser-managed maintenance is outside AspirantsForYou’s control.

## Other options

Other candidates include WebLLM with an open-weight generated model, or Transformers.js with a commercially permitted ONNX embedding model running via WebGPU or WASM. Review the specific weight distribution license, tokenizer license, runtime assets, browser compatibility, quality, memory and transfer costs before enabling a bundled model. There is no AspirantsForYou-managed model download. Chrome's browser-provided model is not redistributed by AspirantsForYou.

[Prompt API](https://developer.chrome.com/docs/ai/prompt-api) · [Chrome model management](https://developer.chrome.com/docs/ai/understand-built-in-model-management) · [Built-in AI requirements](https://developer.chrome.com/docs/ai/get-started)
