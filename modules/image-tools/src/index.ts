import type { ToolEntry } from "@platform/core";

export * as engine from "./engine";

const common = { privacy: "local-only", offline: true, status: "available", category: "files" } as const;

const CONVERT_INPUT = ["jpg", "jpeg", "png", "webp", "heic", "heif", "avif", "gif", "bmp", "tiff", "svg", "ico"];
const CONVERT_OUTPUT = ["jpg", "png", "webp", "avif (if the browser supports it)", "bmp", "tiff"];
const CONVERT_LIMITS = [
  "Converting re-encodes the image: JPG, WebP and AVIF output loses a little quality (adjustable). PNG, BMP and TIFF output is lossless.",
  "Colour profiles are converted to standard sRGB. Wide-gamut photos may look slightly less saturated.",
  "Animated GIF, WebP and PNG: only the first frame is converted.",
  "TIFF files must contain one page. Save each page of a scan as a separate image first.",
  "Metadata (EXIF, location, camera details) is not copied to the converted file. The DPI is kept unless you turn that off.",
  "HEIC and HEIF use a decoder downloaded the first time you open such a file (about 1.5 MB, from this site). AVIF output needs a browser that can encode AVIF.",
  "The HEIC decoder is libheif (LGPL-3.0), served unmodified; its licence and source are listed in licenses/THIRD_PARTY_NOTICES.txt on this site.",
  "Up to 100 files at a time, 200 MB and 100 megapixels per image.",
  "If your browser cannot save WebP directly, Toolkit uses a local encoder. For that encoder, the output must be 25 megapixels or less and no more than 16,383 pixels on either side.",
];
const HEIC_DEP = ["libheif-js (LGPL-3.0)"];
const WEBP_DEP = "@jsquash/webp (only when native WebP encoding is unavailable)";

interface Preset {
  id: string;
  from: string;
  to: string;
  input: string[];
  output: string;
  keywords: string[];
  description: string;
}

/** Dedicated converter pages. They all use the same converter with a different default output. */
export const CONVERTER_PRESETS: Preset[] = [
  { id: "heic-to-jpg", from: "HEIC", to: "JPG", input: ["heic", "heif"], output: "jpg", keywords: ["iphone", "apple", "photos", "heic to jpeg", "ios"], description: "Turn iPhone HEIC photos into JPG files that open anywhere." },
  { id: "heif-to-jpg", from: "HEIF", to: "JPG", input: ["heif", "heic"], output: "jpg", keywords: ["heif to jpeg", "high efficiency"], description: "Convert HEIF images to widely supported JPG files." },
  { id: "heic-to-png", from: "HEIC", to: "PNG", input: ["heic", "heif"], output: "png", keywords: ["iphone", "apple", "lossless"], description: "Convert HEIC photos to lossless PNG files." },
  { id: "jpg-to-png", from: "JPG", to: "PNG", input: ["jpg", "jpeg"], output: "png", keywords: ["jpeg to png"], description: "Convert JPG images to PNG without further quality loss." },
  { id: "png-to-jpg", from: "PNG", to: "JPG", input: ["png"], output: "jpg", keywords: ["png to jpeg", "smaller"], description: "Convert PNG images to JPG, choosing the quality and the background for transparent areas." },
  { id: "webp-to-jpg", from: "WebP", to: "JPG", input: ["webp"], output: "jpg", keywords: ["webp to jpeg"], description: "Convert WebP images to JPG for apps and forms that don't accept WebP." },
  { id: "avif-to-jpg", from: "AVIF", to: "JPG", input: ["avif"], output: "jpg", keywords: ["avif to jpeg"], description: "Convert AVIF images to JPG for apps and forms that don't accept AVIF." },
  { id: "svg-to-png", from: "SVG", to: "PNG", input: ["svg"], output: "png", keywords: ["vector", "rasterize", "icon", "logo"], description: "Draw SVG files as PNG images at up to 8× their size, keeping transparency." },
  { id: "png-to-webp", from: "PNG", to: "WebP", input: ["png"], output: "webp", keywords: ["smaller", "web", "png to webp"], description: "Convert PNG images to WebP, usually much smaller, keeping transparency." },
  { id: "jpg-to-webp", from: "JPG", to: "WebP", input: ["jpg", "jpeg"], output: "webp", keywords: ["jpeg to webp", "smaller", "web"], description: "Convert JPG photos to WebP for faster websites." },
  { id: "webp-to-png", from: "WebP", to: "PNG", input: ["webp"], output: "png", keywords: ["webp to png", "lossless"], description: "Convert WebP images to PNG, keeping transparency." },
  { id: "gif-to-jpg", from: "GIF", to: "JPG", input: ["gif"], output: "jpg", keywords: ["gif to jpeg"], description: "Convert a GIF (its first frame) to a JPG image." },
  { id: "gif-to-png", from: "GIF", to: "PNG", input: ["gif"], output: "png", keywords: ["gif to png"], description: "Convert a GIF (its first frame) to a PNG image, keeping transparency." },
  { id: "bmp-to-jpg", from: "BMP", to: "JPG", input: ["bmp"], output: "jpg", keywords: ["bitmap", "bmp to jpeg"], description: "Convert large BMP bitmaps to compact JPG files." },
  { id: "bmp-to-png", from: "BMP", to: "PNG", input: ["bmp"], output: "png", keywords: ["bitmap"], description: "Convert BMP bitmaps to lossless PNG files." },
  { id: "tiff-to-jpg", from: "TIFF", to: "JPG", input: ["tiff", "tif"], output: "jpg", keywords: ["tif", "scan", "tiff to jpeg"], description: "Convert TIFF scans and photos to JPG files that open anywhere." },
  { id: "tiff-to-png", from: "TIFF", to: "PNG", input: ["tiff", "tif"], output: "png", keywords: ["tif", "scan"], description: "Convert TIFF images to lossless PNG files." },
  { id: "ico-to-png", from: "ICO", to: "PNG", input: ["ico"], output: "png", keywords: ["icon", "favicon"], description: "Convert ICO icons (the largest image inside) to PNG." },
  { id: "jpg-to-tiff", from: "JPG", to: "TIFF", input: ["jpg", "jpeg"], output: "tiff", keywords: ["tif", "print"], description: "Convert JPG images to TIFF files for print and archiving software." },
  { id: "png-to-tiff", from: "PNG", to: "TIFF", input: ["png"], output: "tiff", keywords: ["tif", "print"], description: "Convert PNG images to TIFF files." },
];

