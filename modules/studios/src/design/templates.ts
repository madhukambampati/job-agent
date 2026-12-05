/**
 * Original templates, built from shapes and text in code (no third-party artwork, photos, icons or
 * brand assets). Placeholder wording such as "Your Name" is meant to be replaced.
 */
import { newId, type Align, type Doc, type Element, type FontId, type Page } from "./model";

export interface Template {
  id: string;
  label: string;
  group: "Print" | "Invitations" | "Social media" | "Business" | "Presentations and documents";
  /** Size note shown to the user, e.g. "3.5 × 2 in at 300 DPI". */
  size: string;
  width: number;
  height: number;
  build: () => Doc;
}

type Opt<T> = Partial<T>;
const b = (name: string, x: number, y: number, w: number, h: number) => ({ id: newId(), name, x, y, w, h, rotation: 0, opacity: 1 });

const rect = (x: number, y: number, w: number, h: number, fill: string, o: Opt<{ radius: number; stroke: string; strokeWidth: number; opacity: number; rotation: number; name: string }> = {}): Element => ({
  ...b(o.name ?? "Rectangle", x, y, w, h), type: "rect", fill, stroke: o.stroke ?? "#000000", strokeWidth: o.strokeWidth ?? 0, radius: o.radius ?? 0, opacity: o.opacity ?? 1, rotation: o.rotation ?? 0,
});
const ellipse = (x: number, y: number, w: number, h: number, fill: string, o: Opt<{ stroke: string; strokeWidth: number; opacity: number; name: string }> = {}): Element => ({
  ...b(o.name ?? "Ellipse", x, y, w, h), type: "ellipse", fill, stroke: o.stroke ?? "#000000", strokeWidth: o.strokeWidth ?? 0, opacity: o.opacity ?? 1,
});
const line = (x: number, y: number, w: number, stroke: string, strokeWidth: number): Element => ({ ...b("Line", x, y, w, 0), type: "line", stroke, strokeWidth });
const text = (t: string, x: number, y: number, w: number, size: number, o: Opt<{ font: FontId; weight: 400 | 700; italic: boolean; align: Align; color: string; lineHeight: number; letterSpacing: number; name: string; lines: number }> = {}): Element => {
  const lineHeight = o.lineHeight ?? 1.2;
  const lines = o.lines ?? t.split("\n").length;
  return {
    ...b(o.name ?? (t.split("\n")[0].slice(0, 30) || "Text"), x, y, w, Math.ceil(size * lineHeight * lines)), type: "text", text: t,
    font: o.font ?? "sans", size, weight: o.weight ?? 400, italic: o.italic ?? false, align: o.align ?? "center", color: o.color ?? "#111827", lineHeight, letterSpacing: o.letterSpacing ?? 0,
  };
};
const imageSlot = (x: number, y: number, w: number, h: number, name = "Photo (choose an image)"): Element => ({ ...b(name, x, y, w, h), type: "image", src: "", fit: "cover" });

const page = (background: string, elements: Element[]): Page => ({ id: newId("page"), background, elements });
const doc = (title: string, width: number, height: number, pages: Page[]): Doc => ({ version: 1, title, width, height, pages });

