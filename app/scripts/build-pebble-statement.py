"""Turn the supplied "Statement Solution (Fly & Pebble Series)" into Pebble finishes.

Run from the app directory:

    python scripts/build-pebble-statement.py

Needs Pillow (`pip install pillow`). Python for the reason build-cloud-series.py
is: it resamples pixels, it runs when new artwork arrives rather than on every
build, and Pillow is on this machine while sharp is not.

READS assets/textures/pebble/statement_solution/ and writes
nothing back to it. Everything it produces goes to assets/textures/pebble/
statement/, plus a manifest the API serves at /api/catalog/pebble-statement.

What the supplied folder is: fourteen COLLECTIONS, a folder each, and in each a
print and the plain fabrics made to go with it -- Sunwashed is the WP-OR-01
line print in three cuts (A, B, C) beside FB5 Rust 3 and a straw TP-NE-14. The
Pebble's own product shot is that collection, one pebble in the print and the
others in the plains. Two kinds of file, told apart by their shape:

  PRINTS are square, 3839 px, and _A/_B/_C/_D are cuts of one print: each is a
  picture of ONE PEBBLE's face, laid over that pebble alone (see "the prints" in
  lib/pebble.js). Resampled to PRINT_PX.

  FABRICS are 1200 x 2800 mm sheets, as every Designer Textile panel is, and a
  Pebble is cut from one at true scale the way it already is from the Fly's ten
  (see "the cloth" in lib/pebble.js). TURNED A QUARTER here, clockwise, so the
  2.8 m side runs along x -- the turn loadTextileSheet makes on a canvas at
  every load, made once -- and resampled to FABRIC_PX across the 1.2 m side.

ONE TEXTURE PER CODE, whichever collections share it: TP-NE-14 is in four, and
measured the same cloth in three -- one at twice the pixels, which is the copy
kept. The fourth is "Straw_TP-NE-14", a different, yellow shade of it, so the
word before the code is kept as part of its key (TP-NE-14_Straw) rather than
two cloths being filed under one name.

Three folder names are misspelt and are shown corrected -- decided with the
user: "Botanical Rythmn", "Circular Rythmn", "Granet Check". The folders on disk
keep their names; NAMES below is the only place that knows.
"""

import json
import math
import os
import re
import subprocess
import sys
from datetime import datetime, timezone

try:
    from PIL import Image
except ImportError:
    sys.exit('Pillow is needed: pip install pillow')

Image.MAX_IMAGE_PIXELS = None

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
# The asset folder, honouring the same ASSET_DIR override as server/paths.mjs.
ASSETS = os.path.abspath(os.environ.get('ASSET_DIR') or os.path.join(os.path.dirname(APP), 'assets'))
# The supplied collections. Supplied as "Statement Solution (Fly & Pebble Series)"
# and renamed in the asset folder to statement_solution: one word, no spaces
# or brackets to quote in a shell.
SRC = os.path.join(ASSETS, 'textures', 'pebble', 'statement_solution')
OUT = os.path.join(ASSETS, 'textures', 'pebble', 'statement')

# A print covers one pebble, 450 to 660 mm across: 1024 px is 1.5 px/mm on the
# biggest, the density a fabric is kept at.
PRINT_PX = 1024
PRINT_QUALITY = 86
# The 1.2 m side of a sheet, in pixels: 1.28 px/mm. Below Designer Textiles'
# 2048 (TEXTILE_PX in lib/textiles.js), which is set for a fin seen close; a
# Pebble is 2.2 m of it seen from a few metres below, where a full-screen view
# shows under 1 px/mm. At 2048 the 24 sheets were 62 MB, 2.6 MB each to fetch.
FABRIC_PX = 1536
FABRIC_QUALITY = 84
SHEET_MM = (1200, 2800)
# The pickers' chips: a print whole, a fabric as a 300 mm patch of it so the
# weave reads at the size it is.
THUMB_PX = 128
THUMB_QUALITY = 82
FABRIC_PATCH_MM = 300

# What is read. WebP as well, since the Olive Stripe preset: asked for as
# "Convert the textures into webp first", its two files were converted in
# assets/fixed_presets/textures_for_models (quality 80) and built from those -- then
# FB1_Green_6 went back to its .jpg, as asked ("use jpg ... i have deleted the
# webp for it"), and SR-NC-03_B stayed WebP. What the app downloads is still a
# .jpg, as every texture's.
IMAGE_TYPES = ('.jpg', '.jpeg', '.png', '.webp')

NAMES = {
    'Botanical Rythmn': 'Botanical Rhythm',
    'Circular Rythmn': 'Circular Rhythm',
    'Granet Check': 'Garnet Check',
}

