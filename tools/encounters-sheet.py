# Contact sheet of the random encounters: shots/encounters/tiles/*.png (1920x1080 captures from the sheet run) ->
# shots/encounters/sheet.png (1920x1080, 4x4), each tile labelled with its encounter id in a pixel font.
#   python3 tools/encounters-sheet.py
import glob, os, sys
from PIL import Image, ImageDraw, ImageFont

tiles = sorted(glob.glob('shots/encounters/tiles/*.png'))
if not tiles: sys.exit('no tiles in shots/encounters/tiles')
W, H, C = 1920, 1080, 4
R = (len(tiles) + C - 1) // C
tw, th = W // C, H // R
sheet = Image.new('RGB', (W, H), (20, 18, 24))
font = None
for f in ['/mnt/skills/examples/canvas-design/canvas-fonts/PixelifySans-Medium.ttf']:
    if os.path.exists(f): font = ImageFont.truetype(f, 20)
font = font or ImageFont.load_default()
for i, p in enumerate(tiles):
    im = Image.open(p).convert('RGB')
    # crop to the tile's aspect, then down to size (nearest keeps the pixel art crisp)
    a = tw / th
    w, h = im.size
    if w / h > a: nw = int(h * a); im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else: nh = int(w / a); im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    im = im.resize((tw, th), Image.LANCZOS)
    x, y = (i % C) * tw, (i // C) * th
    sheet.paste(im, (x, y))
    d = ImageDraw.Draw(sheet)
    name = os.path.basename(p)[3:-4]
    tw2 = d.textlength(name, font=font)
    d.rectangle([x + 6, y + th - 32, x + 18 + tw2, y + th - 6], fill=(16, 14, 20))
    d.text((x + 13, y + th - 30), name, font=font, fill=(255, 226, 120))
    d.rectangle([x, y, x + tw - 1, y + th - 1], outline=(16, 14, 20), width=2)
sheet.save('shots/encounters/sheet.png')
print('shots/encounters/sheet.png', len(tiles), 'tiles')
