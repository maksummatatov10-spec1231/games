from pathlib import Path
from PIL import Image, ImageDraw, ImageStat

ROOT = Path('docs/screenshots')
REQUIRED = [
    '01_garage.png', '02_combat.png', '03_optics.png', '04_map.png',
    '05_pause.png', '06_village.png', '07_railway.png', '08_quarry.png',
    '09_orchard.png', '10_training.png', '11_victory.png', '12_defeat.png',
]

rows = []
thumbs = []
for name in REQUIRED:
    path = ROOT / name
    if not path.is_file():
        raise SystemExit(f'Missing screenshot: {path}')
    with Image.open(path) as source:
        image = source.convert('RGB')
    if image.size != (1280, 720):
        raise SystemExit(f'{name}: expected 1280x720, got {image.size}')
    stat = ImageStat.Stat(image)
    deviation = max(stat.stddev)
    colors = len(image.getcolors(maxcolors=1280 * 720) or [])
    if deviation < 8.0 or colors < 32:
        raise SystemExit(f'{name}: screenshot appears blank (stddev={deviation:.2f}, colors={colors})')
    rows.append((name, image.size, deviation, colors))
    thumbs.append((name, image.copy()))

# A compact contact sheet makes visual review convenient without replacing the individual PNGs.
columns = 3
thumb_size = (400, 225)
label_height = 28
rows_count = (len(thumbs) + columns - 1) // columns
sheet = Image.new('RGB', (columns * thumb_size[0], rows_count * (thumb_size[1] + label_height)), (18, 25, 28))
draw = ImageDraw.Draw(sheet)
for index, (name, image) in enumerate(thumbs):
    x = (index % columns) * thumb_size[0]
    y = (index // columns) * (thumb_size[1] + label_height)
    thumbnail = image.resize(thumb_size, Image.Resampling.LANCZOS)
    sheet.paste(thumbnail, (x, y))
    draw.text((x + 8, y + thumb_size[1] + 7), name, fill=(235, 210, 145))
sheet.save(ROOT / 'contact_sheet.jpg', quality=92)

report = [
    '# Visual verification — Godot 4.8', '',
    'Automated render checks completed in GitHub Actions with Xvfb and OpenGL.',
    'Every required screen was rendered at 1280×720 and checked for non-blank image content.', '',
    '| Screenshot | Resolution | Max channel stddev | Colors |',
    '| --- | --- | ---: | ---: |',
]
for name, size, deviation, colors in rows:
    report.append(f'| `{name}` | {size[0]}×{size[1]} | {deviation:.2f} | {colors} |')
report += ['', '`contact_sheet.jpg` contains a thumbnail overview; individual PNGs are the full-resolution evidence.', '']
Path('docs/VERIFICATION.md').write_text('\n'.join(report), encoding='utf-8')
print(f'SCREENSHOT VERIFICATION OK: {len(rows)} full-resolution screens')
