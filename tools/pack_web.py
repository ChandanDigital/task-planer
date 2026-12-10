import base64
import hashlib
import sys
from pathlib import Path


source = Path(sys.argv[1])
stage = Path(sys.argv[2]) / 'payload' / 'app'
html = (source / 'index.html').read_text(encoding='utf-8')
scripts = ('lock.js', 'app.js')
script = '\n' + '\n'.join((source / filename).read_text(encoding='utf-8') for filename in scripts)
style = (source / 'app.css').read_text(encoding='utf-8')
assert '</script' not in script.lower() and '</style' not in style.lower()
script_tags = [f'<script src="{filename}" defer></script>' for filename in scripts]
style_tag = '<link rel="stylesheet" href="app.css">'
assert all(html.count(part) == 1 for part in (*script_tags, style_tag, '</body>', "script-src 'self'"))
assert html.count('src="icon.png"') == 2

script_hash = base64.b64encode(hashlib.sha256(script.encode('utf-8')).digest()).decode('ascii')
icon = base64.b64encode((stage / 'icon.png').read_bytes()).decode('ascii')
packed = html.replace(style_tag, f'<style>\n{style}</style>')
for tag in script_tags:
    packed = packed.replace(tag, '')
packed = packed.replace("script-src 'self'", f"script-src 'sha256-{script_hash}'")
packed = packed.replace('src="icon.png"', f'src="data:image/png;base64,{icon}"')
packed = packed.replace('</body>', f'<script>{script}</script>\n</body>')
(stage / 'index.html').write_bytes(packed.encode('utf-8'))
