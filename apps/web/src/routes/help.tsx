import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronDown, CircleHelp } from "lucide-react";
import { InfoPageHeader } from "@/components/InfoPageHeader";
import { useLocale, useT } from "@/i18n";
import { usePageTitle } from "@/lib/site";

export const Route = createFileRoute("/help")({
  component: Help,
});

/** English source guides; Arabic drafts below share these stable section identifiers. */
const GUIDES: { id: string; q: string; a: ReactNode }[] = [
  { id: "start", q: "How do I start?", a: <>Search for what you need at the top of any page (press <kbd>Ctrl</kbd>+<kbd>K</kbd> or <kbd>/</kbd>), or open <Link to="/tools" className="underline">All tools</Link>. Every tool page begins with numbered “How to use” steps.</> },
  { id: "upload", q: "Are my files uploaded?", a: <>Toolkit processes tool inputs in your browser. Hosting still receives normal web requests. If you enable remote images in Markdown, the image hosts receive those addresses. See the <Link to="/privacy" className="underline">privacy policy</Link>.</> },
  { id: "account", q: "Do I need an account? Is it really free?", a: <>No account, no subscription and no watermarks. The site runs without paid servers or databases, so it can stay free.</> },
  { id: "saving", q: "Is my work saved?", a: <>Only if you choose. Tools that can keep your work (budgets, invoices, flashcards, the careers workspace, your asset library) have a “Remember” option that is off by default. Turning it off deletes the saved copy. You can make an encrypted backup or delete everything in <Link to="/settings" className="underline">Settings</Link>.</> },
  { id: "offline", q: "Does it work offline?", a: <>Toolkit caches program files as you use them. For a full offline copy use the download button in Settings. OCR models require a separate download. <Link to="/settings" className="underline">Settings → Offline use</Link> shows whether everything is ready and can download the rest now. If your browser asks to save data, only the basic pages are kept until you choose to download the rest.</> },
  { id: "passport", q: "Will my passport photo be accepted?", a: <>The photo tool crops and sizes your photo to the published rules and checks the file. It never retouches your face. The authority that issues the document makes the final decision, so read its official page (linked on every standard).</> },
  { id: "pdf", q: "My PDF won't open or is too big", a: <>Password-protected PDFs must be unlocked with their password first (<Link to="/unlock-pdf" className="underline">Unlock PDF</Link>). To make a PDF smaller, try <Link to="/compress-pdf" className="underline">Compress PDF</Link>: clean-up keeps text sharp; turning pages into pictures shrinks scans the most.</> },
  { id: "soon", q: "Why do some tools say “Coming soon”?", a: <>Some tools are still being built to the same rules: on your device, free, no uploads. They are shown so you know what is coming; they are not links until they work. Video, audio, recording and text recognition (OCR) are already available.</> },
  { id: "language", q: "Can I use it in my language?", a: <>The menus and home page are available in English, Telugu, Hindi, Spanish and Arabic (draft translations; Arabic reads right to left). Tool pages are in English for now. Change the language at the top of the page.</> },
];