const TARGET_LIMITS = [
  "Lowers JPG or WebP quality first, and reduces the dimensions only when quality alone can't reach the limit (you can turn that off).",
  "A maximum is counted as 1 KB = 1000 bytes and a minimum as 1 KB = 1024 bytes, so the file passes whichever way a form counts.",
  "To reach a minimum, a JPG can be padded with an empty comment block. The picture doesn't change, but some strict checkers may notice it.",
  "Metadata (EXIF, location) is not kept. The DPI is kept.",
  "Up to 100 files at a time, 200 MB and 100 megapixels per image.",
];

/** "Compress to 50 KB" pages: the same tool with a different default limit. */
export const TARGET_SIZE_PRESETS = [10, 20, 30, 40, 50, 100, 150, 200, 300, 500].map((kb) => ({ kb, id: `compress-image-to-${kb}kb` }));

const targetSizeTools: ToolEntry[] = [
  {
    ...common,
    id: "compress-image-to-size",
    name: "Compress Image to a Size",
    description: "Make a photo fit a size limit such as “under 50 KB” or “between 20 and 50 KB”, as application forms ask, with the best quality that fits.",
    route: "/compress-image-to-size",
    keywords: ["compress", "kb", "size", "limit", "under", "below", "reduce", "exact", "target", "form", "application", "upload", "20kb", "50kb", "100kb", "200kb"],
    formats: { input: CONVERT_INPUT, output: ["jpg", "webp (if supported)"] },
    processing: "On this device",
    browserRequirements: ["Canvas"],
    dependencies: ["libheif-js (HEIC/HEIF only)", "fflate (ZIP)"],
    knownLimitations: TARGET_LIMITS,
  },
  ...TARGET_SIZE_PRESETS.map<ToolEntry>(({ kb, id }) => ({
    ...common,
    id,
    name: `Compress Image to ${kb} KB`,
    description: `Make a photo smaller than ${kb} KB with the best quality that fits.`,
    route: `/${id}`,
    keywords: ["compress", "kb", `${kb}kb`, `${kb} kb`, "under", "size", "reduce"],
    formats: { input: CONVERT_INPUT, output: ["jpg", "webp (if supported)"] },
    processing: "On this device",
    browserRequirements: ["Canvas"],
    dependencies: [],
    knownLimitations: TARGET_LIMITS,
    variantOf: "compress-image-to-size",
  })),
];


