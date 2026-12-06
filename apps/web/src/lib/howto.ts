import type { ToolEntry } from "@platform/core";
import { devHowTo } from "@platform/dev-tools";

/**
 * Step-by-step "How to use" instructions shown at the top of each tool page. English, like the
 * tool pages. Keep each step one short, concrete action, in the order the page shows it.
 */
const STEPS: Record<string, string[]> = {
  // Image tools
  "image-converter": ["Choose one or more images, or drop them on the box. iPhone HEIC photos work too.", "Pick the format you want (JPG, PNG, WebP, AVIF, BMP or TIFF) and, where offered, the quality.", "Start the conversion, check the result and its size, then download."],
  "image-compressor": ["Choose the images you want to make smaller.", "Move the quality slider: lower means a smaller file. Optionally set a maximum width.", "Compare the before and after sizes, then download."],
  "compress-image-to-size": ["Choose your image.", "Type the size you need, for example 50 KB, as your form asks.", "Press Compress. The tool finds the best quality under that size; download the result."],
  "image-resizer": ["Choose one or more images.", "Pick how to resize: exact pixels, a width, a height, the longest side or a percentage.", "Resize and download."],
  "image-cropper": ["Choose an image.", "Drag the box over the part you want to keep, type exact pixel values, or pick a shape such as square or 16:9.", "Crop and download."],
  "rotate-flip-image": ["Choose your images.", "Press rotate left or right, or flip, until they look right.", "Download the turned images."],
  "image-metadata": ["Choose a photo.", "Read what is hidden inside it: camera, date and, if present, GPS location.", "Remove it and download a clean copy that is safer to share."],
  "image-dimensions-dpi": ["Choose an image.", "See its size in pixels, its DPI and its printed size.", "Change the DPI if a form asks for it (for example 300) and download. The image is not re-compressed."],
  "file-inspector": ["Choose any file.", "See its real type (read from the file itself, not its name), size and details.", "Use this to check a file before you upload it to a form."],
  // PDF tools
  "merge-pdf": ["Choose two or more PDFs, or drop them on the box.", "Put them in order with the ↑ and ↓ buttons.", "Press Merge, then download the single PDF."],
  "split-pdf": ["Choose a PDF.", "Pick how to split it: every page, or your own page ranges such as 1-3, 5.", "Press Split and download the files, one at a time or as a ZIP."],
  "organize-pdf": ["Choose a PDF. A thumbnail of every page appears.", "Rotate, reorder or remove pages.", "Save and download the new PDF."],
  "images-to-pdf": ["Choose your photos or scans.", "Put them in the order you want; each image becomes one page.", "Create the PDF and download it."],
  "pdf-to-images": ["Choose a PDF.", "Pick JPG or PNG, the quality, and which pages you want.", "Press Convert and download the images."],
  "compress-pdf": ["Choose a PDF.", "Pick a method: clean up unused data (keeps text sharp), turn pages into compressed pictures, or fit a size limit such as 200 KB.", "Compare the sizes and download."],
  "pdf-page-numbers": ["Choose a PDF.", "Pick where the numbers go, the first number and the style.", "Press Add numbers and download."],
  "pdf-metadata": ["Choose a PDF.", "See its hidden details: author, software, dates and earlier saved versions.", "Save a copy without them and download it."],
  "protect-pdf": ["Choose a PDF.", "Type a strong password and choose whether printing, copying and editing are allowed. Keep the password safe: it cannot be recovered.", "Download the protected PDF."],
  "unlock-pdf": ["Choose a password-protected PDF you are allowed to unlock.", "Type its password. Nothing is guessed or bypassed.", "Download a copy without the password."],
  "redact-pdf": ["Choose a PDF.", "Find the words to hide (for example an account number) or draw boxes over areas.", "Apply the redaction: the content is deleted, not just covered, and the result is checked. Download it."],
  "txt-to-pdf": ["Type or paste your text, or choose a .txt file.", "Pick the page size and margins.", "Create the PDF and download it."],
  "delete-pdf-pages": ["Choose a PDF.", "Type the pages to remove, for example 2, 5-7.", "Press Delete pages and download the new PDF."],
  "rotate-pdf": ["Choose a PDF.", "Pick the angle and, if you like, only some pages.", "Press Rotate pages and download."],
  "reverse-pdf": ["Choose a PDF.", "Press Reverse page order.", "Download the PDF, now last page first."],
  "duplicate-pdf-pages": ["Choose a PDF.", "Type the pages to copy and how many copies, and where they go.", "Press Duplicate pages and download."],
  "extract-odd-even-pages": ["Choose a PDF.", "Pick odd or even pages.", "Press Extract pages and download."],
  "interleave-pdf": ["Choose the PDF of front sides, then the PDF of back sides.", "If you scanned the backs from the last page, tick that option.", "Press Merge front and back scans and download."],
  "watermark-pdf": ["Choose a PDF.", "Type the watermark text and pick its position; open Look and pages for size, colour and opacity.", "Press Add watermark and download."],
  "pdf-header-footer": ["Choose a PDF.", "Type text into any of the six boxes; {n}, {total}, {date} and {file} are filled in for each page.", "Press Add header and footer and download."],
  "add-date-to-pdf": ["Choose a PDF.", "Pick the date, an optional label and the corner.", "Press Add date and download."],
  "bates-numbering": ["Choose a PDF.", "Set the prefix, first number and number of digits.", "Press Add Bates numbers and download."],
  "n-up-pdf": ["Choose a PDF.", "Pick how many pages per sheet, the paper size and orientation.", "Press Make N-up PDF and download."],
  "pdf-booklet": ["Choose a PDF.", "Pick the paper size.", "Press Make booklet, then print double-sided (flip on short edge), fold and staple."],
  "resize-pdf": ["Choose a PDF.", "Pick the paper size you need.", "Press Resize and download."],
  "pdf-margins": ["Choose a PDF.", "Type the margin to add.", "Press Add margins and download."],
  "crop-pdf": ["Choose a PDF.", "Type how much to trim from each side, or press Detect white margins.", "Press Crop PDF and download."],
  "inspect-pdf": ["Choose a PDF.", "Read the report: pages, sizes, version, fonts, attachments, colours and what takes up space.", "Save any attachments you need. The PDF is not changed."],
  "pdf-to-text": ["Choose a PDF.", "Press Extract text and check the preview.", "Download the text file."],
  "pdf-word-counter": ["Choose a PDF.", "Press Count words.", "Read the totals, and open Words per page for each page."],
  "pdf-to-html": ["Choose a PDF.", "Press Convert to HTML and check the preview.", "Download the web page."],
  "flatten-pdf": ["Choose a filled-in PDF form.", "Press Flatten form.", "Download the PDF; the answers can no longer be edited."],
  "extract-pdf-images": ["Choose a PDF.", "Press Extract images.", "Download the pictures one by one or all as a ZIP."],
  "pdf-viewer": ["Choose a PDF.", "Zoom, jump to a page or search for words.", "Press Present full screen to show it page by page; use the arrow keys and Esc."],
  // Government and forms
  "government-standards": ["Browse the official standards (United States, United Kingdom, India).", "Open it to see the official photo, signature or file rules and the source link.", "Use the linked tools to prepare a matching photo, signature or file."],
  "passport-photo": ["Pick the country and document, for example US passport (printed).", "Choose a clear, front-facing photo with a plain, light background.", "Adjust the crop so the head fits the official size, then read the check list.", "Download the photo, or a print sheet with several copies. Photos are never retouched."],
  "signature-resizer": ["Sign on white paper and take a photo or scan, then choose it here.", "The tool cleans the background; adjust the crop if needed.", "Pick the form's size rules and download the signature file."],
  "document-checker": ["Pick the form's rules from the list, or type your own (size, type, pixels).", "Choose your file.", "Read the pass or fail list, and fix anything marked with the linked tools."],
  // Documents and text
  "invoice-generator": ["Fill in your details, your client's details and the invoice number.", "Add each item with its quantity, price and tax rate. Discounts, shipping and totals are worked out for you.", "Print it to PDF, or save it to edit later."],
  "markdown-editor": ["Type or paste Markdown, or open a .md file.", "See the formatted preview as you type. Use the toolbar for bold, lists, links and tables.", "Save it as .md or as an HTML page, or print it to PDF."],
  "word-counter": ["Type or paste your text.", "Read the words, characters, sentences and paragraphs as you type.", "See reading and speaking time and your most used words."],
  "text-cleaner": ["Paste your text.", "Pick what to do: change case (UPPER, Title, snake_case…), remove duplicate lines or extra spaces, or sort lines.", "Copy the result."],
  "text-compare": ["Paste the original text.", "Paste the changed text.", "See added and removed lines. Choose whether to ignore case and spacing."],
  "regex-tester": ["Type your regular expression and pick its flags.", "Paste the text to test it on. Matches are highlighted as you type.", "Read the match list and groups, or try the replace box."],
  // Everyday
  "scientific-calculator": ["Type an expression such as 2^10 + sqrt(16), or use the buttons.", "Press = or Enter to see the answer. Switch between degrees and radians for trigonometry.", "Earlier answers are kept in the history list."],
  "percentage-calculator": ["Pick what you want to know, for example 'What is X% of Y?'.", "Type the numbers.", "Read the answer and the working shown under it."],
  "date-calculator": ["Pick what you need: exact age, days between two dates, next birthday, or adding and subtracting time.", "Choose the dates and numbers.", "Read the result."],
  "unit-converter": ["Pick a category such as length, weight or temperature.", "Type a value and choose the units.", "Read the converted value."],
  "password-generator": ["Pick the length and the kinds of characters.", "Press Generate. The password is made on this device and never sent anywhere.", "Copy it into your password manager."],
  // Finance
  "emi-calculator": ["Type the loan amount, interest rate and number of months or years.", "Read the monthly payment and the total interest.", "Open the schedule to see every payment, and download it as CSV."],
  "interest-calculator": ["Pick simple or compound interest.", "Type the amount, rate and time.", "Read the interest and final amount, with the yearly breakdown."],
  "savings-planner": ["Type your goal amount.", "Choose a target date to see the monthly amount, or a monthly amount to see how long it takes.", "Read your plan."],
  "bill-splitter": ["Type the bill total and tip.", "Add the people, and split evenly or by shares.", "Read what each person pays. Shares are rounded so they add up exactly."],
  "wage-calculator": ["Type your pay and your working pattern (hours per day, days per week).", "See it as hourly, daily, weekly, monthly and yearly pay.", "For overtime, set your threshold and multiplier to estimate a week's pay."],
  "budget-planner": ["Add your monthly income.", "Add each expense with a group.", "See what is left and where the money goes, and download a CSV. Choose 'Remember' only if you want it kept on this device."],
  // Students
  "gpa-calculator": ["Start from a 4-point or 10-point example scale and edit it to match your institution.", "Add each course with its grade and credits.", "Read your GPA, and your CGPA across terms."],
  "grade-calculator": ["Add each assessment with its weight and your mark.", "Type the grade you are aiming for.", "See your current grade and what you need on the rest."],
  "attendance-calculator": ["Type classes held and classes attended.", "Type the required percentage, for example 75%.", "See your percentage and how many classes you can miss or must attend."],
  "pomodoro-timer": ["Pick the focus and break lengths, or keep 25 and 5 minutes.", "Press Start and work until the timer rings.", "Take the break, then start the next round."],
  flashcards: ["Make cards with a question and an answer, or import them from a list or CSV.", "Study: flip each card and mark whether you knew it.", "Cards you miss come back sooner (Leitner boxes). Export as TSV if you like."],
  "citation-generator": ["Pick the source type (book, journal article or web page) and the style (APA 7 or MLA 9).", "Fill in the details you have.", "Copy the citation, or add it to your sorted reference list."],
  "student-resources": ["Filter by country or type.", "Read each programme's summary and the date it was checked.", "Open the official page to apply."],
  // Learning
  "learning-academy": ["Pick a course.", "Open the first lesson, read it, then try the quick check and labs.", "Finish the final assessment for a completion record. It is not an accredited certificate."],
  "free-learning-resources": ["Filter by topic.", "Read what each resource offers.", "Open it on its official site."],
  techvisual: ["Pick a visual lab, for example how a web request works.", "Press Play, or step forward and back.", "Change the experiment switches and watch what happens."],
  "code-playground": ["Type JavaScript in the editor or pick an example.", "Press Run. Code runs in a locked sandbox with no internet and a 3-second limit.", "Read the output and errors below."],
  // Move abroad
  "newcomer-canada": ["Pick your province and a topic: SIN, banking, health card, renting or settlement services.", "Read the summary and the date it was checked.", "Open the official link to apply or learn more."],
  "settlement-planner": ["Go through the tasks, from before you leave to your first month.", "Open each task's official page.", "Tick tasks as you finish them. Choose 'Remember' to keep your progress on this device."],
  "work-hours-tracker": ["Add each shift with start, end and break.", "See weekly totals, for example to stay within student work limits.", "Download your hours as CSV."],
  "scam-awareness": ["Pick the kind of message or offer: rental, job or government.", "Tick the warning signs you notice.", "If it looks like a scam, use the official reporting links."],
  // Studios
  "audio-studio": ["Add audio files or press \"Set up a recording\" to record from your microphone; each becomes a clip on the selected track.", "Drag clips to move them, drag their edges to trim, and use Split, fades, volume and the clean-up buttons on the selected clip.", "Press Play to listen, then choose a format and press \"Export mix\"."],
  "audio-converter": ["Choose one or more audio files.", "Pick the output format and, if you like, a sample rate, mono or stereo, normalizing and trimming silence.", "Press Convert, listen to the results and download them one by one or as a ZIP."],
  "voice-recorder": ["Choose a microphone (or keep the default) and press Start recording; allow the microphone when your browser asks.", "Watch the level meter, and pause or resume as needed. Press Stop when you're done.", "Play the take back, then download it as recorded or as a WAV file."],
  "screen-recorder": ["Choose what to record: your screen, your screen with your camera, or your camera only, and whether to include your microphone.", "Press Start recording and pick the tab, window or screen to share in your browser's window.", "Press Stop (or end sharing from the browser's bar), check the preview, then download the video."],
  "video-studio": ["Press \"Add media\" to bring in videos, music and pictures; each goes onto the selected track. Use \"Add text\" for titles.", "Drag clips to move them, drag their edges to trim, press S to split at the playhead, and select a clip to change its size, look, transition, speed or volume.", "Choose a format under Project, add captions if you need them, then open Export, pick MP4 or WebM and press \"Export video\"."],
  "video-tools": ["Choose what you want to do, then choose a video.", "Set the options, such as start and end times or the new size, using the preview to find the right moment.", "Press the button, check the result and download it."],
  "trim-video": ["Choose a video.", "Play or drag the preview to where it should start and press \"Use current time\" under Start; do the same for End.", "Press \"Trim video\", check the result and download it."],
  "split-video": ["Choose a video.", "Type the times to cut at, press \"Add current time\" while previewing, or fill in a cut every few seconds.", "Press \"Split video\" and download the parts one by one or as a ZIP."],
  "merge-videos": ["Add the videos and pictures to join; use the arrows to put them in order.", "Choose the shape, resolution and file type.", "Press \"Join videos\", check the result and download it."],
  "compress-video": ["Choose a video.", "Pick a quality and, for an even smaller file, a smaller size.", "Press \"Compress video\"; the result shows how much smaller it is."],
  "crop-video": ["Choose a video.", "Pick a shape such as Square or Vertical 9:16, or type the area to keep; the bright box shows it.", "Press \"Crop video\" and download the result."],
  "extract-audio-from-video": ["Choose a video.", "Optionally set a start and end, then pick WAV or Opus.", "Press \"Extract audio\" and download the sound file."],
  "video-to-frames": ["Choose a video.", "Set the range and how often to take a picture, and PNG or JPG.", "Press \"Save frames\" and download the ZIP."],
  "video-to-gif": ["Choose a video.", "Set the start and end (up to 15 seconds), frames per second and width.", "Press \"Make GIF\", check it and download it."],
  "design-studio": ["Pick a template or a blank size, such as a social post or an A4 poster.", "Click any text or shape to edit it; add text, shapes or your images from the toolbar.", "Export as PNG, JPG, SVG or PDF."],
  "photo-studio": ["Open a photo.", "Use Adjust for light and colour, Filters for looks, and the tools for crop, select and brush.", "Undo any step, then export as JPG, PNG or WebP."],
  "collage-maker": ["Pick a layout and the size you need.", "Add photos, then adjust each photo's zoom and position.", "Set gaps, borders, corners and background, then download."],
  "asset-library": ["Add the images you use often: logos, photos, backgrounds.", "Use them from any studio with one click.", "Tick 'Keep my asset library' to keep them on this device."],
  // Careers
  "job-search": ["Upload or paste your résumé. It stays in this browser.", "See matching roles (fictional samples for now) and why they match.", "Prepare drafts from your own résumé lines, and track each application."],
};

/** Steps for a tool, falling back to the tool it is a preset of (e.g. HEIC to JPG → Image Converter). */
export function howToFor(tool: ToolEntry): string[] {
  return STEPS[tool.id] ?? (tool.variantOf ? STEPS[tool.variantOf] : undefined) ?? devHowTo(tool.id) ?? [];
}

export const HOWTO_IDS = Object.keys(STEPS);
