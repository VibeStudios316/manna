"""Builds data/comments/: what Matthew Henry and Charles Spurgeon wrote on the verses of the Bible, for the Commentary button in the Bible.

Usage: python3 -I scripts/build_comments.py mhenry-concise chspurgeon-tod
  mhenry-concise   github.com/lyteword/mhenry-concise, Matthew Henry's Concise Commentary (made from his large one in 1838)
  chspurgeon-tod   github.com/lyteword/chspurgeon-tod, The Treasury of David: only Spurgeon's own exposition, not the extracts from others
Both texts are in the public domain. The words are not changed; *italics* stay marked with asterisks.
Outside the Psalms, Spurgeon's daily readings on a verse are used, from the files in data/.

henry/JHN.json and spurgeon/JHN.json:  { chapter: [[first verse, last verse, text, book it comes from (only for the readings)]] }
spurgeon/PSA/23.json: the same for one psalm.
"""
import html, json, pathlib, re, sys

DATA = pathlib.Path(__file__).resolve().parent.parent / 'data'
HENRY, TREASURY = map(pathlib.Path, sys.argv[1:3])
HURTS = re.compile(r'negro|papist|popish|popery|romanis[mt]', re.I)  # as in check_text.py: a part that has one is left out
BOOKS = list(dict.fromkeys(l.split('\t')[0].rsplit(' ', 1)[0] for l in (DATA / 'bible.txt').read_text(encoding='utf-8').splitlines()))
CODES = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split()
CODE = dict(zip(BOOKS, CODES))
LAST = {}
for l in (DATA / 'bible.txt').read_text(encoding='utf-8').splitlines():
    book, c, v = re.match(r'(.+) (\d+):(\d+)\t', l).groups(); LAST[CODE[book], int(c)] = int(v)
left = []
# Headings with a slip in the copy, put right from the chapter's own outline or because the part explains the whole chapter. The words stay as they are.
SLIPS = {
    ('PSA', 123): [('## Chapter 1-4', '## Verses 1-4')],
    ('JHN', 3): [('## Verses 1–8', '## Verses 1–21')],
    ('DEU', 20): [('## Verses 10–12', '## Verses 10–20')],
    ('LEV', 15): [('## Verses 1-23', '## Verses 1-33')],
    ('2CH', 17): [('## Verses 1-17', '## Verses 1-19')],
    ('PSA', 150): [('## Verses 1-5', '## Verses 1-6')],
    ('ISA', 58): [('\n13,14 The sabbath', '\n## Verses 13,14\nThe sabbath')],
    ('MAT', 13): [(', 36–43 This parable', 'This parable')],  # and see below
}

def clean(text, where):
    text = html.unescape(text).replace('\\', '').strip()
    text = re.sub(r'[ \t]+', ' ', re.sub(r'\n{2,}', '\n', text))
    if HURTS.search(text): left.append(where); return ''
    return text
def save(path, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(rows, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')

def parts(body, head, code, c):
    """[[first, last, text]] of a chapter whose parts begin with a heading such as '## Verses 1-8'."""
    out = []
    pieces = re.split(rf'(?m)^{head} (Verses? .+|.+)$', body)
    for title, text in zip(pieces[1::2], pieces[2::2]):
        m = re.match(r'Verses? (\d+)(?:\s*[–—-]\s*(\d+)|\s*(?:,|and|&)\s*(\d+))?', title)
        if not m: continue
        a, b = int(m[1]), min(int(m[2] or m[3] or m[1]), LAST[code, c])  # three headings in the source run past the chapter
        if text := clean(re.sub(r'(?m)^>.*\n?', '', text), f'{code} {c}:{a}'): out.append([a, b, text])
    return out

for book, code in CODE.items():
    slug, rows = {'Song of Solomon': 'song-of-solomon', 'Psalm': 'psalms'}.get(book, book.lower().replace(' ', '-')), {}
    files = list((HENRY / slug).glob('*-[0-9]*.md')); assert files, slug
    for f in files:
        c = int(re.search(r'-(\d+)\.md$', f.name)[1])
        body = f.read_text(encoding='utf-8').split('---', 2)[2]
        for wrong, right in SLIPS.get((code, c), []):
            assert body.count(wrong) == 1, (code, c); body = body.replace(wrong, right)
        got = parts(body, '##', code, c)
        if (code, c) == ('MAT', 13): got = sorted(got + [[36, 43, text] for a, _, text in got if a == 24])  # the parable and its meaning, explained together
        if not got:  # a chapter that is explained as a whole
            text = clean(re.sub(r'(?ms)^## Chapter Outline.*?(?=^## |\Z)|^#[^\n]*$', '', body), f'{code} {c}')
            got = [[1, LAST[code, c], text]] if text else []
        rows[c] = got
    save(DATA / f'comments/henry/{code}.json', dict(sorted(rows.items())))

for f in sorted(TREASURY.glob('volume-*/**/psalm-*.md')):
    if 'psalm-119' in str(f): continue
    c = int(re.search(r'psalm-(\d+)', f.name)[1])
    body = f.read_text(encoding='utf-8')
    body = re.split(r'(?m)^## (?!Exposition)', body.split('## Exposition', 1)[-1])[0]
    save(DATA / f'comments/spurgeon/PSA/{c}.json', {c: parts(body, '###', 'PSA', c)})
rows = []
for f in sorted(TREASURY.glob('volume-*/psalm-119/verses-*.md')):
    body = f.read_text(encoding='utf-8')
    for piece in re.split(r'(?m)^(?=## )', body):  # '## Exposition Verse 9', its notes and hints below it under '###'
        if piece.startswith('## Exposition Verse'): rows += parts(re.sub(r'^## Exposition', '##', re.split(r'(?m)^### ', piece)[0]), '##', 'PSA', 119)
save(DATA / 'comments/spurgeon/PSA/119.json', {119: sorted(rows)})

readings = {}
def add(row, book):
    m = re.fullmatch(r'(.+?) (\d+):(\d+)(?:[-–](\d+))?', (row.get('ref') or '').strip())
    code = m and CODE.get({'Psalms': 'Psalm', 'Song of Songs': 'Song of Solomon'}.get(m[1], m[1]))
    if not code or code == 'PSA' or HURTS.search(row['text']): return
    readings.setdefault(code, {}).setdefault(int(m[2]), []).append([int(m[3]), int(m[4] or m[3]), row['text'].strip(), book])
for row in json.loads((DATA / 'devotionals.json').read_text(encoding='utf-8')): add(row, 'Morning and Evening')
for f in sorted((DATA / 'daily').glob('checkbook-*.json')):
    for row in json.loads(f.read_text(encoding='utf-8')): add(row, 'Faith’s Checkbook')
for code, chapters in readings.items(): save(DATA / f'comments/spurgeon/{code}.json', {c: sorted(chapters[c]) for c in sorted(chapters)})
print('left out:', len(left), left[:20]); print('readings on verses:', sum(len(x) for r in readings.values() for x in r.values()))