const EFFECT_LIMITS = [
  "Re-encodes the image. Metadata is not copied; the DPI is kept unless you turn that off.",
  "Up to 100 files at a time, 200 MB and 100 megapixels per image. The preview is reduced; the download is full size.",
];

interface EffectMeta { id: string; name: string; description: string; keywords: string[]; limits?: string[]; output?: string[] }

/** Pages built on the shared effect page (tools/ImageEffect.tsx). */
export const EFFECT_PAGES: EffectMeta[] = [
  { id: "grayscale-image", name: "Black and White Image", description: "Turn photos grey, or pure two-tone black and white with an adjustable threshold, in batches.", keywords: ["grayscale", "greyscale", "black and white", "monochrome", "b&w", "threshold"] },
  { id: "invert-image", name: "Invert Image Colours", description: "Make a negative of an image: every colour reversed.", keywords: ["invert", "negative", "reverse colors", "inverse"] },
  { id: "sepia-image", name: "Sepia Filter", description: "Give photos a warm, old-photo brown tone with adjustable strength.", keywords: ["sepia", "vintage", "old photo", "filter", "brown"] },
  { id: "adjust-image", name: "Brightness, Contrast and Saturation", description: "Brighten a dark photo, add contrast or make colours stronger or weaker, with a live preview.", keywords: ["brightness", "contrast", "saturation", "adjust", "lighten", "darken", "vivid"] },
  { id: "blur-image", name: "Blur Image", description: "Soften a whole image with an adjustable blur.", keywords: ["blur", "soften", "gaussian", "background"], limits: ["Blur is not a safe way to hide text or faces: use Pixelate with large blocks, or Redact for documents.", ...EFFECT_LIMITS] },
  { id: "sharpen-image", name: "Sharpen Image", description: "Make soft photos look crisper (unsharp mask), with strength and radius.", keywords: ["sharpen", "crisp", "unsharp", "clarity", "focus"], limits: ["Sharpening can't add detail that isn't there; too much adds halos.", ...EFFECT_LIMITS] },
  { id: "pixelate-image", name: "Pixelate Image", description: "Turn an image into large blocks, with an adjustable block size.", keywords: ["pixelate", "mosaic", "censor", "8-bit", "blocks"], limits: ["Small blocks can sometimes be partly reversed; to hide text, use blocks larger than the letters.", ...EFFECT_LIMITS] },
  { id: "add-border-to-image", name: "Add Border to Image", description: "Add a coloured border or frame of any width around photos.", keywords: ["border", "frame", "padding", "margin", "outline"] },
  { id: "square-image", name: "Make Image Square", description: "Fit a whole photo into a square for profile pictures and posts by adding space, not cropping.", keywords: ["square", "instagram", "profile picture", "no crop", "pad", "1:1"] },
  { id: "round-image-corners", name: "Round Image Corners", description: "Round the corners of an image, up to a circle, with transparent corners (PNG).", keywords: ["round corners", "rounded", "circle", "avatar", "border radius"], output: ["png"] },
  { id: "remove-background-color", name: "Remove a Background Colour", description: "Make one solid colour transparent, such as the white behind a logo or a scanned signature.", keywords: ["transparent", "remove white background", "remove background", "logo", "signature", "chroma"], output: ["png"], limits: ["Removes one solid colour. It is not AI and can't separate a person from a busy background.", ...EFFECT_LIMITS] },
  { id: "add-text-to-image", name: "Add Text to Image", description: "Write text or a copyright watermark on photos: corner, centre or tiled diagonally.", keywords: ["text", "watermark", "caption", "copyright", "write on photo"] },
  { id: "photo-filters", name: "Photo Filters", description: "Ten looks for photos: warm, cool, faded film, two colours, poster, pencil sketch and more.", keywords: ["filter", "effects", "sketch", "duotone", "vintage", "vignette", "emboss"] },
  { id: "meme-maker", name: "Meme Maker", description: "Put bold text at the top and bottom of your own picture.", keywords: ["meme", "caption", "funny", "text on image"], limits: ["No picture library: use your own photos or pictures you may use.", ...EFFECT_LIMITS] },
  { id: "add-logo-to-image", name: "Add Logo to Images", description: "Stamp your logo on many photos at once: a corner, the centre or tiled.", keywords: ["logo", "watermark", "brand", "stamp", "batch"] },
  { id: "split-image-grid", name: "Split Image into a Grid", description: "Cut an image into rows and columns of tiles, for grid posts or printing, as a ZIP.", keywords: ["split", "grid", "tiles", "slice", "instagram grid", "cut"], output: ["zip"] },
  { id: "favicon-generator", name: "Favicon Generator", description: "Make favicon.ico, phone icons and the HTML to paste into a website from one image.", keywords: ["favicon", "ico", "icon", "apple touch icon", "website", "manifest"], output: ["ico", "png", "zip"] },
];

