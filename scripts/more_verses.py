"""Adds the passages of scripts/more_verses.txt to data/verses.json, word for word from data/bible.txt.

Usage: python3 scripts/more_verses.py      Safe to run again: a passage that is there already stays as it is.
scripts/check_text.py then compares every one with the publisher's own text.
"""
import json, pathlib, re

HERE = pathlib.Path(__file__).resolve().parent
DATA = HERE.parent / 'data'
BIBLE = dict(line.split('\t', 1) for line in (DATA / 'bible.txt').read_text(encoding='utf-8').splitlines())
# Psalm titles ("For the choirmaster. A Psalm of David.") are part of verse 1 in the source file. The same as in build_content.py.
HEADING = r'^(?:To the tune of “[^”]*” |(?:For the choirmaster|Of (?:David|Solomon|Asaph|the sons of Korah)|(?:A|An?) (?:Psalm|Maskil|Miktam|Prayer|prayer|song|Song|Shiggaion)|According to|To the tune of|With stringed|When (?!I )|A Davidic)[^.]*\. )+'

def verses(ref):
    m = re.fullmatch(r'(.+ \d+):(\d+)(?:-(\d+))?', ref)
    return [f'{m[1]}:{n}' for n in range(int(m[2]), int(m[3] or m[2]) + 1)]
def passage(ref):
    text = re.sub(r'\s+', ' ', ' '.join(BIBLE[v] for v in verses(ref))).strip()
    if ref.startswith('Psalm '): text = re.sub(HEADING, '', text)
    return re.sub(r' For the choirmaster\. With stringed instruments\.$', '', text)

rows = json.loads((DATA / 'verses.json').read_text(encoding='utf-8'))
used = {v for name in ('verses.json', 'bible_prayers.json') for r in json.loads((DATA / name).read_text(encoding='utf-8')) for v in verses(r['ref'])}
for line in (HERE / 'more_verses.txt').read_text(encoding='utf-8').splitlines():
    if not line or line[0] == '#': continue
    theme, refs = (x.strip() for x in line.split('|'))
    for ref in refs.split(';'):
        ref = ref.strip()
        if used & set(verses(ref)): continue  # no verse comes twice
        used.update(verses(ref))
        rows.append({'id': 'v-' + re.sub(r'[^a-z0-9]+', '-', ref.lower()).strip('-'), 'theme': theme, 'text': passage(ref), 'ref': ref, 'source': 'Berean Standard Bible'})
(DATA / 'verses.json').write_text('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in rows) + '\n]\n', encoding='utf-8')
print(len(rows), 'verses')
