# Regenerate: pip install pillow pillow-heif; python generate.py . && cp photo.heic photo.heif
# then: python -c "from PIL import Image; Image.open('photo.jpg').save('photo.avif', quality=80)"
# Generates small, original test images (no third-party content). Run with Pillow + pillow-heif.
import io, struct, zlib, zipfile, sys
from PIL import Image, ImageDraw
import pillow_heif
pillow_heif.register_heif_opener()
out = sys.argv[1]
W, H = 80, 60
def pattern(mode="RGB"):
    im = Image.new(mode, (W, H))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W//2-1, H//2-1], fill=(220, 30, 30) + ((255,) if mode=="RGBA" else ()))
    d.rectangle([W//2, 0, W-1, H//2-1], fill=(30, 180, 30) + ((255,) if mode=="RGBA" else ()))
    d.rectangle([0, H//2, W//2-1, H-1], fill=(30, 30, 220) + ((255,) if mode=="RGBA" else ()))
    d.rectangle([W//2, H//2, W-1, H-1], fill=(250, 250, 250) + ((255,) if mode=="RGBA" else ()))
    return im
def exif(orientation=1, gps=True):
    e = Image.Exif()
    e[0x010F] = "ExampleCam"; e[0x0110] = "Test Model 1"; e[0x0131] = "Fixture generator"
    e[0x0112] = orientation
    e[0x011A] = 300.0; e[0x011B] = 300.0; e[0x0128] = 2
    ex = e.get_ifd(0x8769); ex[0x9003] = "2024:01:02 03:04:05"
    if gps:
        g = e.get_ifd(0x8825)
        g[1] = "N"; g[2] = (0.0, 30.0, 0.0); g[3] = "E"; g[4] = (0.0, 30.0, 0.0)
    return e
p = pattern()
p.save(f"{out}/photo.jpg", quality=92, dpi=(300, 300), exif=exif(), comment=b"Fixture comment")
# Stored landscape, EXIF says rotate 90 CW to display (orientation 6) -> displays 60x80.
p.save(f"{out}/rotated.jpg", quality=92, exif=exif(orientation=6, gps=False))
pa = pattern("RGBA"); ImageDraw.Draw(pa).rectangle([0, 0, 9, 9], fill=(0, 0, 0, 0))
from PIL.PngImagePlugin import PngInfo
info = PngInfo(); info.add_text("Author", "Example Author"); info.add_text("Comment", "Fixture")
pa.save(f"{out}/photo.png", pnginfo=info, dpi=(72, 72))
p.save(f"{out}/photo.webp", quality=90, exif=exif())
p.save(f"{out}/photo.heic", quality=90, exif=exif().tobytes())
p.save(f"{out}/photo.bmp")
p.convert("RGBA").save(f"{out}/photo.ico", sizes=[(W, H)])  # one 80 x 60 PNG-compressed entry
p.save(f"{out}/photo.tiff", compression="tiff_lzw", dpi=(200, 200))
p.save(f"{out}/photo-deflate.tiff", compression="tiff_adobe_deflate")
frames = [pattern(), pattern().transpose(Image.Transpose.FLIP_LEFT_RIGHT)]
frames[0].save(f"{out}/animated.gif", save_all=True, append_images=frames[1:], duration=200, loop=0)
open(f"{out}/drawing.svg", "w").write('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60" viewBox="0 0 80 60"><rect width="40" height="30" fill="#dc1e1e"/><rect x="40" width="40" height="30" fill="#1eb41e"/><rect y="30" width="40" height="30" fill="#1e1edc"/><rect x="40" y="30" width="40" height="30" fill="#fafafa"/></svg>\n')
open(f"{out}/viewbox-only.svg", "w").write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><circle cx="200" cy="150" r="100" fill="#1e1edc"/></svg>\n')
# A PNG whose header claims 50000 x 50000 pixels (a "decompression bomb" shape). Valid chunk CRCs.
buf = io.BytesIO(); Image.new("RGB", (1, 1)).save(buf, "PNG"); b = bytearray(buf.getvalue())
ihdr = struct.pack(">II", 50000, 50000) + bytes(b[24:29])
b[16:29] = ihdr; b[29:33] = struct.pack(">I", zlib.crc32(b"IHDR" + ihdr) & 0xffffffff)
open(f"{out}/huge-dimensions.png", "wb").write(bytes(b))
open(f"{out}/not-an-image.jpg", "w").write("This is plain text with a .jpg name.\n")
with zipfile.ZipFile(f"{out}/sample.zip", "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("readme.txt", "hello\n"); z.writestr("folder/data.csv", "a,b\n1,2\n")