/** Pages that read one image and show the result as text or colours (tools/ImageInspect.tsx). */
export const INSPECT_PAGES = [
  { id: "image-to-base64", mode: "base64", name: "Image to Base64", description: "Turn a small image into a Base64 data URI, CSS background or HTML img tag.", keywords: ["base64", "data uri", "data url", "embed", "inline image", "css"], output: ["text"], limits: ["Images up to 5 MB. Base64 is about a third larger than the file; use it for small icons."] },
  { id: "image-to-ascii", mode: "ascii", name: "Image to ASCII Art", description: "Turn a picture into a drawing made of letters.", keywords: ["ascii", "text art", "letters"], output: ["text"], limits: ["Needs a font with letters of equal width to look right. Simple, high-contrast pictures work best."] },
  { id: "image-color-palette", mode: "palette", name: "Image Colour Palette", description: "Find the main colours of an image, with hex codes and how much of the picture each covers.", keywords: ["palette", "colors", "colours", "dominant color", "scheme", "hex"], output: ["text"], limits: ["Colours are grouped (median cut) from a reduced copy, so the share of each is approximate."] },
  { id: "image-color-picker", mode: "picker", name: "Image Colour Picker", description: "Read the exact colour of any point in an image, as a hex code.", keywords: ["color picker", "colour picker", "eyedropper", "hex", "pick color"], output: ["text"], limits: ["Reads a reduced copy up to 800 pixels across, so a picked point can mix two neighbouring pixels."] },
] as const;

