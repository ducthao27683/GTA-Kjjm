"""
Smartphone-Optimal Image Compressor:
Resizes oversized JPEGs (>1024px) and re-encodes progressive JPEGs (quality=80)
across `public/` (skipping facial expression portraits & transparent PNG sprites).
"""

import os
from PIL import Image

ROOT = r"d:\Projects\GTA\GTA-Kjjm\public"
MAX_DIM = 1024
SKIP_SUBSTR = ("textures\\expressions", "textures/expressions", "Shop\\GameCenter\\Fishing\\fish_")

def main():
    before_total = 0
    after_total = 0
    count = 0

    for dp, _, fns in os.walk(ROOT):
        if any(s in dp for s in SKIP_SUBSTR):
            continue
        for fn in fns:
            ext = os.path.splitext(fn)[1].lower()
            if ext not in (".jpg", ".jpeg"):
                continue
            p = os.path.join(dp, fn)
            sz = os.path.getsize(p)
            if sz < 90 * 1024:
                continue
            try:
                with Image.open(p) as im:
                    im = im.convert("RGB")
                    w, h = im.size
                    if max(w, h) > MAX_DIM:
                        sc = MAX_DIM / float(max(w, h))
                        im = im.resize((max(64, int(w * sc)), max(64, int(h * sc))), Image.Resampling.LANCZOS)
                    tmp = p + ".opt.jpg"
                    im.save(tmp, "JPEG", quality=80, optimize=True, progressive=True)
                new_sz = os.path.getsize(tmp)
                if new_sz < sz * 0.94:
                    os.replace(tmp, p)
                    before_total += sz
                    after_total += new_sz
                    count += 1
                else:
                    os.remove(tmp)
            except Exception as e:
                print(f"WARN: {p}: {e}")

    print(
        f"IMAGES_COMPRESSED: {count} files | "
        f"{before_total/1048576:.2f} MB -> {after_total/1048576:.2f} MB "
        f"(saved {(before_total-after_total)/1048576:.2f} MB)"
    )

if __name__ == "__main__":
    main()
