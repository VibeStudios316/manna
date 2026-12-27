"""Fails if any Bible verse in the app differs from the publisher's own text, or if text without a source gets in.

Usage: python3 scripts/check_text.py [bsb.txt]      Without a file, it downloads https://bereanbible.com/bsb.txt
Runs on every change (see .github/workflows/check.yml). Compares every character, punctuation included.
The one thing left out of a passage is a psalm's title or closing music note ("For the choirmaster. A Psalm of David.").
"""
import hashlib, json, pathlib, re, sys, urllib.request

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

for name in ('author_prayers.json', 'library.json', 'hymns.json', 'devotionals.json', 'passages.json', 'old_soul.json', '../scripts/next_passages.json'):
    for row in load(name):
        if not row.get('source') or 'this app' in row['source']: bad.append((name, row['id'], 'no source'))

for path in sorted((DATA / 'daily').glob('*.json')):
    for row in load(f'daily/{path.name}'):
        if set(row) - {'id', 'theme', 'date', 'period', 'title', 'quote', 'ref', 'text', 'by'} or not row.get('ref') or not (row.get('text') or row.get('quote')): bad.append((path.name, row['id'], 'incomplete'))

print(f'{len(official)} verses in the official text. Checked {count} verses in the feed, and all {len(shipped)} in search.')
print(f'{len(titles)} passages leave out a title or music note:', *titles, sep='\n  ')
for b in bad: print('DIFFERENT:', *b, sep='\n  ')
sys.exit(1 if bad else 0)
