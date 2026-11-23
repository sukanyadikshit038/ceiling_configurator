"""Web-sized copies of the product screen's pictures.

The supplied pictures are in assets/landing_selectors/<Product>/ — a room view
and a close-up ("focused") of each product — and they are far too heavy to put
on a sign-in screen: 381 MB between eleven files, the Pebble's close-up alone
128 MB (a 4000 x 4000 PNG). A card shows them at about 300 px, so this writes a
copy of each at 960 px on its longer side, as WebP, into a folder of its own:

    assets/landing_selectors/web/<product>/room.webp
    assets/landing_selectors/web/<product>/focused.webp

Transparency is kept: the close-ups are cut-outs. Each close-up is trimmed to
the product (see trimmed), so every card shows it centred and filling its
frame the same way. The supplied files are only
ever read — the same bargain as the model builds — and deleting web/ puts
things back as they were.

Which picture is which, decided with the user: Baffle's card shows focused-1,
the long run, of its two close-ups.

    python scripts/build-landing.py            # writes what is missing or stale
    python scripts/build-landing.py --force    # writes all of it again
"""
import os
import sys
from PIL import Image, ImageChops

Image.MAX_IMAGE_PIXELS = None  # the supplied files are larger than PIL's guard

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.normpath(os.path.join(HERE, '..', '..', 'assets', 'landing_selectors'))
OUT = os.path.join(SRC, 'web')

# The app's product id -> the supplied folder, and which file is its room view
# and which its close-up (by name, any extension).
PRODUCTS = {
    'baffles': ('Baffle', 'room-1', 'focused-1'),
    'tiles': ('Tile', 'room-1', 'focused-1'),
    'clouds': ('Cloud', 'room-1', 'focused-1'),
    'fly': ('Fly', 'room-1', 'focused-1'),
    'pebble': ('Pebble', 'room-1', 'focused-1'),
}

LONG_SIDE = 960
QUALITY = 82


def find(folder, stem):
    """The supplied file with this name, whatever its extension."""
    d = os.path.join(SRC, folder)
    for f in sorted(os.listdir(d)):
        if os.path.splitext(f)[0] == stem:
            return os.path.join(d, f)
    return None


PAD = 0.06  # of the product's longer side, round a trimmed close-up


def trimmed(im):
    """A close-up cut down to the product, with a little room round it.

    The supplied close-ups leave the product wherever it fell in the frame — the
    Fly in the top third of a 16:9 canvas, the Baffle run in the middle of one —
    so on a card they sat off-centre and at different sizes. Cut to what is
    there: the opaque pixels of a cut-out, or what is not plain white on the
    tile's, which was supplied on white.
    """
    if im.mode == 'RGBA':
        box = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
        fill = (0, 0, 0, 0)
    else:
        ink = ImageChops.difference(im, Image.new('RGB', im.size, (255, 255, 255))).convert('L')
        box = ink.point(lambda v: 255 if v > 12 else 0).getbbox()
        fill = (255, 255, 255)
    if not box:
        return im
    im = im.crop(box)
    pad = round(max(im.size) * PAD)
    out = Image.new(im.mode, (im.size[0] + 2 * pad, im.size[1] + 2 * pad), fill)
    out.paste(im, (pad, pad))
    return out


def write(src, dst, force, trim=False):
    if not force and os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
        return 'kept'
    with Image.open(src) as im:
        im.load()
        alpha = im.mode in ('RGBA', 'LA') or (im.mode == 'P' and 'transparency' in im.info)
        im = im.convert('RGBA' if alpha else 'RGB')
        if trim:
            im = trimmed(im)
        im.thumbnail((LONG_SIDE, LONG_SIDE), Image.LANCZOS)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        im.save(dst, 'WEBP', quality=QUALITY, method=6)
    return 'written'


def main():
    force = '--force' in sys.argv
    if not os.path.isdir(SRC):
        print(f'no {SRC} — nothing to build')
        return 1
    missing = 0
    for pid, (folder, room, focused) in PRODUCTS.items():
        for kind, stem in (('room', room), ('focused', focused)):
            src = find(folder, stem)
            if not src:
                print(f'  {pid:8s} {kind:8s} MISSING {folder}/{stem}.*')
                missing += 1
                continue
            dst = os.path.join(OUT, pid, f'{kind}.webp')
            what = write(src, dst, force, trim=(kind == 'focused'))
            with Image.open(dst) as im:
                size = im.size
            print(f'  {pid:8s} {kind:8s} {what:7s} {os.path.getsize(src) / 1e6:6.1f} MB -> '
                  f'{os.path.getsize(dst) / 1e3:6.0f} KB  {size[0]}x{size[1]}')
    return 1 if missing else 0


if __name__ == '__main__':
    sys.exit(main())
