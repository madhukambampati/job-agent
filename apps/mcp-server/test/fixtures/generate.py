"""Makes small PNGs in formats the PNG decoder must handle, with the expected RGBA pixels.
Palette, grey and 1-bit files come from Pillow; 16-bit and interlaced files are written by the
plain-Python encoder below (Pillow doesn't write those), filtered differently on each row."""
import json, struct, zlib, random
from PIL import Image

random.seed(7)
W, H = 9, 6

def save_json(name, w, h, rgba):
    json.dump({"width": w, "height": h, "rgba": rgba}, open(name + ".json", "w"))

# Pillow: palette with transparency, 1-bit, grey + alpha
p = Image.new("P", (W, H)); p.putpalette([255,0,0, 0,255,0, 0,0,255, 255,255,0])
p.putdata([random.randrange(4) for _ in range(W * H)]); p.info["transparency"] = bytes([255, 128, 0, 255])
p.save("palette.png", transparency=bytes([255, 128, 0, 255]))
save_json("palette", W, H, [v for px in Image.open("palette.png").convert("RGBA").getdata() for v in px])
b = Image.new("1", (W, H)); b.putdata([random.randrange(2) * 255 for _ in range(W * H)]); b.save("onebit.png")
save_json("onebit", W, H, [v for px in Image.open("onebit.png").convert("RGBA").getdata() for v in px])
la = Image.new("LA", (W, H)); la.putdata([(random.randrange(256), random.randrange(256)) for _ in range(W * H)]); la.save("grey-alpha.png")
save_json("grey-alpha", W, H, [v for px in Image.open("grey-alpha.png").convert("RGBA").getdata() for v in px])

def chunk(t, d): return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
def filt(rows, bpp):
    out, prev = b"", bytes(len(rows[0]))
    for k, r in enumerate(rows):
        f = k % 5
        o = bytearray()
        for i, x in enumerate(r):
            a = r[i - bpp] if i >= bpp else 0; up = prev[i]; c = prev[i - bpp] if i >= bpp else 0
            if f == 0: pr = 0
            elif f == 1: pr = a
            elif f == 2: pr = up
            elif f == 3: pr = (a + up) // 2
            else:
                pp = a + up - c; pa, pb, pc = abs(pp - a), abs(pp - up), abs(pp - c)
                pr = a if pa <= pb and pa <= pc else up if pb <= pc else c
            o.append((x - pr) & 255)
        out += bytes([f]) + bytes(o); prev = r
    return out
def png(name, w, h, depth, ctype, pixels, chans, interlace=False):
    bps = depth // 8
    def row(y, xs): return b"".join(v.to_bytes(bps, "big") for x in xs for v in pixels[y * w + x])
    if not interlace: data = filt([row(y, range(w)) for y in range(h)], chans * bps)
    else:
        data = b""
        for x0, y0, dx, dy in [(0,0,8,8),(4,0,8,8),(0,4,4,8),(2,0,4,4),(0,2,2,4),(1,0,2,2),(0,1,1,2)]:
            xs = list(range(x0, w, dx)); ys = list(range(y0, h, dy))
            if xs and ys: data += filt([row(y, xs) for y in ys], chans * bps)
    ihdr = struct.pack(">IIBBBBB", w, h, depth, ctype, 0, 0, 1 if interlace else 0)
    open(name + ".png", "wb").write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(data)) + chunk(b"IEND", b""))

px16 = [(random.randrange(65536), random.randrange(65536), random.randrange(65536)) for _ in range(W * H)]
png("rgb16", W, H, 16, 2, px16, 3)
save_json("rgb16", W, H, [v for p in px16 for v in (p[0] >> 8, p[1] >> 8, p[2] >> 8, 255)])
IW, IH = 13, 11
pxi = [(random.randrange(256), random.randrange(256), random.randrange(256), random.randrange(256)) for _ in range(IW * IH)]
png("interlaced", IW, IH, 8, 6, pxi, 4, interlace=True)
save_json("interlaced", IW, IH, [v for p in pxi for v in p])
