/**
 * Photo, signature and document standards. Only requirements read on the issuing authority's own
 * page are listed, each with that page and the date it was checked. Anything not stated there is
 * left out rather than guessed. Requirements change: the tools always link to the source.
 */

/** File formats a requirement can name. */
export type DocFormat = "jpeg" | "png" | "heic" | "heif" | "webp" | "pdf";

export const FORMAT_LABEL: Record<DocFormat, string> = { jpeg: "JPG", png: "PNG", heic: "HEIC", heif: "HEIF", webp: "WebP", pdf: "PDF" };

/** What a file must meet. Every field is optional: only what the authority states is set. */
export interface Requirement {
  formats?: DocFormat[];
  minBytes?: number;
  maxBytes?: number;
  /** Exact pixel size. */
  widthPx?: number;
  heightPx?: number;
  minWidthPx?: number;
  minHeightPx?: number;
  maxWidthPx?: number;
  maxHeightPx?: number;
  /** Width : height, e.g. [35, 45]. Checked within 1%. */
  aspect?: [number, number];
  /** A range of shapes, when the authority gives size ranges: [narrowest, widest] as [width, height] pairs. */
  aspectRange?: [[number, number], [number, number]];
  dpi?: number;
  maxPages?: number;
}

export interface PrintSize {
  widthMm: number;
  heightMm: number;
  /** Chin to top of head, when the authority states it. */
  headMinMm?: number;
  headMaxMm?: number;
}

export type StandardKind = "photo" | "signature" | "document";

export interface Standard {
  id: string;
  name: string;
  country: string;
  authority: string;
  kind: StandardKind;
  /** What the file is for, e.g. "Paper application form". */
  use: string;
  source: { url: string; title: string; checked: string };
  additionalSources?: { url: string; title: string; checked: string }[];
  /** For printed photos. */
  print?: PrintSize;
  /** For digital uploads. */
  requirement?: Requirement;
  background?: string;
  /** Other rules from the source, in short. */
  rules: string[];
  /**
   * What the photo tool may do. "crop": crop and resize only (never retouch). "check": the
   * authority crops for you or forbids changes, so the tool only checks the file.
   */
  editing: "crop" | "check";
}

const CHECKED = "2026-12-05";

