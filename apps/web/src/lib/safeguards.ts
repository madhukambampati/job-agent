// Messages are translated with the shared tool-content catalogue.
const notices = new Map<string, string>();
function register(ids: string, text: string) {
  for (const id of ids.split(" ")) notices.set(id, text);
}
register("unlock-pdf", "Only unlock your own or authorized files. A correct existing opening password is required.");
register("extract-from-text extract-emails", "Use your own text or obtain permission. No crawling, mailing lists or bulk harvesting. Up to 100 email addresses.");
register("signature-resizer", "Use only an authorized signature. A visible image cannot verify identity or certify a document. Check whether the recipient allows resizing or editing.");
register("sign-pdf", "Sign only with permission. A visible signature does not verify identity or create a certificate-based digital signature. Check that the recipient accepts this format.");
register("invoice-generator", "Invoice only real transactions. Check names, amounts, taxes and local requirements before sending. Toolkit provides no accounting or tax advice.");
register("rent-receipt-generator", "Make receipts only for rent that was really paid. False receipts are an offence. The landlord must sign them.");
register("rental-agreement-generator", "This is a draft, not legal advice. Have it checked locally before you sign.");
register("certificate-maker id-card-maker", "Use only for your own organisation. Never make government documents or copy another organisation's design.");
register("chat-to-pdf", "Use only your own chats and respect the other person's privacy.");
register("medicine-schedule", "This chart does not check medicines or doses. Follow your doctor's prescription.");
register("careers", "Match scores are estimates based on your resume and the job description. Employers use their own criteria. No interview or job is guaranteed.");
register("learning-academy", "A completion certificate records self-study only. It is not accredited, independently verified or an official qualification.");
register("certificate-decoder", "This decoder reads certificate fields only. It does not check the live site, trust chain or revocation status. Never paste a private key.");
register("ai-models image-to-text pdf-ocr", "Model downloads use internet data and device storage. Mobile data charges may apply. Check the size before downloading or wait for Wi-Fi.");
register("passport-photo", "Check the official requirements for the selected country and application. File checks do not guarantee acceptance.");
register("password-generator", "Passwords are generated on this device. Clear the results before leaving a shared device.");
register("password-strength-checker hash-generator hash-identifier hmac-generator file-checksum random-token-generator", "Use test values for secrets. Processing is local. Clear sensitive results before leaving a shared device.");
register("jwt-decoder", "Use test values for secrets. Processing is local. Clear sensitive results before leaving a shared device. Decoding does not verify a token.");
register("bmi-calculator calorie-calculator", "Adult estimates for information only. Body composition and individual energy needs vary. Ask a clinician about personal decisions.");
register("emi-calculator interest-calculator", "Estimate assumes the entered rate stays fixed. Fees, taxes, timing and rounding may change your actual result. Check the agreement.");
register("gst-calculator", "Estimate based on the rate you enter. Check the applicable tax rate and rules before filing. This is not tax advice.");
register("voice-recorder screen-recorder", "Get permission from everyone involved. Hide private windows and notifications before sharing. Stop recording when finished.");

export function safeguard(id: string, parent?: string) {
  return notices.get(id) ?? (parent ? notices.get(parent) : undefined);
}