# "FB-BR-06_1200x2800", "FB-NE-06-1200x2800" -- the sheet's size, not its name.
SIZE_SUFFIX = re.compile(r'[_-]1200x2800$', re.I)
# A print's cut: "SR-NC-06_A".
CUT = re.compile(r'^(?P<code>.+)_(?P<cut>[A-Z])$')
# A shade named in front of its code: "Straw_TP-NE-14".
SHADE = re.compile(r'^(?P<shade>[A-Za-z]+)_(?P<code>[A-Z]{2}-[A-Z]{2}-\d+)$')


def parse(stem, size):
    """(key, code, kind, cut, shade) for one file, from its name and shape."""
    stem = SIZE_SUFFIX.sub('', stem)
    w, h = size
    square = abs(w / h - 1) < 0.02
    if square:
        m = CUT.match(stem)
        code, cut = (m['code'], m['cut']) if m else (stem, None)
        return stem, code, 'print', cut, None
    m = SHADE.match(stem)
    if m:
        return f"{m['code']}_{m['shade']}", m['code'], 'fabric', None, m['shade']
    return stem, stem, 'fabric', None, None


def label_of(code, kind, cut, shade):
    if kind == 'print':
        return f'{code} {cut}' if cut else code
    return f'{code} {shade}' if shade else code


def better(src, have):
    """Whether `src` is a better copy of a texture than the one kept so far:
    more pixels, or as many and a supplied original where the kept one is a
    WebP made from one (see IMAGE_TYPES). So a code converted and dropped in
    again -- SR-NC-03_B, in Olive Stripe and Woodland -- is still built from
    the file it was converted from, and comes out as it did."""
    a = src['size'][0] * src['size'][1]
    b = have['size'][0] * have['size'][1]
    if a != b:
        return a > b
    webp = lambda rel: rel.lower().endswith('.webp')
    return webp(have['rel']) and not webp(src['rel'])


def statement_crops(kinds):
    """The CROPS: { key: { u0, v0, u1, v1 } }, the part of each texture the
    Fly designs alone wear -- asked for: "only 50 percent of the texture is
    applied. so will only 500kb be used and the other will be scrapped off",
    then "yes do it". Worked out by scripts/statement-crops.mjs with the app's
    own rule for where a wing's texture comes from (pebbleWingFit), so the two
    agree; in the whole image's UVs, v up. None when it cannot run (no Node,
    no models built): every texture is kept whole, as before."""
    try:
        out = subprocess.run(['node', os.path.join(HERE, 'statement-crops.mjs'), '--json', json.dumps(kinds)],
                             cwd=APP, capture_output=True, text=True, encoding='utf-8', check=True)
        return json.loads(out.stdout.strip() or '{}')
    except Exception as e:
        print(f'   no crops, every texture kept whole: {e}')
        return {}


def crop_box(crop, size):
    """A crop's pixels in the whole image, widened to whole pixels, and the
    crop as those pixels make it -- what the manifest records, so the app maps
    onto exactly what was saved."""
    w, h = size
    x0, x1 = math.floor(crop['u0'] * w), math.ceil(crop['u1'] * w)
    y0, y1 = math.floor((1 - crop['v1']) * h), math.ceil((1 - crop['v0']) * h)
    return (x0, y0, x1, y1), {'u0': x0 / w, 'v0': 1 - y1 / h, 'u1': x1 / w, 'v1': 1 - y0 / h}


def mean_hex(im):
    small = im.convert('RGB').resize((32, 32), Image.LANCZOS)
    px = small.tobytes()
    n = 32 * 32
    return '#%02x%02x%02x' % tuple(round(sum(px[c::3]) / n) for c in range(3))


