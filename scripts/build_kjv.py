"""Builds data/kjv.txt, the King James Version (public domain), from three separate copies of it.

Usage: python3 -I scripts/build_kjv.py ARULJOHN_DIR scrollmapper_KJV.json en_kjv.json
  ARULJOHN_DIR           github.com/aruljohn/Bible-kjv
  scrollmapper_KJV.json  github.com/scrollmapper/bible_databases, formats/json/KJV.json
  en_kjv.json            github.com/thiagobodruk/bible, json/en_kjv.json
Every copy has slips of its own, so a verse is used only as at least two of the three have it, punctuation included.
Hyphens in names and capitals do not count there: they come from the third copy, which has LORD and Lord in the right places.
"""
import json, pathlib, re, sys
from collections import Counter

OUT = pathlib.Path(__file__).resolve().parent.parent / 'data'
A, B, C, names = {}, {}, {}, []
folder = pathlib.Path(sys.argv[1])
for i, book in enumerate(json.loads((folder / 'Books.json').read_text())):
    names.append({'Psalms': 'Psalm'}.get(book, book))
    for c in json.loads((folder / (book.replace(' ', '') + '.json')).read_text())['chapters']:
        for v in c['verses']: A[i, int(c['chapter']), int(v['verse'])] = v['text']
for i, book in enumerate(json.loads(pathlib.Path(sys.argv[2]).read_text())['books']):
    for c in book['chapters']:
        for v in c['verses']: B[i, c['chapter'], v['verse']] = v['text']
for i, book in enumerate(json.loads(pathlib.Path(sys.argv[3]).read_text(encoding='utf-8-sig'))):
    for c, verses in enumerate(book['chapters'], 1):
        for n, t in enumerate(verses, 1): C[i, c, n] = t

def clean(t):
    t = re.sub(r'\{[^}]*:[^}]*\}', '', t).replace('{', '').replace('}', '')  # notes from the margin, and marks for italics
    t = re.sub(r'\s+', ' ', re.sub(r'\s+([,.;:?!)])', r'\1', t)).strip()
    t = re.sub(r'\.,.*etc$', '.', t).replace('æ', 'ae').replace('Æ', 'Ae')
    return re.sub(r"[‘']", '’', t).replace('–', '-')
bare = lambda t: clean(t).lower().replace('-', '')

# Three verses where all three copies differ.
CHOSEN = {(5, 19, 2): A, (18, 8, 1): C, (61, 2, 23): B}
rows = []
assert set(A) == set(B) == set(C) and len(A) == 31102
for k in sorted(A):
    best, n = Counter(bare(s[k]) for s in (A, B, C)).most_common(1)[0]
    text = clean(CHOSEN[k][k]) if k in CHOSEN else clean((C if bare(C[k]) == best else A)[k])
    assert n > 1 or k in CHOSEN, k
    rows.append(f'{names[k[0]]} {k[1]}:{k[2]}\t{text}')
(OUT / 'kjv.txt').write_text('\n'.join(rows) + '\n', encoding='utf-8')
print(len(rows))
