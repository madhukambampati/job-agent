/** Papers made with the invoice form. `words` replaces the invoice's own words; both are translated. */
export type PaperKind = { title: string; number: string; /** Days until the second date, or null when the paper has only one. */ days: number | null; words: Record<string, string> };

const plain = {
  "Quick Invoice": "Quick form", "Advanced Invoice": "Advanced form", "Advanced invoice options": "Advanced options", "Invoice mode": "Form type", "Invoice details": "Details", "Invoice preview": "Preview",
  "Downloaded invoice PDF": "Downloaded PDF", "New invoice": "Start a new one", "Open invoice file": "Open saved file", "Save invoice file": "Save editable file",
  "Start a new invoice? Your business details stay; client, items and notes are cleared.": "Start a new one? Your business details stay; everything else is cleared.",
  "Advanced values are included in this invoice. Open Advanced Invoice to review them; switching modes never clears your data.": "Advanced values are included. Open the advanced form to review them.",
  "Saves your details, logo, currency, terms and next invoice number in this browser only. Client details and items are never saved. Turning this off deletes the saved copy.": "Saves your details, logo, currency and terms in this browser only, shared with the invoice page. Turning this off deletes the saved copy.",
};

export const KINDS = {
  quotation: { title: "Quotation", number: "QUO-0001", days: 30, words: { ...plain, Invoice: "Quotation", "Invoice number": "Quotation number", "Bill to": "Quotation for", "Due date": "Valid until", Due: "Valid until" } },
  order: { title: "Purchase Order", number: "PO-0001", days: 14, words: { ...plain, Invoice: "Purchase Order", "Invoice number": "Order number", "Bill to": "Supplier", "Client name": "Supplier name", "Due date": "Deliver by", Due: "Deliver by" } },
  credit: { title: "Credit Note", number: "CN-0001", days: null, words: { ...plain, Invoice: "Credit Note", "Invoice number": "Credit note number", "Bill to": "Credit to", "Balance due": "Credit left", Paid: "Already refunded", "Amount already paid": "Already refunded" } },
  receipt: { title: "Receipt", number: "REC-0001", days: null, words: { ...plain, Invoice: "Receipt", "Invoice number": "Receipt number", "Bill to": "Received from" } },
} satisfies Record<string, PaperKind>;