def build():
    if not os.path.isdir(SRC):
        sys.exit(f'artwork folder not found: {SRC}')
    files = {}        # key -> the largest source of it
    collections = []
    warnings = []
    for folder in sorted(os.listdir(SRC)):
        fpath = os.path.join(SRC, folder)
        if not os.path.isdir(fpath):
            continue
        keys = []
        for name in sorted(os.listdir(fpath)):
            if not name.lower().endswith(IMAGE_TYPES):
                continue
            path = os.path.join(fpath, name)
            with Image.open(path) as im:
                size = im.size
            key, code, kind, cut, shade = parse(os.path.splitext(name)[0], size)
            if kind == 'fabric' and abs(size[0] / size[1] - SHEET_MM[0] / SHEET_MM[1]) > 0.03:
                warnings.append(f'{folder}/{name}: {size[0]}x{size[1]} is not a 1200 x 2800 sheet')
            keys.append(key)
            have = files.get(key)
            src = {'path': path, 'rel': f'{folder}/{name}', 'size': size,
                   'code': code, 'kind': kind, 'cut': cut, 'shade': shade}
            if have is None:
                files[key] = dict(src, sources=[src['rel']])
            else:
                have['sources'].append(src['rel'])
                if have['kind'] != kind:
                    warnings.append(f'{key}: a print in one folder and a fabric in another')
                if better(src, have):
                    files[key] = dict(src, sources=have['sources'])
        name = NAMES.get(folder, folder)
        # The print first, then its plains: the order the collection reads in.
        keys = sorted(set(keys), key=lambda k: (files[k]['kind'] != 'print', k))
        collections.append({'id': re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-'),
                            'name': name, 'folder': folder, 'textures': keys})
    collections.sort(key=lambda c: c['name'])

    # --whole keeps every texture whole: to compare, or should a crop be wrong.
    crops = {} if '--whole' in sys.argv else statement_crops({key: f['kind'] for key, f in files.items()})

    textures = []
    for key in sorted(files):
        f = files[key]
        with Image.open(f['path']) as src:
            im = src.convert('RGB')
        if f['kind'] == 'print':
            web = im.resize((PRINT_PX, PRINT_PX), Image.LANCZOS)
            thumb = web.resize((THUMB_PX, THUMB_PX), Image.LANCZOS)
            quality = PRINT_QUALITY
        else:
            # Clockwise a quarter: the 2.8 m side along x, as on the canvas.
            turned = im.transpose(Image.Transpose.ROTATE_270)
            web = turned.resize((round(FABRIC_PX * SHEET_MM[1] / SHEET_MM[0]), FABRIC_PX), Image.LANCZOS)
            side = round(web.height * FABRIC_PATCH_MM / SHEET_MM[0])
            cx, cy = web.width // 2, web.height // 2
            patch = web.crop((cx - side // 2, cy - side // 2, cx - side // 2 + side, cy - side // 2 + side))
            thumb = patch.resize((THUMB_PX, THUMB_PX), Image.LANCZOS)
            quality = FABRIC_QUALITY
        kind_dir = 'prints' if f['kind'] == 'print' else 'fabrics'
        rel = f'{kind_dir}/{key}.jpg'
        trel = f'thumbs/{key}.jpg'
        # CROPPED to what its wings use, where it is a Fly design's alone. The
        # thumbnail and the colour are the whole sheet's still, as a swatch
        # shows it.
        full = web
        crop = None
        if key in crops:
            box, crop = crop_box(crops[key], web.size)
            web = web.crop(box)
        for r, img, q in ((rel, web, quality), (trel, thumb, THUMB_QUALITY)):
            dest = os.path.join(OUT, r.replace('/', os.sep))
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            img.save(dest, 'JPEG', quality=q, optimize=True, progressive=True)
        textures.append({
            'key': key,
            'code': f['code'],
            'kind': f['kind'],
            'cut': f['cut'],
            'shade': f['shade'],
            'label': label_of(f['code'], f['kind'], f['cut'], f['shade']),
            'file': rel,
            'thumb': trel,
            'px': list(web.size),
            **({'crop': crop, 'fullPx': list(full.size)} if crop else {}),
            'hex': mean_hex(full),
            'bytes': os.path.getsize(os.path.join(OUT, rel.replace('/', os.sep))),
            'source': f['rel'],
            'sourcePx': list(f['size']),
            'sources': f['sources'],
        })

    manifest = {
        'version': 1,
        'generated': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'printPx': PRINT_PX,
        'fabricPx': FABRIC_PX,
        'thumbPx': THUMB_PX,
        'sheetMm': list(SHEET_MM),
        'collections': collections,
        'textures': textures,
    }
    with open(os.path.join(OUT, 'manifest.json'), 'w', encoding='utf-8') as fh:
        json.dump(manifest, fh, indent=2)
        fh.write('\n')

    prints = [t for t in textures if t['kind'] == 'print']
    fabrics = [t for t in textures if t['kind'] == 'fabric']
    total = sum(t['bytes'] for t in textures)
    print(f'{len(collections)} collections, {len(prints)} prints, {len(fabrics)} fabrics, '
          f'{total / 1e6:.1f} MB written to {os.path.relpath(OUT, APP)}')
    for c in collections:
        print(f"   {c['name']:18s} {', '.join(c['textures'])}")
    for t in textures:
        if len(t['sources']) > 1:
            print(f"   {t['key']}: in {len(t['sources'])} collections, kept {t['source']}")
    for t in textures:
        if t.get('crop'):
            keep = t['px'][0] * t['px'][1] / (t['fullPx'][0] * t['fullPx'][1])
            print(f"   {t['key']}: cropped to what its wings use, {keep * 100:.0f}% of the sheet, {t['bytes'] / 1024:.0f} KB")
    if warnings:
        print('\nnotes:')
        for w in warnings:
            print('  ', w)
    else:
        print('no discrepancies')


if __name__ == '__main__':
    build()
