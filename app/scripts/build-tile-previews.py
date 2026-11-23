"""Web-sized copies of every ceiling-tile face, for the range viewer.

The Range field's "View in detail" opens a modal with every range and every
print side by side — about 120 pictures. The supplied faces cannot be those
pictures: a Wood Classic veneer is 2.7 MB at 7205 px, a perforation up to
14 MB, a printed design 5–6 MB, close to 400 MB between them. The sidebar's
chips get round that with 96 px thumbnails decoded in the browser
(lib/tileThumbs.js), which is right for a chip and too small for a card three
times its size — and making them means downloading the originals anyway.

So this writes a copy of each at 320 px on its SHORTER side, as WebP, under
its own folder, keeping the path it has under textures/ceiling-tiles:

    assets/previews/ceiling-tiles/wood-classic/WoodClassic/600x600/WD-NC-05_595x595.webp
    assets/previews/ceiling-tiles/CT2/CT2-NC-01_595x595.webp
    assets/previews/ceiling-tiles/univicstrip/panels/single-groove/alpine-frost.webp

The shorter side, because the viewer crops each to its tile's shape: a 2:1
veneer stays 640 x 320, and a Univic Strip photo (814 x 1900, portrait) keeps
enough width to fill a square card. The list is read from the same two
manifests the app reads — wood-classic/manifest.json and patterns.json — so a
face the app offers has a copy and nothing else does. The app falls back to the
small thumbnails for any face without one, so a missing copy is slower, never
blank. The supplied files are only ever read, and deleting previews/ puts
things back as they were.

    python scripts/build-tile-previews.py            # writes what is missing or stale
    python scripts/build-tile-previews.py --force    # writes all of it again
"""
import json
import os
import sys
from PIL import Image

Image.MAX_IMAGE_PIXELS = None  # the supplied veneers are larger than PIL's guard

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.normpath(os.environ.get('ASSET_DIR') or os.path.join(HERE, '..', '..', 'assets'))
TILES = os.path.join(ASSETS, 'textures', 'ceiling-tiles')
OUT = os.path.join(ASSETS, 'previews', 'ceiling-tiles')

SHORT_SIDE = 320
QUALITY = 80


def faces():
    """Every face the app offers, as a path under textures/ceiling-tiles."""
    out = []
    wood = os.path.join(TILES, 'wood-classic', 'manifest.json')
    if os.path.exists(wood):
        with open(wood, encoding='utf-8') as f:
            sizes = json.load(f).get('sizes', {})
        for size in sizes.values():
            for kind in ('woodClassic', 'perforation'):
                out += [f"wood-classic/{t['file']}" for t in size.get(kind, []) if t.get('file')]
    patterns = os.path.join(TILES, 'patterns.json')
    if os.path.exists(patterns):
        with open(patterns, encoding='utf-8') as f:
            families = json.load(f).get('families', [])
        for fam in families:
            out += [t['file'] for t in fam.get('textures', []) if t.get('file')]
    # One copy per file: the two sizes of a wood are two files, and a file
    # listed twice is written once.
    return sorted(set(out))


def write(src, dst, force):
    if not force and os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
        return 'kept'
    with Image.open(src) as im:
        w, h = im.size
        k = SHORT_SIDE / min(w, h)
        size = (max(1, round(w * k)), max(1, round(h * k)))
        # A JPEG decodes at a power-of-two fraction of its size when asked:
        # a 7205 px veneer read at an eighth is a tenth of a second rather
        # than three, and LANCZOS from there is indistinguishable.
        im.draft('RGB', (size[0] * 2, size[1] * 2))
        im = im.convert('RGB')
        im = im.resize(size, Image.LANCZOS) if k < 1 else im
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        im.save(dst, 'WEBP', quality=QUALITY, method=6)
    return 'written'


def main():
    force = '--force' in sys.argv
    if not os.path.isdir(TILES):
        print(f'no {TILES} — nothing to build')
        return 1
    listed = faces()
    if not listed:
        print('no faces listed — run npm run manifest first')
        return 1
    missing = 0
    written = 0
    total = 0
    for rel in listed:
        src = os.path.join(TILES, rel)
        if not os.path.exists(src):
            print(f'  MISSING {rel}')
            missing += 1
            continue
        dst = os.path.join(OUT, os.path.splitext(rel)[0] + '.webp')
        what = write(src, dst, force)
        written += what == 'written'
        total += os.path.getsize(dst)
        if what == 'written':
            with Image.open(dst) as im:
                size = im.size
            print(f'  {what:7s} {os.path.getsize(src) / 1e6:6.1f} MB -> '
                  f'{os.path.getsize(dst) / 1e3:5.0f} KB  {size[0]}x{size[1]}  {rel}')
    print(f'{len(listed)} faces, {written} written, {total / 1e6:.1f} MB in {OUT}')
    return 1 if missing else 0


if __name__ == '__main__':
    sys.exit(main())
