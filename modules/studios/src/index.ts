import type { ToolEntry } from "@platform/core";

const common: Omit<ToolEntry, "id" | "name" | "route" | "description" | "keywords" | "knownLimitations"> = {
  privacy: "local-only", offline: true, status: "available", category: "create",
  formats: { input: [], output: [] }, processing: "In your browser", browserRequirements: ["Canvas"], dependencies: [],
};

export const tools: ToolEntry[] = [
  { ...common, id: "creator-hub", name: "Creator Hub", route: "/creator-hub",
    description: "Find a hook, write a script, plan shots and rehearse with a teleprompter.",
    keywords: ["creator", "hooks", "scripts", "shorts", "ugc", "reels", "teleprompter", "content calendar", "storyboard", "captions", "hashtags", "ideas", "tiktok"],
    formats: { input:["json"], output:["txt","json"] }, browserRequirements: [],
    knownLimitations: ["Curated ideas and tags are examples. No trend tracking, publishing or automatic scheduling.", "Only calendar entries and favorite hooks can be kept on this device by choice. Save other drafts before leaving."],
  },
  { ...common, id: "design-studio", name: "Design Studio", route: "/design-studio",
    description: "Make posters, invitations, slides and social posts. Start with a template or a blank canvas and export an image or PDF.",
    keywords: ["design", "canva alternative", "poster", "flyer", "invitation", "wedding card", "birthday card", "visiting card", "business card", "logo", "instagram post", "carousel", "youtube thumbnail", "presentation", "certificate", "brochure", "menu", "resume design", "festival poster", "graphic design"],
    formats: { input: ["json", "jpg", "png", "webp", "heic"], output: ["png", "jpg", "webp", "svg", "pdf", "json"] },
    dependencies: ["@cantoo/pdf-lib (MIT) for PDF export"],
    knownLimitations: [
      "Uses the fonts installed on your device; text may look slightly different on another device, and SVG files use the viewer's fonts.",
      "PDF pages are pictures of the design, so their text can't be selected or searched.",
      "Templates are simple starting layouts built from shapes and text; there are no stock photos or icons.",
      "Your design is gone when you close the page unless you save the project file or tick \"Keep this design on this device\".",
    ] },
  { ...common, id: "photo-studio", name: "Photo Studio", route: "/photo-studio",
    description: "Crop, add text and adjust photos. Use Quick Edit or advanced layers, then download PNG, JPG or WebP.",
    keywords: ["photo editor", "image editor", "photoshop alternative", "layers", "brightness", "contrast", "saturation", "filters", "blur", "pixelate", "remove background", "transparent png", "mask", "magic wand", "retouch", "sharpen", "upscale", "enhance"],
    formats: { input: ["jpg", "png", "webp", "avif", "heic", "tiff", "bmp", "gif"], output: ["png", "jpg", "webp"] },
    knownLimitations: [
      "Photos are edited at up to 2500 pixels on the longest side.",
      "Animated inputs are edited as a still image; animation is not preserved.",
      "Background removal only works on plain, even backdrops; it doesn't recognise people or objects (no AI).",
      "Upscaling and enhancement are classical image processing and can't add real detail. Restoration and watermark removal are not offered.",
      "Undo keeps the last 15 steps. Edits are lost when you close the page unless you download the result.",
      "Text stays editable until painting, cropping or another pixel operation turns that layer into pixels; Undo restores the editable layer. Fonts use your device's available families.",
      "Not for passport, visa or ID photos: authorities reject altered photos.",
    ] },
  { ...common, id: "collage-maker", name: "Collage Maker", route: "/collage-maker",
    description: "Combine photos into a collage: 10 layouts, square, portrait, story, landscape and print sizes, gaps, borders, rounded corners, background colour or transparency, and per-photo zoom and position.",
    keywords: ["collage", "photo collage", "photo grid", "combine photos", "picture collage", "instagram grid", "photo layout"],
    formats: { input: ["jpg", "png", "webp", "avif", "heic", "tiff", "bmp", "gif"], output: ["jpg", "png", "webp"] },
    knownLimitations: ["Photos are reduced to 4096 pixels on the longest side when added.", "Nothing is kept after you close the page unless you keep the asset library on this device."] },
  { ...common, id: "asset-library", name: "Asset Library", route: "/asset-library",
    description: "One local library of your images, shared by the Design Studio, Photo Studio and Collage Maker. Kept in memory by default, or in this browser only if you choose.",
    keywords: ["assets", "image library", "my images", "media library", "uploads"],
    formats: { input: ["jpg", "png", "webp", "avif", "heic", "tiff", "bmp", "gif", "svg"], output: [] },
    knownLimitations: ["Holds up to 60 images (about 110 MB).", "Saved images stay in this browser only; clearing site data removes them.", "Included in the site's backup file when saved, which can make backups large."] },
];
