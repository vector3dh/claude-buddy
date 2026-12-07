"""Turns the frames written by export-animations.js into shareable files.

    python3 scripts/encode-animations.py [outDir] [--keep-frames]

For each animation in outDir/manifest.json:
  gif/<name>.gif     on a dark background (GIF has no partial transparency)
  webp/<name>.webp   animated, lossless, with full transparency
  sheets/<name>.png  sprite sheet, transparent, frames left to right then top to bottom
and a README.md that previews them all. Needs Pillow.
"""
import json
import shutil
import sys
from pathlib import Path

from PIL import Image

args = [a for a in sys.argv[1:] if not a.startswith('--')]
keep_frames = '--keep-frames' in sys.argv
out = Path(args[0] if args else Path(__file__).resolve().parent.parent / 'exports' / 'animations')
manifest = json.loads((out / 'manifest.json').read_text())
fps, W, H = manifest['fps'], manifest['width'], manifest['height']
ms = round(1000 / fps)
BG = (30, 30, 30, 255)
COLS = 10

for sub in ('gif', 'webp', 'sheets'):
    (out / sub).mkdir(exist_ok=True)

for a in manifest['animations']:
    name = a['name']
    files = sorted((out / 'frames' / name).glob('*.png'))
    frames = [Image.open(f).convert('RGBA') for f in files]

    flat = []
    for f in frames:
        bg = Image.new('RGBA', f.size, BG)
        bg.alpha_composite(f)
        flat.append(bg.convert('RGB'))
    flat[0].save(out / 'gif' / f'{name}.gif', save_all=True, append_images=flat[1:],
                 duration=ms, loop=0, optimize=True)

    frames[0].save(out / 'webp' / f'{name}.webp', save_all=True, append_images=frames[1:],
                   duration=ms, loop=0, lossless=True, method=6)

    cols = min(COLS, len(frames))
    rows = -(-len(frames) // cols)
    sheet = Image.new('RGBA', (cols * W, rows * H), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        sheet.paste(f, ((i % cols) * W, (i // cols) * H))
    sheet.save(out / 'sheets' / f'{name}.png', optimize=True)
    a['sheet'] = {'columns': cols, 'rows': rows, 'frameWidth': W, 'frameHeight': H}
    print(f'{name:14} {len(frames):4} frames')

(out / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')

groups = {
    'Idle & fidgets': ['idle', 'blink', 'look', 'scuttle', 'stretch', 'walk', 'home', 'jump', 'spin'],
    'Emotions & reactions': ['hello', 'cheer', 'wink', 'love', 'dance', 'celebrate', 'surprised', 'sad', 'angry',
                             'hurt', 'perk', 'bye', 'alert'],
    'Working (Claude Code activity)': ['thinking', 'reading', 'searching', 'typing', 'terminal', 'planning', 'delegate',
                                       'loading', 'tinker', 'compact', 'attention', 'talking', 'listening'],
    'Controlling your PC': ['remote-click', 'remote-move', 'remote-scroll', 'remote-type', 'remote-look'],
    'Its own little life': ['water', 'snack', 'coffee', 'butterfly', 'ball', 'blocks', 'paint', 'bubbles', 'juggle',
                            'stargaze', 'yawn', 'sweep', 'exercise', 'fishing', 'readBook'],
    'Sleep & handling': ['sleep', 'held', 'drop', 'heldAsleep', 'dropAsleep', 'groggy'],
}
by_name = {a['name']: a for a in manifest['animations']}
listed = {n for ns in groups.values() for n in ns}
other = [n for n in by_name if n not in listed]
if other:
    groups['Other'] = other

lines = [
    '# Critter Buddy animations',
    '',
    f'Every animation from `index.html`, rendered at {fps} fps on the full {W}x{H} stage '
    f'({manifest["unit"]} px per unit, as in the app). Looping animations are recorded for a few seconds; '
    'the speech bubble is not included (it is HTML on top of the canvas).',
    '',
    '- `gif/`: GIFs on a dark background',
    '- `webp/`: animated WebP with transparency',
    '- `sheets/`: transparent PNG sprite sheets, frame size and grid in `manifest.json`',
    '',
    'Regenerate with `node scripts/export-animations.js && python3 scripts/encode-animations.py`.',
    '',
]
for title, ns in groups.items():
    lines += [f'## {title}', '', '| Animation | Preview | Frames | Length |', '|---|---|---|---|']
    for n in ns:
        a = by_name.get(n)
        if not a:
            continue
        length = f"{a['durationMs'] / 1000:.1f} s" + (' (loop)' if a['loop'] else '')
        lines.append(f"| `{n}` | <img src=\"gif/{n}.gif\" width=\"{W // 2}\"> | {a['frames']} | {length} |")
    lines.append('')
(out / 'README.md').write_text('\n'.join(lines))

if not keep_frames:
    shutil.rmtree(out / 'frames')
print(f"\n{len(manifest['animations'])} animations -> {out}")
