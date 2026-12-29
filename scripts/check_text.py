"""Fails if any Bible verse in the app differs from the publisher's own text, or if text without a source gets in.

Usage: python3 scripts/check_text.py [bsb.txt]      Without a file, it downloads https://bereanbible.com/bsb.txt
Runs on every change (see .github/workflows/check.yml). Compares every character, punctuation included.
The one thing left out of a passage is a psalm's title or closing music note ("For the choirmaster. A Psalm of David.").
"""
import hashlib, json, pathlib, re, sys, urllib.request
from fitting import OUT, fits, fits_short

DATA = pathlib.Path(__file__).resolve().parent.parent / 'data'
raw = open(sys.argv[1], 'rb').read() if len(sys.argv) > 1 else urllib.request.urlopen('https://bereanbible.com/bsb.txt', timeout=60).read()
official = dict(line.split('\t')[:2] for line in raw.decode('utf-8-sig').splitlines() if re.match(r'.+ \d+:\d+\t', line))
load = lambda name: json.loads((DATA / name).read_text(encoding='utf-8'))
bad, titles, count = [], [], 0

gospel = [r for r in load('gospel.json') if r['type'] == 'verse']
for row in load('verses.json') + load('bible_prayers.json') + gospel:
    m = re.fullmatch(r'(.+) (\d+):(\d+)(?:-(\d+))?', row['ref'])
    first, last = int(m[3]), int(m[4] or m[3])
    want = ' '.join(re.sub(r'\s+', ' ', official[f'{m[1]} {m[2]}:{n}']).strip() for n in range(first, last + 1))
    count += last - first + 1
    if set(row) - {'part', 'type', 'page'} != {'id', 'theme', 'text', 'ref', 'source'}: bad.append((row['ref'], 'unexpected fields', sorted(row)))
    if row['text'] == want: continue
    if m[1] in ('Psalm', 'Habakkuk') and row['text'] in want:
        titles.append((row['ref'], want.replace(row['text'], ' … ').strip()))
    else: bad.append((row['ref'], row['text'], want))

for row in load('proverbs.json'):
    want = [text for ref, text in official.items() if ref.startswith(row['ref'] + ':')]
    count += len(want)
    if [re.sub(r'\s+', ' ', t).strip() for t in want] != row['verses']: bad.append((row['ref'], 'differs from the official text'))

# What scripts/build_kjv.py made from three copies of the King James Version.
if hashlib.sha256((DATA / 'kjv.txt').read_bytes()).hexdigest() != 'c632ef8507a233da6f53aeabc0cd51071e20a4fb0e0166bf8cd12e5b88a7b5d3': bad.append(('kjv.txt', 'has been changed'))

shipped = (DATA / 'bible.txt').read_text(encoding='utf-8').splitlines()
if shipped != [f'{ref}\t{text}' for ref, text in official.items()]: bad.append(('bible.txt', 'differs from the official text'))

for name in ('author_prayers.json', 'library.json', 'hymns.json', 'devotionals.json', 'passages.json', 'old_soul.json', '../scripts/next_passages.json', '../scripts/next_quotes.json'):
    for row in load(name):
        if not row.get('source') or 'this app' in row['source']: bad.append((name, row['id'], 'no source'))

for path in sorted((DATA / 'daily').glob('*.json')):
    for row in load(f'daily/{path.name}'):
        if set(row) - {'id', 'theme', 'date', 'period', 'title', 'quote', 'ref', 'text', 'by'} or not row.get('ref') or not (row.get('text') or row.get('quote')): bad.append((path.name, row['id'], 'incomplete'))

# The files for single months hold the same readings as the whole year.
import split_months
for name, rows in split_months.files().items():
    if load(f'months/{name}') != rows: bad.append((f'months/{name}', 'differs from the whole year: run scripts/split_months.py'))

# What comes in by itself every day: nothing unfit, and no address that could run code in the app.
KINDS = {'shorts.json': fits_short, 'videos.json': fits, 'podcasts.json': fits, 'older_podcasts.json': fits, 'free_music.json': fits, 'radio.json': fits}
for name, fit in KINDS.items():
    for row in load(name):
        if not fit(row['title']) or row['id'] in OUT: bad.append((name, row['id'], 'does not fit: ' + row['title']))
        if 'video' in row and not re.fullmatch(r'[\w-]{11}', row['video']): bad.append((name, row['id'], 'not a video'))
        for key in ('audio', 'link', 'from'):
            if key in row and not re.match(r'https://[\w.-]+/', row[key]): bad.append((name, row['id'], f'{key}: {row[key]}'))

# Old books use names for people that hurt today. The words are not changed; a reading that has one is left out.
for path in [DATA / 'devotionals.json', DATA / 'library.json', DATA.parent / 'scripts/next_quotes.json', DATA / 'passages.json', DATA / 'author_prayers.json', DATA / 'hymns.json', *sorted((DATA / 'daily').glob('*.json'))]:
    for row in json.loads(path.read_text(encoding='utf-8')):
        if re.search(r"negro|papist|popish|romanis[mt]", json.dumps(row), re.I): bad.append((path.name, row['id'], 'has a name that hurts'))

# The commentary: every part names verses that exist, and none has such a name.
last = {}
for ref in official:
    book, chapter, verse = re.match(r'(.+) (\d+):(\d+)$', ref).groups()
    last[book, int(chapter)] = int(verse)
codes = re.search(r"CODES = '([^']+)'", (DATA.parent / 'app.js').read_text(encoding='utf-8'))[1].split()
names = dict(zip(codes, dict.fromkeys(b for b, _ in last)))
for path in sorted((DATA / 'comments').rglob('*.json')):
    code = 'PSA' if path.parent.name == 'PSA' else path.stem
    for chapter, rows in json.loads(path.read_text(encoding='utf-8')).items():
        for first, end, text, *_ in rows:
            if not (1 <= first <= end <= last.get((names[code], int(chapter)), 0)): bad.append((str(path), chapter, first, end, 'no such verses'))
            if not text.strip() or re.search(r'negro|papist|popish|popery|romanis[mt]|[<>]|&\w+;', text, re.I): bad.append((str(path), chapter, first, 'text'))

print(f'{len(official)} verses in the official text. Checked {count} verses in the feed, and all {len(shipped)} in search.')
print(f'{len(titles)} passages leave out a title or music note:', *titles, sep='\n  ')
for b in bad: print('DIFFERENT:', *b, sep='\n  ')
sys.exit(1 if bad else 0)
