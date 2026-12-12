# Follow-up audit queued after ongoing premium development

Owner supplied 11 December 2026, against deployed `index-COYNg55F`. The external round completed 13 of 23 workstreams; Video Studio was partial. These are reported findings, not independently confirmed outcomes. Per the owner's instruction, complete ongoing development first, then reproduce the remaining findings. Existing fixes can satisfy a finding only with relevant verification. Preserve AppDoctor unchanged.

| Priority | Reported case | Verification / disposition |
|---|---|---|
| High | Video Studio MP4/WebM 480p export has no audio despite unmuted video/WAV clips on Audio 1 | Queued; reporter explicitly requests manual confirmation. Inspect real exported audio streams and decoded sound, not UI alone. |
| Medium | GCD/LCM silently ignores `తెలుగు` in `84, తెలుగు, 30`; accepts negatives | Queued |
| Medium | Number Formatter loses tiny-value precision (`0.000000123456`) | Queued |
| Medium | 10×10 Split Grid on small image throws ImageData error | Queued |
| Medium | PDF Word Counter splits Telugu/Hindi characters (10 vs independent 6 words) | Queued |
| Medium | US printed-photo original/unedited instruction conflicts with crop/resize | Queued; verify current official source and application-specific policy |
| Medium | Signature cleanup lacks form-policy caution | Queued |
| Medium | Canada photo preset omits an official instruction | Queued; identify from official source, do not guess omitted requirement |
| Low | Image compressor may grow tiny PNG (+152%, +263%) despite warning | Shared actual-byte result/original-primary implementation exists locally; verify exact case in final pass. Growth itself is not successful compression. |
| Low | Exact 128×128 request on 64×48 returns 48×48 (disclosed) | Queued; verify fit/upscale controls and expectations |
| Low | Invert / Make Square / Split Grid alter semi-transparent RGB slightly | Queued; distinguish canvas alpha premultiplication from engine defects using saved pixels |
| Low | Toronto nonexistent 2027-03-14 02:30 silently becomes 01:30 | Queued; deterministic DST gap/ambiguity validation |
| Low | Coin count 0 still returns a result | Queued |
| Low | Citation year -1 / month 13 accepted | Queued |
| Low | CSS minifier >5 MB rejects silently | Queued |
| Low | PDF presentation Escape does not exit | Queued |
| Low | IBAN non-Latin input still formatted | Queued |
| Low | Repeated email defanging double-wraps @ | Queued |
| Low | Extract from Text mishandles `@tester..` | Queued |
| Low | Upside Down Text detaches combining accents | Queued |
| Low | Photo/signature width 0 says “Enter a whole number” | Queued |
| Low | Australia preset omits under-3 exemption | Queued; verify current official source |

External workstreams not run in that round: audio/recorders, OCR/AI, learning/careers/abroad, navigation/languages, shortcut pages, data tools, manual watermark tools, mobile/accessibility/offline. They remain part of the owner's full regression scope; no pass is inferred from this partial audit.

## Video finding — independently investigated during flagship work

The reported small synthetic video + unmuted WAV case already produced audible AAC MP4 and Opus WebM before the premium Video Studio changes (four checks). No original reporter media or device was supplied, so the precise original case is not declared reproduced. A separate confirmed variant was reproduced: WebCodecs audio decoding unavailable while native audio decoding works caused the importer to discard audio metadata and export silently. Fixed by retaining metadata and using the existing native decoder; genuine decode failure now blocks export and explains mute/replace/WAV recovery. Saved video/audio tracks are reopened before result publication. Before evidence: `video-native-audio-before.log` and `studio-native-audio-before-*.json`; after evidence: `studio-native-audio-after-*.json`, saved MP4/WebM and decoded signal measurements. Explicit AAC-unavailable Opus preflight and audible H.264/Opus output pass in both Chromium viewport projects. Original-media/device confirmation remains untested.
