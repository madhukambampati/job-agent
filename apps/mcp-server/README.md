# toolkit-mcp: the platform's tools for AI agents

One program that gives an AI agent (Claude Code, Claude Desktop, Cursor, or any MCP client) 177 of the
platform's tools over the [Model Context Protocol](https://modelcontextprotocol.io), on stdio.

- **Local only.** The tools run on your computer, and the server never opens a network connection.
  File arguments are paths on your computer.
- **Same engines as the website.** The text, data and developer tools come from the specs behind the web
  pages (`modules/dev-tools`), and the PDF, image, money and study tools come from the same engine modules,
  so a fix in one place fixes both.
- **Careful with files.** A tool that makes a file writes a new one, next to the input by default. It
  refuses to write over its input, and won't replace an existing file unless you pass `"overwrite": true`.

The full list, with arguments, is in [docs/platform/MCP_TOOLS.md](../../docs/platform/MCP_TOOLS.md).

| Group | Tools | Examples |
| --- | --- | --- |
| developer | 37 | JSON format, validate and convert, Base64/32, JWT, UUID/ULID, cron, SQL formatter, subnet, Markdown to HTML |
| data | 19 | CSV ⇄ JSON/SQL/Markdown, CSV sort, filter, dedupe and summary, JSON query and flatten, YAML/XML to JSON |
| text | 32 | case, slug, sort, dedupe, find and replace, word counter, text compare, readability, extract emails and links |
| security | 13 | hashes, file checksum, HMAC, TOTP, password generator and strength, certificate decoder, hash identifier |
| everyday | 28 | calculator, dates and ages, units, percentages, time zones, statistics, fractions |
| finance | 7 | loan EMI with schedule, compound and simple interest, savings goal, bill split, pay and overtime |
| student | 4 | GPA, attendance, weighted grade, APA/MLA citations |
| government | 4 | GSTIN, PAN, Aadhaar (Verhoeff) and SIN format checks |
| pdf | 22 | info, merge, split, extract, delete, rotate, reorder, interleave, page numbers, watermark, n-up, booklet, crop, protect, unlock, attachments, extract images, images or text to PDF |
| image | 16 | image info (EXIF, GPS, DPI), remove metadata losslessly, set DPI, and PNG effects: grayscale, blur, sharpen, pixelate, border, square, round corners, remove a colour, crop, palette |

## Install

There are two forms. Build them with `pnpm --filter @platform/mcp-server build` (this computer) or
`build:all` (all five platforms). Both need [Bun](https://bun.sh).

| Form | Size | Needs |
| --- | --- | --- |
| `dist/toolkit-mcp.mjs` | 1.1 MB (0.4 MB compressed) | Node.js 22+ or Bun already installed |
| `dist/toolkit-mcp-<platform>` | 86–111 MB (26–41 MB compressed) | nothing: the Bun runtime is inside |

The five platforms are linux-x64, linux-arm64, darwin-arm64, darwin-x64 and windows-x64. Each build
also writes `THIRD_PARTY_NOTICES.txt` and `SHA256SUMS`.

**Size.** The tools themselves are 1.1 MB. Almost all of a standalone binary's size is the JavaScript runtime
inside it. A ~20 MB standalone binary would need a much smaller runtime than Bun or Node, and those lack
APIs these tools use (Web Crypto for hashes and TOTP, `Intl.Segmenter` for word counts, zlib for PNG).
If Node is already installed, the 1.1 MB file is the small option.

## Connect it to an agent

Claude Code:

```bash
claude mcp add toolkit -- /path/to/toolkit-mcp-linux-x64
# or, with Node installed:
claude mcp add toolkit -- node /path/to/toolkit-mcp.mjs
```

Claude Desktop, Cursor and other clients (`mcpServers` in their JSON config):

```json
{ "mcpServers": { "toolkit": { "command": "/path/to/toolkit-mcp-darwin-arm64", "args": [] } } }
```

To offer fewer tools, add `"args": ["--groups", "pdf,image,data"]`.

## From a shell

```bash
toolkit-mcp list
toolkit-mcp call pdf-merge '{"files": ["a.pdf", "b.pdf"], "output": "both.pdf"}'
toolkit-mcp call json-formatter '{"input_file": "data.json", "sort": true}'
```

## What isn't included, and why

These web tools need things only a browser has, or a library this binary deliberately doesn't carry:

- **Batch File Renamer, Compare PDFs, Calendar Event Generator and duplicate grouping in File Inspector.**
  These interactive website tools use the browser file picker, PDF renderer or event form.
- **Image conversion and resizing, JPEG/WebP effects, compressing to a size, PDF to image, PDF compression.**
  These need image codecs (the website uses the browser's). Only PNG is decoded here, with our own decoder
  on the runtime's zlib.
- **HEIC conversion.** It needs libheif (LGPL), which we only ship as a separate, unmodified file in the
  website. HEIC files can still be *read* by `image-info`.
- **Audio, video and recording.** They need WebCodecs, Web Audio or the screen and microphone (mediabunny,
  MPL-2.0, isn't bundled).
- **The studios and editors** (design, photo, audio, video, Markdown editor, invoice), **the regex tester**
  (its timeout depends on a browser worker), and **pages that show official sources** (passport rules,
  newcomer resources). These are interactive, or need their source dates in view.
- **Watermark removers (images, PDFs and videos).** Their area selection, preview, decoding and repair worker require the browser; they are not offered in this server.
- **PDF text extraction.** pdf.js would add several MB. It's a candidate for later.

## Protocol

- JSON-RPC 2.0, one message per line on stdin/stdout. Logs go to stderr.
- Protocol versions: 2025-11-25, 2025-06-18, 2025-03-26 and 2024-11-05, negotiated at `initialize`.
- Only the `tools` capability is offered.
- Tool mistakes (a bad argument, a missing file, a wrong password) come back as results with
  `isError: true`, so the agent can read them and correct itself.
- Results over 1,000,000 characters are cut. Use `output_file` to save large results instead.

## Tests

```bash
pnpm --filter @platform/mcp-server test
```

- Every text, data and developer tool runs on its own example, with known answers checked.
- The PDF tools work on generated PDFs, and the results are read back with pdf-lib to check page
  counts, rotation, encryption and metadata.
- The image tools work on real fixtures, and the pixels and headers are checked.
- The PNG decoder is checked against palette, 1-bit, grey + alpha, 16-bit and interlaced files made by
  other encoders.
- The official MCP TypeScript SDK client drives the real server process over stdio.