export const STANDARDS: Standard[] = [
  {
    id: "us-passport-print",
    name: "US passport photo (printed)",
    country: "United States",
    authority: "U.S. Department of State",
    kind: "photo",
    use: "Paper passport application",
    source: { url: "https://travel.state.gov/en/passports/apply/help/photos.html", title: "Passport Photos – travel.state.gov", checked: "2026-12-12" },
    print: { widthMm: 51, heightMm: 51, headMinMm: 25, headMaxMm: 35 },
    requirement: { aspect: [1, 1] },
    background: "Plain white or off-white, free of shadows, textures or objects",
    rules: [
      "1 colour photo taken in the last 6 months.",
      "2 × 2 inches (51 × 51 mm); head 1–1 3/8 inches (25–35 mm) from the bottom of the chin to the top of the head.",
      "Face the camera directly, head centred and not tilted.",
      "Original, unedited photo: no filters or digital changes. Remove eyeglasses.",
      "No photocopies or digitally scanned photos; printed on glossy or matte photo paper.",
    ],
    editing: "check",
  },
  {
    id: "us-passport-online",
    name: "US passport photo (online renewal)",
    country: "United States",
    authority: "U.S. Department of State",
    kind: "photo",
    use: "Online passport renewal upload",
    source: { url: "https://travel.state.gov/en/passports/renew-replace/online/upload-digital-photo.html", title: "Uploading a Digital Photo – travel.state.gov", checked: CHECKED },
    requirement: { formats: ["jpeg", "png", "heic", "heif"], minBytes: 54 * 1024, maxBytes: 10_000_000 },
    background: "Plain white or off-white, no shadows, texture, lines or objects",
    rules: [
      "JPG, JPEG, PNG, HEIC or HEIF, between 54 KB and 10 MB.",
      "Colour, taken in the last 6 months; the bottom of the photo at the edge of the shoulders.",
      "No filters or retouching; don't photograph or scan a printed photo.",
      "You can reposition or crop the photo in the application, which checks it.",
    ],
    editing: "check",
  },
  {
    id: "uk-passport-digital",
    name: "UK passport photo (digital)",
    country: "United Kingdom",
    authority: "HM Passport Office (GOV.UK)",
    kind: "photo",
    use: "Online passport application",
    source: { url: "https://www.gov.uk/photos-for-passports", title: "Get a passport photo – GOV.UK", checked: CHECKED },
    requirement: { minWidthPx: 600, minHeightPx: 750, minBytes: 50 * 1024, maxBytes: 10_000_000 },
    background: "Plain, light-coloured, in clear contrast to you",
    rules: [
      "Clear and in focus, in colour, unaltered by computer software.",
      "At least 600 pixels wide and 750 pixels tall; at least 50 KB and no more than 10 MB.",
      "Taken in the last month.",
      "Photos taken on your own device: include head, shoulders and upper body and do not crop – it is done for you.",
    ],
    editing: "check",
  },
  {
    id: "india-passport-print",
    name: "Indian passport photo (printed)",
    country: "India",
    authority: "Ministry of External Affairs, Passport Seva",
    kind: "photo",
    use: "Paper applications at a District Passport Cell, Speed Post Centre or Common Service Centre (DPC/SPC/CSC)",
    source: { url: "https://www.passportindia.gov.in/AppOnlineProject/pdf/ApplicationformInstructionBooklet-V3.0.pdf", title: "Instructions for filling of passport application form – passportindia.gov.in", checked: "2026-12-08" },
    additionalSources: [{ url: "https://www.passportindia.gov.in/psp/ApplyReissue", title: "Passport Seva: photo exception for children below 4", checked: "2026-12-09" }],
    print: { widthMm: 35, heightMm: 45 },
    requirement: { aspect: [35, 45] },
    background: "Plain white",
    rules: [
      "Applicants aged 4 and above do not need to bring a photograph to a PSK/POPSK. Children below 4 must bring a recent 4.5 × 3.5 cm passport photograph with a white background; check the current instructions for the appointment.",
      "Recent colour photograph, 4.5 cm long × 3.5 cm wide; not smaller than the box on the form.",
      "Plain white background; dark-coloured dress; no uniform.",
      "Natural expression, eyes open, both ears visible, head centred.",
      "Printed on good quality photo paper. A photograph in computer print is not accepted – have the file printed at a photo lab.",
      "The photograph must not be signed.",
    ],
    editing: "crop",
  },
  {
    id: "canada-passport-print",
    name: "Canadian passport photo (printed)",
    country: "Canada",
    authority: "Immigration, Refugees and Citizenship Canada (IRCC)",
    kind: "photo",
    use: "New adult passports, and renewals in person or by mail",
    source: { url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/canadian-passports/photos.html", title: "Passport photo requirements – Canada.ca", checked: "2026-12-12" },
    requirement: { aspect: [50, 70] },
    background: "Plain white or light-coloured, clearly different from your face",
    rules: [
      "2 identical photos, taken in person by a commercial photographer or photo studio and professionally printed. This site can't make them; it can only check a copy's shape.",
      "50 mm wide by 70 mm high; face 31–36 mm from chin to crown.",
      "Taken no more than 6 months before you apply. Colour or black and white.",
      "The photographer must mark the back of one photo with the date taken and the studio’s name and full address. For a new passport, a guarantor must also certify the likeness and sign at the bottom. Adult renewals do not need a guarantor.",
      "Original and not altered or edited in any way, including filters and AI tools; applications with altered photos are rejected.",
    ],
    editing: "check",
  },
  {
    id: "australia-passport-print",
    name: "Australian passport photo (printed)",
    country: "Australia",
    authority: "Australian Passport Office (DFAT)",
    kind: "photo",
    use: "Passport applications (2 photos)",
    source: { url: "https://www.passports.gov.au/help/passport-photos", title: "Passport photos – Australian Passport Office", checked: "2026-12-12" },
    // 35–40 mm wide by 45–50 mm high: from 35 : 50 (narrowest) to 40 : 45 (widest).
    requirement: { aspectRange: [[35, 50], [40, 45]] },
    background: "Plain white or light grey, contrasting with your face",
    rules: [
      "2 good-quality photos. A professional passport photo provider is recommended; the Passport Office doesn't recommend online passport photo services or mobile apps. This site can't make them; use it only to check a copy.",
      "35–40 mm wide and 45–50 mm high; face 32–36 mm from chin to crown.",
      "Less than 6 months old; colour prints made by dye sublimation (not an inkjet printer) on heavy, glossy paper (at least 200 gsm).",
      "No retouching (such as removing moles, wrinkles or scars), shadows, reflections or head tilt; face centred, looking straight at the camera, neutral expression.",
      "Children under 3 may have their mouth open. No one else may appear in the photo.",
      "No glasses unless you can't remove them for medical reasons.",
    ],
    editing: "check",
  },
];

/** Shown on every passport and photo standard: meeting the file rules is not an approval. */
export const NO_GUARANTEE = "Meeting these rules doesn't guarantee your photo or document will be accepted. Only the issuing authority decides, and rules change: check the linked official page before you apply.";

export const standardById = (id: string) => STANDARDS.find((s) => s.id === id);

/** Pixel size of a printed photo at `dpi`. */
export const printPixels = (p: PrintSize, dpi = 300) => ({ width: Math.round((p.widthMm / 25.4) * dpi), height: Math.round((p.heightMm / 25.4) * dpi) });

/** Problems with the registry itself (run in unit tests). */
export function checkStandards(list: Standard[] = STANDARDS): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const s of list) {
    if (ids.has(s.id)) problems.push(`${s.id}: duplicate`);
    ids.add(s.id);
    for (const source of [s.source, ...(s.additionalSources ?? [])]) {
      if (!/^https:\/\//.test(source.url)) problems.push(`${s.id}: source must be an https URL`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(source.checked)) problems.push(`${s.id}: checked date must be YYYY-MM-DD`);
    }
    if (!s.print && !s.requirement) problems.push(`${s.id}: needs a print size or a requirement`);
    if (s.editing === "crop" && !s.print && !s.requirement?.aspect && !s.requirement?.widthPx) problems.push(`${s.id}: cropping needs a shape`);
    const r = s.requirement;
    if (r?.minBytes && r.maxBytes && r.minBytes >= r.maxBytes) problems.push(`${s.id}: minimum size must be below the maximum`);
    if (!s.rules.length) problems.push(`${s.id}: list the rules from the source`);
  }
  return problems;
}
