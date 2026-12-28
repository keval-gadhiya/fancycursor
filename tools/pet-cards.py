# Makes media/pets/<id>.webp (+ .png still): one looping clip per pet for the "Choose your pet" cards.
# The 9 pets come from the app's own frames (fancy-cursor-pets/app-frames/<id>.zip, 1040x820 PNG per frame);
# Mini comes from the playground frames (media/play, drawn by the app's engine).
# python3 tools/pet-cards.py <zip folder> <out folder> [ids...]   (ids: mini dog cat ...)
import sys, zipfile, io, json
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
ids = sys.argv[3:] or ['mini', 'dog', 'cat', 'koala', 'panda', 'penguin', 'turtle', 'kangaroo', 'baby-dragon', 'baby-elephant']
W, H = 360, 270            # shown at 180x135 (2x)

def save(pid, seq):
    box = None             # one crop box for the whole clip, so the pet never jumps
    for im in seq:
        b = im.getbbox()
        box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    cx, gy = (box[0] + box[2]) / 2, box[3]
    s = min(W * 0.86 / (box[2] - box[0]), H * 0.86 / (box[3] - box[1]))
    frames = []
    for im in seq:
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        c = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        c.alpha_composite(im, (round(W / 2 - cx * s), round(H * 0.95 - gy * s)))
        frames.append(c)
    frames[0].save(f'{out}/{pid}.webp', save_all=True, append_images=frames[1:], duration=50, loop=0,
                   quality=60, alpha_quality=60, method=6, minimize_size=True, allow_mixed=True)
    frames[0].save(f'{out}/{pid}.png')
    print(pid, len(frames), 'frames')

for pid in ids:
    if pid == 'mini':
        j = json.load(open('media/play/play.json')); fw, fh = j['w'], j['h']
        def get(m):
            d = j['moves'][m]; r = []
            for i in range(d['n']):
                sh = Image.open('media/play/' + d['sheets'][i // d['per']]).convert('RGBA'); k = i % d['per']
                r.append(sh.crop(((k % d['cols']) * fw, (k // d['cols']) * fh, (k % d['cols'] + 1) * fw, (k // d['cols'] + 1) * fh)))
            return r
        def noshadow(im):   # the playground's grey floor shadow off, so Mini matches the other pets
            px = im.load(); bb = im.getbbox(); top = bb[3] - (bb[3] - bb[1]) * 0.12
            for y in range(int(top), bb[3]):
                for x in range(bb[0], bb[2]):
                    r, g, b_, a = px[x, y]
                    if a < 48 and r < 40 and g < 40 and b_ < 40: px[x, y] = (0, 0, 0, 0)   # the shadow is black at low alpha
            return im
        _get = get; get = lambda m: [noshadow(i) for i in _get(m)]
        walk, sit, meow, stand = get('walk'), get('sit'), get('meow'), get('idle')
        save(pid, stand[:6] + walk * 2 + sit[:30] + meow + sit[30:40])
        continue
    z = zipfile.ZipFile(f'{src}/{pid}.zip'); names = {}
    for n in z.namelist():
        p = n.split('/')
        if len(p) == 3 and p[2].endswith('.png'): names.setdefault(p[1], []).append(n)
    for k in names: names[k].sort()
    get = lambda m: [Image.open(io.BytesIO(z.read(n))).convert('RGBA') for n in names[m]]
    walk, sitdown, meow, stand = get('walk'), get('sitdown'), get('meow'), get('stand')
    save(pid, stand[:6] + walk * 2 + sitdown + meow + meow[-1:] * 4 + sitdown[::-1])
