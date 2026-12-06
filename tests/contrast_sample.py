# Reads a screenshot (text hidden) and a JSON list of text boxes. Prints the worst contrast against any pixel in each box.
import sys, json, re
from PIL import Image
img = Image.open(sys.argv[1]).convert("RGB"); items = json.load(open(sys.argv[2])); W, H = img.size
def lum(c):
    f = lambda v: (v / 255 / 12.92) if v / 255 <= 0.03928 else (((v / 255) + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
out = []
for it in items:
    nums = [float(x) for x in re.findall(r"[\d.]+", it["col"])]; rgb = nums[:3]; a = nums[3] if len(nums) > 3 else 1.0
    x0, y0 = max(0, int(it["x"])), max(0, int(it["y"])); x1, y1 = min(W, int(it["x"] + it["w"]) + 1), min(H, int(it["y"] + it["h"]) + 1)
    worst = 99.0
    for y in range(y0, y1, 2):
        for x in range(x0, x1, 2):
            bg = img.getpixel((x, y)); fg = [rgb[k] * a + bg[k] * (1 - a) for k in range(3)]
            l1, l2 = lum(fg), lum(bg); cr = (max(l1, l2) + 0.05) / (min(l1, l2) + 0.05)
            worst = min(worst, cr)
    large = it["fs"] >= 24 or (it["fs"] >= 18.66 and it["fw"] >= 700)
    out.append({"t": it["t"], "cls": str(it.get("cls",""))[:24], "x": int(it["x"]), "y": int(it["y"]), "ratio": round(worst, 2), "need": 3 if large else 4.5, "fs": it["fs"]})
json.dump(out, sys.stdout)