/** Arabic draft, like the existing interface catalogue; awaiting native-speaker review. */
const AR_GUIDES: Record<string, { q: string; a: ReactNode }> = {
  start: { q: "كيف أبدأ؟", a: <>ابحث عن الأداة في أعلى الصفحة، أو اضغط Ctrl+K أو /، أو افتح <Link to="/tools" className="underline">كل الأدوات</Link>. تبدأ كل صفحة أداة بخطوات مرقمة تشرح طريقة الاستخدام.</> },
  upload: { q: "هل تُرفع ملفاتي؟", a: "تُعالج الملفات والنصوص داخل متصفحك. يتلقى موقع الاستضافة طلبات الويب المعتادة. إذا سمحت بعرض صور خارجية في محرر Markdown، فقد تتلقى خوادم الصور عناوينها ومعلومات الاتصال. أبقِ هذا الخيار معطّلًا للمستندات الخاصة." },
  account: { q: "هل أحتاج إلى حساب؟ وهل الاستخدام مجاني؟", a: "لا تحتاج إلى حساب أو اشتراك، ولا تُضاف علامات مائية. يعمل الموقع دون خوادم مدفوعة أو قواعد بيانات مدفوعة." },
  saving: { q: "هل يُحفظ عملي؟", a: <>يُحفظ فقط إذا اخترت ذلك. يتوفر خيار للتذكر على هذا الجهاز في الأدوات التي تدعم الحفظ، وهو متوقف افتراضيًا. يؤدي إيقافه إلى حذف النسخة المحفوظة. يمكنك إنشاء نسخة احتياطية مشفرة أو حذف البيانات من <Link to="/settings" className="underline">الإعدادات</Link>.</> },
  offline: { q: "هل يعمل دون اتصال؟", a: <>يحتفظ المتصفح بملفات البرنامج الأساسية والأدوات التي تزورها. لا تشمل النسخة ملفاتك الشخصية. يتطلب تنزيل بقية الأدوات اختيارك، وللتعرّف على النصوص تنزيل منفصل. افتح <Link to="/settings" className="underline">الإعدادات ← الاستخدام دون اتصال</Link> للتحقق من اكتمال التنزيل أو تنزيل الملفات المتبقية.</> },
  passport: { q: "هل ستُقبل صورة جواز سفري؟", a: "تقص الأداة الصورة وتضبط حجمها وفق المتطلبات المنشورة، وتفحص خصائص الملف. لا تُعدّل ملامح الوجه. تتخذ الجهة المصدرة القرار النهائي؛ راجع المصدر الرسمي المرتبط بكل معيار." },
  pdf: { q: "ملف PDF لا يفتح أو حجمه كبير جدًا", a: <>يجب فتح ملفات PDF المحمية باستخدام كلمة مرورها أولًا عبر <Link to="/unlock-pdf" className="underline">أداة فتح PDF</Link>. لتقليل الحجم، جرّب <Link to="/compress-pdf" className="underline">ضغط PDF</Link>. يحافظ التنظيف على وضوح النص، بينما قد يقلل تحويل الصفحات إلى صور حجم المستندات الممسوحة أكثر.</> },
  soon: { q: "لماذا تظهر عبارة «قريبًا» لبعض الأدوات؟", a: "بعض الأدوات ما زالت قيد التطوير لتعمل على جهازك مجانًا ودون رفع الملفات. لا تصبح روابط قابلة للاستخدام حتى تعمل. أدوات الفيديو والصوت والتسجيل والتعرف على النصوص متاحة بالفعل." },
  language: { q: "هل يمكنني استخدام الموقع بلغتي؟", a: "القوائم والصفحة الرئيسية متاحة بالإنجليزية والتيلجو والهندية والإسبانية والعربية، والترجمات مسودات. العربية من اليمين إلى اليسار. معظم صفحات الأدوات بالإنجليزية حاليًا. يمكنك تغيير اللغة أعلى الصفحة، والبحث بكلمات شائعة من هذه اللغات." },
};

function Help() {
  const t = useT();
  const { locale } = useLocale();
  usePageTitle(t("help.title"));
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      <InfoPageHeader icon={CircleHelp} title={t("help.title")} intro={t("help.intro")}>
        {locale !== "en" && locale !== "ar" && <p role="note" className="rounded-xl border-s-4 border-warning bg-card p-4 text-sm leading-relaxed text-muted-foreground">{t("help.englishOnly")}</p>}
        {locale === "ar" && <p role="note" className="rounded-xl border-s-4 border-warning bg-card p-4 text-sm leading-relaxed text-muted-foreground">هذه ترجمة مسودة لم يراجعها متحدث أصلي بعد.</p>}
      </InfoPageHeader>
      <div lang={locale === "ar" ? "ar" : "en"} className="divide-y rounded-2xl border bg-card px-4 shadow-sm sm:px-6">
        {GUIDES.map((guide) => { const g = { ...guide, ...(locale === "ar" ? AR_GUIDES[guide.id] : {}) }; return (
          <details key={g.id} id={g.id} className="group">
            <summary className="cursor-pointer list-none rounded-lg py-4 font-semibold hover:text-primary marker:hidden group-open:text-primary">
              <span className="flex items-center justify-between gap-3">
                {g.q}
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-primary">
                  <ChevronDown className="size-4 group-open:rotate-180 transition" />
                </span>
              </span>
            </summary>
            <p className="max-w-2xl pb-4 leading-relaxed text-muted-foreground">{g.a}</p>
          </details>
        ); })}
      </div>
    </div>
  );
}