export const tools: ToolEntry[] = [
  {
    ...common,
    id: "image-converter",
    name: "Image Converter",
    description: "Convert images between JPG, PNG, WebP, AVIF, BMP and TIFF, including iPhone HEIC photos, one at a time or in batches.",
    route: "/image-converter",
    keywords: ["convert", "converter", "format", "heic", "heif", "jpg", "jpeg", "png", "webp", "avif", "tiff", "bmp", "svg", "batch", "photo"],
    formats: { input: CONVERT_INPUT, output: CONVERT_OUTPUT },
    processing: "On this device; HEIC decoding runs in a background worker",
    browserRequirements: ["Canvas", "createImageBitmap", "WebAssembly (for HEIC/HEIF and fallback WebP encoding)"],
    dependencies: ["libheif-js (HEIC/HEIF only)", "utif (TIFF only)", "fflate (ZIP)", WEBP_DEP],
    knownLimitations: CONVERT_LIMITS,
  },
  ...CONVERTER_PRESETS.map<ToolEntry>((p) => ({
    ...common,
    id: p.id,
    name: `${p.from} to ${p.to}`,
    description: p.description,
    route: `/${p.id}`,
    keywords: ["convert", "converter", p.from.toLowerCase(), p.to.toLowerCase(), ...p.keywords],
    formats: { input: p.input, output: [p.output] },
    processing: "On this device",
    browserRequirements: p.input.includes("heic") ? ["WebAssembly"] : p.output === "webp" ? ["WebAssembly (fallback only)"] : [],
    dependencies: p.input.includes("heic") ? HEIC_DEP : p.output === "webp" ? [WEBP_DEP] : [],
    knownLimitations: CONVERT_LIMITS,
    variantOf: "image-converter",
  })),
  {
    ...common,
    id: "image-compressor",
    name: "Image Compressor",
    description: "Start with lossless cleanup, or choose smaller files with quality and size controls. Compare actual savings and keep the original when compression does not help.",
    route: "/image-compressor",
    keywords: ["compress", "reduce", "smaller", "size", "kb", "mb", "optimize", "optimise", "quality", "shrink", "batch"],
    formats: { input: CONVERT_INPUT, output: ["jpg", "png", "webp", "avif (if supported)"] },
    processing: "On this device",
    browserRequirements: ["Canvas"],
    dependencies: ["libheif-js (HEIC/HEIF only)", "fflate (ZIP)"],
    knownLimitations: [
      "Compresses by quality and size, not to an exact target. For “under 50 KB” and similar limits, use Compress Image to a Size.",
      "PNG is lossless: the quality setting doesn't apply. Choose WebP or JPG output, or a smaller size, for big savings.",
      "Preserve quality removes optional metadata from JPG, PNG and WebP without re-encoding; orientation and colour profiles are kept. Other formats stay unchanged, including their metadata. Re-encoding may lose metadata and quality.",
      "If a result isn't smaller than the original, the original is kept and you are told so.",
    ],
  },
  ...targetSizeTools,
  {
    ...common,
    id: "image-resizer",
    name: "Image Resizer",
    description: "Resize images to exact pixel sizes, a width, a height, the longest side or a percentage, one at a time or in batches.",
    route: "/image-resizer",
    keywords: ["resize", "scale", "dimensions", "pixels", "width", "height", "shrink", "enlarge", "batch", "thumbnail"],
    formats: { input: CONVERT_INPUT, output: CONVERT_OUTPUT },
    processing: "On this device",
    browserRequirements: ["Canvas"],
    dependencies: ["libheif-js (HEIC/HEIF only)", "fflate (ZIP)"],
    knownLimitations: [
      "Images are not enlarged unless you allow it; enlarged photos look soft because no detail is added.",
      "Output sides are limited to 16,384 pixels, the most browsers can create.",
      "Re-encodes the image. Metadata is not copied; the DPI is kept unless you turn that off.",
    ],
  },
  {
    ...common,
    id: "image-cropper",
    name: "Image Cropper",
    description: "Crop an image by dragging a box or typing exact pixel values, with common aspect ratios such as square, 4:3 and 16:9.",
    route: "/image-cropper",
    keywords: ["crop", "cut", "trim", "aspect ratio", "square", "16:9", "profile picture"],
    formats: { input: CONVERT_INPUT, output: CONVERT_OUTPUT },
    processing: "On this device",
    browserRequirements: ["Canvas", "Pointer events"],
    dependencies: ["libheif-js (HEIC/HEIF only)"],
    knownLimitations: [
      "One image at a time.",
      "Re-encodes the image. Metadata is not copied; the DPI is kept unless you turn that off.",
    ],
  },
  {
    ...common,
    id: "rotate-flip-image",
    name: "Rotate and Flip Images",
    description: "Rotate images by 90° steps and flip them horizontally or vertically, with a live preview, one at a time or in batches.",
    route: "/rotate-flip-image",
    keywords: ["rotate", "flip", "mirror", "turn", "sideways", "upside down", "orientation", "batch"],
    formats: { input: CONVERT_INPUT, output: CONVERT_OUTPUT },
    processing: "On this device",
    browserRequirements: ["Canvas"],
    dependencies: ["libheif-js (HEIC/HEIF only)", "fflate (ZIP)"],
    knownLimitations: [
      "Photos are shown upright using their orientation data first; rotations apply on top of that.",
      "Re-encodes the image (JPG at quality 92 by default), so it is not a lossless JPEG rotation.",
    ],
  },
  {
    ...common,
    id: "image-metadata",
    name: "Image Metadata Viewer and Remover",
    description: "See what a photo reveals (camera, dates, location) and remove it. JPG, PNG, WebP and GIF are cleaned without re-compressing.",
    route: "/image-metadata",
    keywords: ["metadata", "exif", "gps", "location", "privacy", "remove", "strip", "clean", "camera", "xmp", "iptc", "viewer"],
    formats: { input: CONVERT_INPUT, output: ["same as input", "jpg or png for heic, avif, tiff, bmp"] },
    processing: "On this device",
    browserRequirements: [],
    dependencies: ["libheif-js (HEIC/HEIF only, when re-saving)", "fflate (ZIP)"],
    knownLimitations: [
      "HEIC, HEIF, AVIF, TIFF and BMP can't be cleaned without re-encoding, so they are re-saved as JPG (or PNG if transparent).",
      "Every cleaned file is checked again before it is offered; if anything personal remains, it is not offered.",
      "Shows common EXIF fields only (camera, dates, location, owner, software). XMP and IPTC blocks are detected and removed but not listed field by field.",
      "SVG files are not changed.",
    ],
  },
  {
    ...common,
    id: "image-dimensions-dpi",
    name: "Image Dimensions and DPI Checker",
    description: "Check pixel size, megapixels, aspect ratio, DPI and print size for many images at once, and change the DPI without re-compressing.",
    route: "/image-dimensions-dpi",
    keywords: ["dpi", "ppi", "dimensions", "resolution", "pixels", "size", "print size", "300 dpi", "megapixels", "aspect ratio", "checker"],
    formats: { input: CONVERT_INPUT, output: ["jpg", "png", "bmp", "tiff (same format, new DPI)"] },
    processing: "Instant, on this device (reads file headers only)",
    browserRequirements: [],
    dependencies: ["fflate (ZIP)"],
    knownLimitations: [
      "DPI can be changed in JPG, PNG, BMP and TIFF files. WebP, HEIC, AVIF and GIF don't store a DPI value this tool can change.",
      "Changing the DPI changes only the printed size; it adds no detail.",
    ],
  },
  {
    ...common,
    id: "batch-file-renamer", name: "Batch File Renamer", route: "/batch-file-renamer",
    description: "Rename files together with numbering, prefixes and find and replace. Preview every name and download a ZIP of the renamed copies.",
    keywords: ["bulk rename", "file names", "rename files", "batch rename", "archive", "zip", "number files", "organize"],
    formats: { input: ["any"], output: ["zip"] }, processing: "On this device",
    browserRequirements: [], dependencies: ["fflate (ZIP)"],
    knownLimitations: ["Up to 100 files and 100 MB in total. Folders are not preserved. Original files stay unchanged.", "Extensions are preserved. Unsafe characters are replaced and matching names are numbered to prevent overwrites."],
  },
  {
    ...common,
    id: "file-inspector",
    name: "File Inspector",
    description: "Find duplicate files by SHA-256 checksum and inspect file type, exact size, dates, image details and ZIP contents.",
    route: "/file-inspector",
    keywords: ["file", "type", "extension", "checksum", "hash", "sha256", "sha-256", "size", "metadata", "zip", "inspect", "mime", "magic", "duplicate file finder", "identical files", "deduplicate"],
    formats: { input: ["any"], output: [] },
    processing: "On this device",
    browserRequirements: ["Web Crypto (for SHA-256)"],
    dependencies: [],
    knownLimitations: [
      "Recognises common image, document, archive, audio and video formats by their signature; other files show as unknown.",
      "ZIP contents are listed without extracting anything. Other archive types are identified but not listed.",
      "Up to 100 files and 200 MB in total. Matches use file size and SHA-256. Similar images with different bytes are separate files.",
    ],
  },
  ...EFFECT_PAGES.map<ToolEntry>((e) => ({
    ...common,
    id: e.id,
    name: e.name,
    description: e.description,
    route: `/${e.id}`,
    keywords: ["image", "photo", ...e.keywords],
    formats: { input: CONVERT_INPUT, output: e.output ?? CONVERT_OUTPUT },
    processing: "On this device",
    browserRequirements: ["Canvas"],
    dependencies: ["libheif-js (HEIC/HEIF only)", "fflate (ZIP)"],
    knownLimitations: e.limits ?? EFFECT_LIMITS,
  })),
  ...INSPECT_PAGES.map<ToolEntry>((e) => ({
    ...common,
    id: e.id,
    name: e.name,
    description: e.description,
    route: `/${e.id}`,
    keywords: ["image", "photo", ...e.keywords],
    formats: { input: CONVERT_INPUT, output: [...e.output] },
    processing: "On this device",
    browserRequirements: ["Canvas"],
    dependencies: ["libheif-js (HEIC/HEIF only)"],
    knownLimitations: [...e.limits],
  })),
];
