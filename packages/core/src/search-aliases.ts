/** Local task intent and multilingual aliases; no remote query service or user-data transmission. */
const tasks: [string, string[]][] = [
  ["compress pdf", ["make my pdf smaller", "make pdf smaller", "reduce pdf file size", "shrink pdf", "reducir mi pdf", "reducir pdf", "pdf छोटा करें", "pdf का आकार कम करें", "నా pdf చిన్నదిగా చేయి", "pdf చిన్నదిగా చేయండి", "تصغير ملف pdf"]],
  ["merge pdf", ["combine documents", "combine pdf files", "join documents", "combinar documentos", "दस्तावेज़ जोड़ें", "పత్రాలు కలపండి", "دمج المستندات"]],
  ["image compressor", ["reduce photo size", "make photo smaller", "make my photo smaller", "reduce image file size", "reducir tamaño de foto", "फोटो का साइज कम करें", "ఫోటో సైజు తగ్గించు", "تقليل حجم الصورة"]],
  ["heic jpg", ["convert iphone photo", "iphone photo to jpg", "convertir foto de iphone", "iphone फोटो बदलें", "ఐఫోన్ ఫోటో మార్చు", "تحويل صورة آيفون"]],
  ["invoice generator", ["invoice maker", "bill maker", "make an invoice", "make invoice", "crear factura", "hacer factura", "बिल बनाएं", "चालान बनाएं", "బిల్లు తయారు చేయి", "ఇన్వాయిస్ తయారు చేయండి", "إنشاء فاتورة"]],
  ["remove background", ["remove bg", "bg remover", "background remover", "quitar fondo", "fondo transparente", "बैकग्राउंड हटाएँ", "నేపథ్యం తొలగించు", "إزالة الخلفية"]],
  ["design studio", ["poster maker", "make a poster", "crear cartel", "पोस्टर बनाएं", "పోస్టర్ తయారు చేయి", "إنشاء ملصق"]],
  ["merge videos", ["join videos", "combine videos", "unir vídeos", "unir videos", "वीडियो जोड़ें", "వీడియోలు కలపండి", "دمج الفيديوهات"]],
  ["passport photo maker", ["passport photo size", "tamaño foto pasaporte", "पासपोर्ट फोटो आकार", "పాస్‌పోర్ట్ ఫోటో సైజు", "مقاس صورة جواز السفر"]],
  ["image text ocr", ["extract text from image", "read text from photo", "extraer texto de imagen", "चित्र से पाठ निकालें", "చిత్రం నుంచి టెక్స్ట్", "استخراج النص من الصورة"]],
  ["watermark repair", ["watermark remover", "remove watermark", "repair watermark", "reparar marca de agua", "वॉटरमार्क सुधार", "వాటర్‌మార్క్ మరమ్మతు", "إصلاح العلامة المائية"]],
];
const concepts: [string, string[]][] = [
  ["pdf", ["पीडीएफ", "పిడిఎఫ్", "بي دي إف"]],
  ["image", ["imagen", "imágenes", "तस्वीर", "छवि", "చిత్రం", "చిత్రాలు", "صورة", "صور", "الصورة"]],
  ["photo", ["foto", "fotografía", "फोटो", "ఫోటో", "ఫోటోలు", "صورة شخصية"]],
  ["resize", ["cambiar tamaño", "redimensionar", "आकार बदलें", "आकार बदलना", "परिमाण", "పరిమాణం మార్చు", "పరిమాణం మార్చండి", "تغيير الحجم", "تغيير حجم"]],
  ["compress", ["comprimir", "compresión", "संपीड़ित", "कंप्रेस", "కుదించు", "కంప్రెస్", "ضغط", "تصغير"]],
  ["convert", ["convertir", "conversor", "बदलें", "रूपांतरण", "మార్చు", "మార్చండి", "تحويل"]],
  ["merge", ["unir", "combinar", "जोड़ें", "मिलाएं", "కలపండి", "కలపడం", "دمج"]],
  ["split", ["dividir", "अलग करें", "बाँटें", "విభజించు", "విభజించండి", "تقسيم"]],
  ["rotate", ["girar", "घुमाएं", "తిప్పండి", "تدوير"]],
  ["crop", ["recortar", "काटें", "కత్తిరించు", "اقتصاص"]],
  ["passport", ["pasaporte", "पासपोर्ट", "పాస్‌పోర్ట్", "పాస్పోర్ట్", "جواز السفر", "جواز سفر"]],
  ["signature", ["firma", "हस्ताक्षर", "సంతకం", "توقيع", "التوقيع"]],
  ["document", ["documento", "दस्तावेज़", "పత్రం", "مستند", "وثيقة"]],
  ["text", ["texto", "पाठ", "टेक्स्ट", "వచనం", "టెక్స్ట్", "نص", "النص"]],
  ["video", ["vídeo", "वीडियो", "వీడియో", "فيديو", "الفيديو"]],
  ["audio", ["sonido", "ऑडियो", "ఆడియో", "صوت", "الصوت"]],
  ["record", ["grabar", "रिकॉर्ड", "రికార్డ్", "تسجيل"]],
  ["invoice", ["factura", "चालान", "ఇన్వాయిస్", "فاتورة"]],
  ["bill", ["cuenta", "बिल", "బిల్లు", "الفاتورة"]],
  ["loan", ["préstamo", "ऋण", "రుణం", "قرض"]],
  ["interest", ["interés", "ब्याज", "వడ్డీ", "فائدة"]],
  ["salary", ["salario", "वेतन", "జీతం", "راتب"]],
  ["budget", ["presupuesto", "बजट", "బడ్జెట్", "ميزانية"]],
  ["calculator", ["calculadora", "कैलकुलेटर", "గణన", "حاسبة", "حساب"]],
  ["resume", ["currículum", "जीवनवृत्त", "రెజ్యూమ్", "السيرة الذاتية", "سيرة ذاتية"]],
  ["job", ["empleo", "नौकरी", "ఉద్యోగం", "وظيفة", "وظائف"]],
  ["password", ["contraseña", "पासवर्ड", "పాస్‌వర్డ్", "كلمة المرور"]],
  ["count", ["contar", "गिनती", "లెక్కించు", "عدد"]],
  ["word", ["palabras", "शब्द", "పదాలు", "كلمات"]],
  ["qr", ["क्यूआर", "క్యూఆర్", "رمز الاستجابة السريعة"]],
  ["", ["de", "el", "la", "las", "los", "mi", "un", "una", "का", "की", "के", "को", "मेरा", "నా", "యొక్క", "చేయండి", "من", "إلى", "في"]],
];

const fold = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
const buildAliases = (entries: [string, string[]][]) => entries.flatMap(([word, terms]) => terms.map((term) => [fold(term), word] as const)).sort((a, b) => b[0].length - a[0].length);
// Check cheap literal membership before testing Unicode boundaries. Compiling
// hundreds of property-escape patterns on the first keypress blocked input.
const aliases = [...buildAliases(tasks), ...buildAliases(concepts)];
const boundaryPatterns = new Map<string, RegExp>();
export function translateSearch(query: string): string {
  let text = fold(query).replace(/\s+/g, " ").trim();
  for (const [term, word] of aliases) {
    if (!text.includes(term)) continue;
    let pattern = boundaryPatterns.get(term);
    if (!pattern) {
      pattern = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${term}(?![\\p{L}\\p{M}\\p{N}])`, "gu");
      boundaryPatterns.set(term, pattern);
    }
    text = text.replace(pattern, word);
  }
  return text;
}
