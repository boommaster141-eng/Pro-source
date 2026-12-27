#!/usr/bin/env python3
"""Downloads the third-party assets, optimises them for the web and records source + licence.
Outputs are committed under public/assets; run again only to change the selection.
Needs: pip install requests pillow; npx @gltf-transform/cli."""
import io, json, re, subprocess, sys, tempfile, time, zipfile, pathlib
import requests
from PIL import Image

from surething_script import script

ROOT = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'assets'
S = requests.Session(); S.headers['User-Agent'] = 'estate-asset-fetch/1.0 (https://github.com/boommaster141-eng/Pro-source)'

PHOTOS = {  # name: (Wikimedia Commons file, widths)
    'dubai-hero': ('File:Long exposure photo of Burj Khalifa in Dubai at night by Robert Bock, 2016 (Unsplash).jpg', (2400, 1100)),
    'dubai': ('File:The Dubai Fountain & Burj Khalifa Pixabay.jpg', (1200,)),
    'milan': ('File:Milan skyline skyscrapers of Porta Nuova business district.jpg', (1200,)),
    'rome': ('File:Engelsburg und Engelsbrücke abends.jpg', (1200,)),
    'tokyo': ('File:Tokyo skyscrapers seen from Roppongi Hills.jpg', (1200,)),
    'shanghai': ('File:2014.11.15.190810 View Night Ship Pudong Bund Shanghai.jpg', (1200,)),
}
SKIES = {'sky-dusk': 'qwantani_dusk_2_puresky', 'sky-day': 'kloofendal_48d_partly_cloudy_puresky'}
INTERIOR_HDR = 'lythwood_lounge'
MODELS = {'sofa': 'sofa_03', 'coffee_table': 'modern_coffee_table_01', 'lounge_chair': 'mid_century_lounge_chair',
          'plant': 'potted_plant_04', 'cabinet': 'modern_wooden_cabinet', 'dining_table': 'dining_table',
          'dining_chair': 'dining_chair_02', 'nightstand': 'painted_wooden_nightstand'}
TEXTURES = {'wood': 'WoodFloor051', 'marble': 'Marble012', 'plaster': 'Plaster001', 'paving': 'PavingStones128', 'fabric': 'Fabric030'}
WATER = 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/waternormals.jpg'

def get(url, **kw):
    for attempt in range(4):
        r = S.get(url, timeout=90, **kw)
        if r.status_code == 200: return r
        time.sleep(5 * (attempt + 1))
    r.raise_for_status()
    raise RuntimeError(f'{url}: {r.status_code}')

def save_jpg(data, path, width, q=80):
    im = Image.open(io.BytesIO(data)).convert('RGB')
    if im.width > width: im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    path.parent.mkdir(parents=True, exist_ok=True); im.save(path, quality=q, optimize=True, progressive=True)

def photos(rows):
    for name, (title, widths) in PHOTOS.items():
        r = get('https://commons.wikimedia.org/w/api.php', params={'action': 'query', 'format': 'json', 'titles': title, 'prop': 'imageinfo', 'iiprop': 'url|extmetadata', 'iiurlwidth': 2560}).json()
        info = next(iter(r['query']['pages'].values()))['imageinfo'][0]
        meta = info['extmetadata']; licence = meta['LicenseShortName']['value']
        author = re.sub(r'<[^>]+>', '', meta.get('Artist', {}).get('value', 'unknown')).strip()
        data = get(info['thumburl']).content
        for w in widths:
            suffix = '' if w == widths[0] else '-sm'
            save_jpg(data, ROOT / 'photos' / f'{name}{suffix}.jpg', w, 78)
        rows.append((f'photos/{name}*.jpg', info['descriptionurl'], licence, f'{author}; resized' + (', cropped by layout' if name else ''), meta.get('LicenseUrl', {}).get('value', '')))
        time.sleep(1)