export const TEMPLATES: Template[] = [
  {
    id: "event-poster", label: "Event poster", group: "Print", size: "A4-ratio portrait, 1240 × 1754 px (150 DPI)", width: 1240, height: 1754,
    build: () => doc("Event poster", 1240, 1754, [page("#0c1e3e", [
      ellipse(-260, -260, 900, 900, "#1d4ed8", { opacity: 0.55, name: "Circle" }),
      ellipse(700, 1100, 800, 800, "#60a5fa", { opacity: 0.35, name: "Circle" }),
      text("COMMUNITY", 100, 300, 1040, 70, { weight: 700, color: "#bfdbfe", letterSpacing: 18 }),
      text("Music Night", 60, 420, 1120, 150, { weight: 700, color: "#ffffff", font: "serif" }),
      line(420, 700, 400, "#fcd34d", 8),
      text("Saturday, 14 March · 7 pm", 100, 780, 1040, 64, { color: "#ffffff" }),
      text("Your Venue Name\n123 Example Street, Your City", 100, 900, 1040, 48, { color: "#bfdbfe", lineHeight: 1.4 }),
      rect(370, 1300, 500, 120, "#fcd34d", { radius: 60, name: "Button" }),
      text("Free entry", 370, 1330, 500, 56, { weight: 700, color: "#0c1e3e" }),
    ])]),
  },
  {
    id: "flyer", label: "Sale flyer", group: "Print", size: "US Letter ratio, 1275 × 1650 px (150 DPI)", width: 1275, height: 1650,
    build: () => doc("Flyer", 1275, 1650, [page("#fffbeb", [
      rect(0, 0, 1275, 560, "#ea580c", { name: "Header band" }),
      text("SEASON SALE", 80, 140, 1115, 150, { weight: 700, color: "#ffffff" }),
      text("Up to 40% off selected items", 80, 330, 1115, 60, { color: "#fde68a" }),
      imageSlot(140, 640, 995, 520),
      text("Your Shop Name", 80, 1220, 1115, 72, { weight: 700, color: "#7c2d12" }),
      text("Open daily 10 am – 8 pm · yourshop.example", 80, 1320, 1115, 44, { color: "#7c2d12" }),
      text("Offer details and dates: replace this text with your own terms.", 80, 1500, 1115, 30, { color: "#9a3412" }),
    ])]),
  },
  {
    id: "festival-poster", label: "Festival poster", group: "Print", size: "1080 × 1350 px", width: 1080, height: 1350,
    build: () => doc("Festival poster", 1080, 1350, [page("#1e1b4b", [
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ellipse(90 + i * 120, 120 + (i % 2) * 60, 60, 60, i % 2 ? "#fcd34d" : "#f59e0b", { opacity: 0.9, name: "Light" })),
      ellipse(290, 380, 500, 500, "#4338ca", { opacity: 0.6, name: "Glow" }),
      ellipse(440, 470, 200, 280, "#fcd34d", { name: "Flame" }),
      rect(390, 720, 300, 70, "#b7791f", { radius: 35, name: "Lamp base" }),
      text("Festival of Lights", 40, 870, 1000, 84, { weight: 700, color: "#fef9c3", font: "serif" }),
      text("Warm wishes from our family to yours", 60, 1010, 960, 46, { color: "#e9d8a6", italic: true }),
      text("Your Name or Organisation", 60, 1180, 960, 40, { color: "#a78bfa", letterSpacing: 4 }),
    ])]),
  },
  {
    id: "wedding-invitation", label: "Wedding invitation", group: "Invitations", size: "5 × 7 in at 300 DPI", width: 1500, height: 2100,
    build: () => doc("Wedding invitation", 1500, 2100, [page("#fdf2f8", [
      rect(70, 70, 1360, 1960, "#fdf2f8", { stroke: "#be185d", strokeWidth: 6, name: "Border" }),
      rect(100, 100, 1300, 1900, "#fdf2f8", { stroke: "#f472b6", strokeWidth: 2, name: "Inner border" }),
      text("Together with their families", 150, 320, 1200, 54, { italic: true, color: "#831843", font: "serif" }),
      text("Name One", 150, 520, 1200, 150, { font: "script", color: "#be185d" }),
      text("&", 150, 700, 1200, 100, { font: "serif", color: "#831843" }),
      text("Name Two", 150, 840, 1200, 150, { font: "script", color: "#be185d" }),
      text("request the pleasure of your company", 150, 1100, 1200, 50, { color: "#831843", font: "serif" }),
      line(550, 1240, 400, "#f472b6", 4),
      text("Sunday, 6 December\nat 11 o'clock in the morning", 150, 1320, 1200, 60, { color: "#500724", font: "serif", lineHeight: 1.4 }),
      text("Venue Name, Your City", 150, 1560, 1200, 56, { weight: 700, color: "#500724", font: "serif" }),
      text("Kindly reply by 15 November", 150, 1800, 1200, 40, { italic: true, color: "#831843", font: "serif" }),
    ])]),
  },
  {
    id: "birthday-invitation", label: "Birthday invitation", group: "Invitations", size: "5 × 7 in at 300 DPI", width: 1500, height: 2100,
    build: () => doc("Birthday invitation", 1500, 2100, [page("#f0fdfa", [
      ...[["#f472b6", 150, 120], ["#fcd34d", 1100, 200], ["#60a5fa", 300, 1700], ["#4ade80", 1150, 1650]].map(([c, x, y]) => ellipse(x as number, y as number, 220, 270, c as string, { name: "Balloon" })),
      text("You're invited!", 100, 520, 1300, 90, { font: "rounded", color: "#0f766e", weight: 700 }),
      text("Name is turning", 100, 700, 1300, 80, { font: "rounded", color: "#042f2e" }),
      text("7", 100, 820, 1300, 420, { font: "rounded", weight: 700, color: "#ea580c", lineHeight: 1 }),
      text("Saturday, 4 April · 3–6 pm", 100, 1300, 1300, 64, { color: "#042f2e" }),
      text("Address line, Your City", 100, 1410, 1300, 52, { color: "#0f766e" }),
      text("Reply to: your phone or email", 100, 1540, 1300, 44, { color: "#0f766e", italic: true }),
    ])]),
  },
  {
    id: "visiting-card", label: "Visiting card", group: "Business", size: "3.5 × 2 in at 300 DPI", width: 1050, height: 600,
    build: () => doc("Visiting card", 1050, 600, [
      page("#ffffff", [
        rect(0, 0, 24, 600, "#0f766e", { name: "Accent bar" }),
        text("Your Name", 90, 120, 860, 72, { align: "left", weight: 700, color: "#042f2e" }),
        text("Job Title", 90, 210, 860, 40, { align: "left", color: "#0f766e" }),
        line(90, 300, 120, "#14b8a6", 4),
        text("+00 00000 00000\nname@example.com\nyourwebsite.example", 90, 350, 860, 34, { align: "left", color: "#374151", lineHeight: 1.45 }),
      ]),
      page("#0f766e", [
        text("Company Name", 75, 250, 900, 80, { weight: 700, color: "#ffffff" }),
        text("A short line about what you do", 75, 360, 900, 36, { color: "#99f6e4" }),
      ]),
    ]),
  },
  {
    id: "logo", label: "Logo starter", group: "Business", size: "1000 × 1000 px", width: 1000, height: 1000,
    build: () => doc("Logo", 1000, 1000, [page("#ffffff", [
      ellipse(300, 160, 400, 400, "#1d4ed8", { name: "Mark" }),
      rect(410, 270, 180, 180, "#ffffff", { radius: 30, rotation: 45, name: "Mark cut-out" }),
      text("BRAND", 100, 640, 800, 130, { weight: 700, color: "#0c1e3e", letterSpacing: 20 }),
      text("TAGLINE GOES HERE", 100, 800, 800, 40, { color: "#1d4ed8", letterSpacing: 10 }),
    ])]),
  },
  {
    id: "product-promo", label: "Product promotion", group: "Social media", size: "1080 × 1080 px", width: 1080, height: 1080,
    build: () => doc("Product promotion", 1080, 1080, [page("#f3f4f6", [
      rect(0, 0, 1080, 1080, "#f3f4f6"),
      imageSlot(80, 80, 600, 920, "Product photo (choose an image)"),
      text("NEW", 720, 140, 300, 56, { weight: 700, color: "#be185d", letterSpacing: 12, align: "left" }),
      text("Product\nName", 720, 230, 320, 92, { weight: 700, color: "#111827", align: "left" }),
      text("One line on why people will love it.", 720, 470, 300, 36, { color: "#374151", align: "left", lines: 3 }),
      rect(720, 840, 280, 100, "#111827", { radius: 50, name: "Button" }),
      text("Shop now", 720, 868, 280, 40, { weight: 700, color: "#ffffff" }),
    ])]),
  },
  {
    id: "instagram-post", label: "Quote post", group: "Social media", size: "1080 × 1080 px", width: 1080, height: 1080,
    build: () => doc("Quote post", 1080, 1080, [page("#fef9c3", [
      text("“", 90, 70, 300, 300, { font: "serif", color: "#b7791f", align: "left", lineHeight: 1 }),
      text("Write a short, memorable line here. Keep it to two or three lines.", 120, 360, 840, 72, { font: "serif", color: "#3f2a14", lines: 4 }),
      line(440, 760, 200, "#b7791f", 6),
      text("@yourhandle", 120, 820, 840, 40, { color: "#7c4a1e" }),
    ])]),
  },
  {
    id: "carousel", label: "Carousel (4 slides)", group: "Social media", size: "1080 × 1350 px, 4 pages", width: 1080, height: 1350,
    build: () => doc("Carousel", 1080, 1350, [
      page("#052e16", [text("5 tips for\nyour topic", 90, 420, 900, 130, { weight: 700, color: "#ffffff", align: "left" }), text("Swipe →", 90, 1150, 900, 48, { color: "#4ade80", align: "left" })]),
      ...[1, 2, 3].map((n) => page("#f0fdf4", [
        text(String(n).padStart(2, "0"), 90, 140, 300, 160, { weight: 700, color: "#166534", align: "left", lineHeight: 1 }),
        text(`Tip ${n} headline`, 90, 380, 900, 84, { weight: 700, color: "#052e16", align: "left" }),
        text("Explain the tip in a sentence or two. Keep each slide focused on one idea.", 90, 520, 900, 48, { color: "#166534", align: "left", lines: 4, lineHeight: 1.4 }),
        text(`${n + 1} / 4`, 90, 1220, 900, 36, { color: "#4ade80", align: "right" }),
      ])),
    ]),
  },
  {
    id: "youtube-thumbnail", label: "Video thumbnail", group: "Social media", size: "1280 × 720 px (16:9)", width: 1280, height: 720,
    build: () => doc("Video thumbnail", 1280, 720, [page("#111827", [
      imageSlot(640, 0, 640, 720),
      rect(0, 0, 720, 720, "#111827", { name: "Text panel" }),
      text("HOW I", 60, 120, 640, 110, { weight: 700, color: "#fcd34d", align: "left" }),
      text("DID THIS", 60, 240, 640, 130, { weight: 700, color: "#ffffff", align: "left" }),
      rect(60, 470, 360, 90, "#ea580c", { radius: 12, name: "Label" }),
      text("in 7 days", 60, 488, 360, 54, { weight: 700, color: "#ffffff" }),
    ])]),
  },
  {
    id: "presentation", label: "Presentation (3 slides)", group: "Presentations and documents", size: "1920 × 1080 px (16:9), 3 pages", width: 1920, height: 1080,
    build: () => doc("Presentation", 1920, 1080, [
      page("#0c1e3e", [rect(0, 900, 1920, 180, "#1d4ed8"), text("Presentation Title", 140, 360, 1640, 130, { weight: 700, color: "#ffffff", align: "left" }), text("Subtitle · Presenter name · Date", 140, 540, 1640, 56, { color: "#bfdbfe", align: "left" })]),
      page("#ffffff", [rect(0, 0, 40, 1080, "#1d4ed8"), text("Section heading", 140, 120, 1640, 90, { weight: 700, color: "#0c1e3e", align: "left" }), text("• First point, in a short phrase\n• Second point\n• Third point", 140, 320, 1100, 60, { color: "#374151", align: "left", lineHeight: 1.6 }), imageSlot(1300, 300, 480, 560)]),
      page("#eff6ff", [text("Thank you", 140, 380, 1640, 150, { weight: 700, color: "#0c1e3e" }), text("Questions? your@email.example", 140, 600, 1640, 56, { color: "#1d4ed8" })]),
    ]),
  },
  {
    id: "certificate", label: "Certificate", group: "Presentations and documents", size: "A4 landscape, 1754 × 1240 px (150 DPI)", width: 1754, height: 1240,
    build: () => doc("Certificate", 1754, 1240, [page("#fefae0", [
      rect(50, 50, 1654, 1140, "#fefae0", { stroke: "#7c4a1e", strokeWidth: 10, name: "Border" }),
      rect(80, 80, 1594, 1080, "#fefae0", { stroke: "#b7791f", strokeWidth: 3, name: "Inner border" }),
      text("CERTIFICATE OF APPRECIATION", 150, 210, 1454, 64, { weight: 700, color: "#3f2a14", letterSpacing: 10, font: "serif" }),
      text("This certificate is presented to", 150, 380, 1454, 44, { italic: true, color: "#7c4a1e", font: "serif" }),
      text("Recipient Name", 150, 480, 1454, 130, { font: "script", color: "#3f2a14" }),
      line(477, 650, 800, "#b7791f", 3),
      text("for describe the reason here", 150, 700, 1454, 44, { color: "#7c4a1e", font: "serif" }),
      line(250, 960, 420, "#3f2a14", 2), text("Name, Title", 250, 980, 420, 34, { color: "#3f2a14", font: "serif" }),
      line(1084, 960, 420, "#3f2a14", 2), text("Date", 1084, 980, 420, 34, { color: "#3f2a14", font: "serif" }),
      ellipse(787, 870, 180, 180, "#b7791f", { name: "Seal" }),
    ])]),
  },
  {
    id: "brochure", label: "Tri-fold brochure", group: "Print", size: "US Letter landscape, 1650 × 1275 px (150 DPI), 2 sides", width: 1650, height: 1275,
    build: () => {
      const col = 550;
      return doc("Brochure", 1650, 1275, [
        page("#ffffff", [
          rect(col * 2, 0, col, 1275, "#0f766e", { name: "Cover panel" }),
          text("Organisation\nName", col * 2 + 50, 420, col - 100, 80, { weight: 700, color: "#ffffff" }),
          text("A short description of what you offer.", col * 2 + 50, 680, col - 100, 34, { color: "#99f6e4", lines: 3 }),
          text("Contact us", col + 50, 120, col - 100, 54, { weight: 700, color: "#042f2e" }),
          text("Address line\nYour City\n+00 00000 00000\nhello@example.com", col + 50, 220, col - 100, 34, { color: "#374151", lineHeight: 1.5 }),
          text("About us", 50, 120, col - 100, 54, { weight: 700, color: "#042f2e" }),
          text("Two or three sentences about your history, mission or team.", 50, 220, col - 100, 32, { color: "#374151", lines: 6, lineHeight: 1.5 }),
          rect(col - 1, 60, 2, 1155, "#e5e7eb", { name: "Fold guide" }),
          rect(col * 2 - 1, 60, 2, 1155, "#e5e7eb", { name: "Fold guide" }),
        ]),
        page("#f0fdfa", [0, 1, 2].map((i) => [
          imageSlot(i * col + 50, 100, col - 100, 360),
          text(`Service ${i + 1}`, i * col + 50, 520, col - 100, 52, { weight: 700, color: "#042f2e" }),
          text("Describe this service in a few lines.", i * col + 50, 600, col - 100, 32, { color: "#0f766e", lines: 5, lineHeight: 1.5 }),
        ]).flat()),
      ]);
    },
  },
  {
    id: "menu", label: "Restaurant menu", group: "Business", size: "A4 portrait, 1240 × 1754 px (150 DPI)", width: 1240, height: 1754,
    build: () => doc("Menu", 1240, 1754, [page("#fffbeb", [
      text("Your Restaurant", 100, 110, 1040, 100, { font: "serif", weight: 700, color: "#7c2d12" }),
      text("MENU", 100, 240, 1040, 48, { color: "#ea580c", letterSpacing: 20 }),
      ...["Starters", "Mains", "Desserts"].flatMap((section, s) => {
        const y = 400 + s * 430;
        return [
          text(section, 120, y, 1000, 56, { font: "serif", weight: 700, color: "#7c2d12", align: "left" }),
          line(120, y + 80, 1000, "#f59e0b", 2),
          ...[0, 1, 2].flatMap((i) => [
            text(`Dish name ${i + 1}`, 120, y + 110 + i * 95, 760, 40, { color: "#3f2a14", align: "left" }),
            text("0.00", 900, y + 110 + i * 95, 220, 40, { color: "#3f2a14", align: "right" }),
            text("Short description of the dish", 120, y + 158 + i * 95, 760, 26, { color: "#9a3412", align: "left", italic: true }),
          ]),
        ];
      }),
    ])]),
  },
  {
    id: "resume", label: "Résumé design", group: "Presentations and documents", size: "A4 portrait, 1240 × 1754 px (150 DPI)", width: 1240, height: 1754,
    build: () => doc("Résumé", 1240, 1754, [page("#ffffff", [
      rect(0, 0, 400, 1754, "#1e1b4b", { name: "Sidebar" }),
      text("Your Name", 460, 110, 720, 80, { weight: 700, color: "#1e1b4b", align: "left" }),
      text("Role you're applying for", 460, 210, 720, 40, { color: "#4338ca", align: "left" }),
      text("CONTACT", 50, 120, 300, 30, { weight: 700, color: "#a78bfa", letterSpacing: 6, align: "left" }),
      text("City, Country\nname@example.com\n+00 00000 00000", 50, 170, 300, 26, { color: "#ffffff", align: "left", lineHeight: 1.6 }),
      text("SKILLS", 50, 400, 300, 30, { weight: 700, color: "#a78bfa", letterSpacing: 6, align: "left" }),
      text("Skill one\nSkill two\nSkill three\nSkill four", 50, 450, 300, 26, { color: "#ffffff", align: "left", lineHeight: 1.6 }),
      ...["EXPERIENCE", "EDUCATION"].flatMap((h, i) => {
        const y = 340 + i * 700;
        return [
          text(h, 460, y, 720, 32, { weight: 700, color: "#4338ca", letterSpacing: 6, align: "left" }),
          line(460, y + 50, 720, "#c7d2fe", 2),
          text(i === 0 ? "Job title · Employer · 2022–present" : "Degree · Institution · Year", 460, y + 80, 720, 32, { weight: 700, color: "#111827", align: "left" }),
          text("Replace with your own achievements. Only include what is true and you can explain in an interview.", 460, y + 130, 720, 26, { color: "#374151", align: "left", lines: 4, lineHeight: 1.5 }),
        ];
      }),
    ])]),
  },
  {
    id: "blank-square", label: "Blank square", group: "Social media", size: "1080 × 1080 px", width: 1080, height: 1080,
    build: () => doc("Untitled design", 1080, 1080, [page("#ffffff", [])]),
  },
];

export function templateById(id: string): Template | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

/** Preset sizes for "Custom size". */
export const SIZE_PRESETS = [
  { label: "Square post 1080 × 1080", w: 1080, h: 1080 },
  { label: "Portrait post 1080 × 1350", w: 1080, h: 1350 },
  { label: "Story 1080 × 1920", w: 1080, h: 1920 },
  { label: "Video thumbnail 1280 × 720", w: 1280, h: 720 },
  { label: "Slide 1920 × 1080", w: 1920, h: 1080 },
  { label: "A4 portrait 1240 × 1754 (150 DPI)", w: 1240, h: 1754 },
  { label: "A4 landscape 1754 × 1240 (150 DPI)", w: 1754, h: 1240 },
  { label: "Visiting card 1050 × 600 (300 DPI)", w: 1050, h: 600 },
  { label: "5 × 7 in card 1500 × 2100 (300 DPI)", w: 1500, h: 2100 },
] as const;
