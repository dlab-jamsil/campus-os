"""Verify the preserved reference with Python's standard library; no rendering."""
from collections import Counter
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent
EXPECTED = set('''pattern run-spec a-home a-schedule a-attendance a-operations
a-messages a-students a-student-edit a-confirm a-hold a-join a-profile a-proxy
a-counseling a-feedback a-curriculum a-curriculum-detail a-curriculum-edit
a-placement a-lessons a-testing a-certs a-instructors a-links t-home
t-class-start t-class-end t-makeup-advance s-curriculum s-home s-typing s-works
p-enter p-error p-home p-report p-curriculum p-curriculum-detail p-works
p-home-makeup p-schedule p-makeup-pick p-report-list'''.split())


class Document(HTMLParser):
    def __init__(self, content):
        super().__init__()
        self.ids, self.shots, self.links, self.resources = [], [], [], []
        self.section_depth = 0
        self.feed(content)
        self.close()
        assert self.section_depth == 0, 'Unclosed section'
        assert not [k for k, n in Counter(self.ids).items() if n > 1], 'Duplicate ID'

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs:
            self.ids.append(attrs['id'])
        if tag == 'section':
            self.section_depth += 1
            if 'shot' in attrs.get('class', '').split():
                self.shots.append(attrs.get('id'))
        for key in ('src', 'href', 'poster'):
            if attrs.get(key):
                (self.links if key == 'href' else self.resources).append(attrs[key])

    def handle_endtag(self, tag):
        if tag == 'section':
            self.section_depth -= 1
            assert self.section_depth >= 0, 'Unmatched section close'


# Academy-owned images removed from the repository; deployments serve them from VITE_BRAND_ASSET_BASE_URL.
BRAND_ASSETS = {'chars/3in_all.png'}

manifest = json.loads((ROOT / 'sha256.json').read_text())
assert len(manifest) == 7
for name, digest in manifest.items():
    assert sha256((ROOT / name).read_bytes()).hexdigest() == digest, name
supplements = {
    'curriculum/fonts/PretendardVariable.woff2':
        '9599f12fd42fc0bce1cd50b47a0c022e108d7aa64dd0d1bb0ed44f3282d900b4',
    'curriculum/fonts/LICENSE.txt':
        '85fce85e25260b03777bf10373d3bd9363b9da96d9e0ca86a280dd37ed7667a0',
}
for name, digest in supplements.items():
    assert sha256((ROOT / name).read_bytes()).hexdigest() == digest, name

documents = {f: Document(f.read_text()) for f in ROOT.rglob('*.html')}
catalogue = documents[ROOT / 'screens.html']
assert len(catalogue.shots) == 44 and set(catalogue.shots) == EXPECTED
assert {x[1:] for x in catalogue.links if x.startswith('#')} == EXPECTED

local_refs = set()


def check_link(source, value, check_fragment=False):
    parsed = urlsplit(value)
    if parsed.scheme or parsed.netloc:
        return
    if not parsed.path:
        if check_fragment and parsed.fragment:
            assert unquote(parsed.fragment) in documents[source].ids, value
        return
    target = (source.parent / unquote(parsed.path)).resolve()
    assert target.is_relative_to(ROOT) and target.is_file(), (source.name, value)
    local_refs.add((source.relative_to(ROOT).as_posix(), value))
    if check_fragment and parsed.fragment and target in documents:
        assert unquote(parsed.fragment) in documents[target].ids, value


for source, doc in documents.items():
    for value in doc.links + doc.resources:
        check_link(source, value, check_fragment=True)
for source in ROOT.rglob('*'):
    if source.suffix not in {'.html', '.css', '.js'}:
        continue
    content = source.read_text()
    for value in re.findall(r'url\(\s*[\"\x27]?([^\s)\"\x27]+)', content):
        check_link(source, value)
    for value in re.findall(r'\bimage\s*:\s*[\"\x27]([^\"\x27]+\.(?:png|svg|jpg|webp))', content):
        if value in BRAND_ASSETS:
            continue
        check_link(source, value)

data = (ROOT / 'curriculum/data.js').read_text()
courses = re.findall(r'id:\s*"([a-z0-9]+)",\s*lane:', data)
assert courses == ['intro', 'ais1', 'ais2', 'pas1', 'pas2', 'pas3', 'm4', 'm5',
                   'koai1', 'koai2', 'dataproj']
arrows_text = data.split('window.ARROWS = [', 1)[1].split('\n];', 1)[0]
arrows = re.findall(r'\["([a-z0-9]+)",\s*"([a-z0-9]+)"', arrows_text)
assert len(arrows) == 11 and all(a in courses and b in courses for a, b in arrows)
print(f'PASS: 7 reference hashes, 44 screens, {len(documents)} HTML documents, '
      f'{len(local_refs)} local resource references, 11 courses, 11 graph edges')
print('Static checks only; product API, browser layout and deployment were not tested.')
