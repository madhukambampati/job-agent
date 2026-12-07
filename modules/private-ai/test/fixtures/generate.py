# Regenerate: python generate.py  (needs Pillow and the Liberation Sans font).
# Original sample text rendered as pictures, for the OCR tests; no third-party content.
from PIL import Image, ImageDraw, ImageFont
FONT = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
def page(lines, size=(1200, 400), pt=48):
    im = Image.new("RGB", size, "white")
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, pt)
    for i, line in enumerate(lines):
        d.text((60, 60 + i * int(pt * 1.6)), line, fill="black", font=f)
    return im
page(["Private toolkit sample 2026", "The quick brown fox jumps"]).save("ocr-sample.png")
a = page(["Scanned page one", "Invoice number 4821"], (1240, 1754), 56)
b = page(["Scanned page two", "Total due 315 rupees"], (1240, 1754), 56)
a.save("scanned.pdf", save_all=True, append_images=[b], resolution=150)