def environments(rows):
    for name, asset in SKIES.items():
        f = get(f'https://api.polyhaven.com/files/{asset}').json()
        save_jpg(get(f['tonemapped']['url']).content, ROOT / 'env' / f'{name}.jpg', 3072, 82)
        rows.append((f'env/{name}.jpg', f'https://polyhaven.com/a/{asset}', 'CC0 1.0', 'Poly Haven; resized', ''))
    f = get(f'https://api.polyhaven.com/files/{INTERIOR_HDR}').json()
    (ROOT / 'env' / 'interior.hdr').write_bytes(get(f['hdri']['1k']['hdr']['url']).content)
    rows.append(('env/interior.hdr', f'https://polyhaven.com/a/{INTERIOR_HDR}', 'CC0 1.0', 'Poly Haven', ''))

def models(rows):
    for name, asset in MODELS.items():
        g = get(f'https://api.polyhaven.com/files/{asset}').json()['gltf']['1k']['gltf']
        with tempfile.TemporaryDirectory() as tmp:
            t = pathlib.Path(tmp); (t / 'm.gltf').write_bytes(get(g['url']).content)
            for rel, item in g['include'].items():
                (t / rel).parent.mkdir(parents=True, exist_ok=True); (t / rel).write_bytes(get(item['url']).content)
            out = ROOT / 'real' / f'{name}.glb'; out.parent.mkdir(parents=True, exist_ok=True)
            subprocess.run(['npx', '-y', '@gltf-transform/cli', 'optimize', str(t / 'm.gltf'), str(out), '--compress', 'meshopt', '--texture-compress', 'webp', '--texture-size', '512'], check=True, capture_output=True)
        rows.append((f'real/{name}.glb', f'https://polyhaven.com/a/{asset}', 'CC0 1.0', 'Poly Haven; simplified, 512px WebP, meshopt', ''))

def textures(rows):
    for name, asset in TEXTURES.items():
        z = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={asset}_1K-JPG.zip').content))
        for kind, suffix in (('Color', 'color'), ('NormalGL', 'normal'), ('Roughness', 'rough')):
            save_jpg(z.read(f'{asset}_1K-JPG_{kind}.jpg'), ROOT / 'tex' / f'{name}-{suffix}.jpg', 1024 if name in ('wood', 'marble') else 512, 80)
        rows.append((f'tex/{name}-*.jpg', f'https://ambientcg.com/view?id={asset}', 'CC0 1.0', 'ambientCG; resized', ''))
    (ROOT / 'tex' / 'water-normal.jpg').write_bytes(get(WATER).content)
    rows.append(('tex/water-normal.jpg', 'https://github.com/mrdoob/three.js/blob/dev/examples/textures/waternormals.jpg', 'MIT (three.js)', 'three.js authors', 'https://github.com/mrdoob/three.js/blob/dev/LICENSE'))

@script
def main(ctx):
    rows: list = []
    if ctx.dry_run: print("dry run: nothing downloaded"); return
    for step in (photos, environments, textures, models):
        step(rows); print(step.__name__, 'ok', flush=True)
    lines = ['# Asset licences', '', '| File | Source | Licence | Credit / changes |', '|---|---|---|---|']
    lines += [f'| `{f}` | {src} | {f"[{lic}]({url})" if url else lic} | {credit} |' for f, src, lic, credit, url in rows]
    lines += ['| `models/*.glb` (bed, wardrobe, kitchen, bathroom pieces) | `scripts/generate-models.mjs` (original geometry) | CC0 1.0 | this repository |',
              '| City geometry and facades | procedural code in `src/components/three/` | part of this codebase | original |',
              '| Fonts Inter, Cormorant Garamond | Google Fonts via `next/font` | SIL OFL 1.1 | |', '',
              'Photographs show real places for atmosphere only. They are never a listed property, and no endorsement by their authors is implied.',
              'Adapted CC BY-SA photographs stay under the same licence. Uploaded GLB and panorama files must carry a licence note; the uploader is responsible for the right to use them.']
    (ROOT / 'LICENSES.md').write_text('\n'.join(lines) + '\n')
    (ROOT.parent.parent / 'src' / 'config' / 'licenses.ts').write_text('// Copy of public/assets/LICENSES.md (the Workers runtime has no project filesystem). Written by scripts/fetch-assets.py.\nexport const LICENSES = ' + json.dumps((ROOT / 'LICENSES.md').read_text(), ensure_ascii=False) + ';\n')

if __name__ == '__main__':
    main()
