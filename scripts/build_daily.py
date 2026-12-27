"""Builds data/daily/<book>-<month>.json: the daily devotionals a person can choose besides Spurgeon's Morning and Evening.

Usage: python3 -I scripts/build_daily.py jowett.txt quiet.txt faiths_checkbook/ daily_light.json
  jowett.txt, quiet.txt   Project Gutenberg 23241 and 37292 (github.com/GITenberg), as UTF-8 with Unix line ends
  faiths_checkbook/       github.com/lyteword/chspurgeon-fcb
  daily_light.json        npm package "daily-light", data/readings.json
All five books are in the public domain. The words are never changed; only quotation marks, dashes, capitals of titles and
the form of Bible references are.
"""
import collections, html, json, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import verses

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'data' / 'daily'
OUT.mkdir(exist_ok=True)
MONTHS = 'january february march april may june july august september october november december'.split()
DAYS = [(m, d) for m, n in enumerate((31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31), 1) for d in range(1, n + 1)]
read = lambda p: pathlib.Path(p).read_text(encoding='utf-8')
KJV = dict(line.split('\t', 1) for line in read(ROOT / 'data' / 'kjv.txt').splitlines())
BOOKS = list(dict.fromkeys(re.sub(r' \d+:\d+$', '', k) for k in KJV))

KEYWORDS = {
 'hope': 'hope heaven glory promise eternal', 'peace': 'peace rest quiet calm still', 'faith': 'faith believe trust unbelief',
 'love': 'love loved beloved affection', 'strength': 'strength strong power mighty weak', 'courage': 'fear courage bold brave battle',
 'grace': 'grace mercy free unmerited', 'forgiveness': 'sin sins pardon forgive forgiven repentance guilt', 'gospel': 'cross blood saviour salvation redeemed died',
 'wisdom': 'wisdom word scripture learn truth path', 'comfort': 'sorrow comfort trouble affliction trial tears', 'praise': 'praise sing worship glorify majesty',
 'gratitude': 'thank thanks thankful bless blessings gratitude'}

def curl(s):
    s = s.replace('--', '—')
    s = re.sub(r'(^|[\s(—\[])"', r'\1“', s, flags=re.M).replace('"', '”')
    return re.sub(r"(^|[\s(—“])'", r'\1‘', s, flags=re.M).replace("'", '’')

def plain(s): return ' '.join(re.findall(r'[a-z0-9]+', re.sub(r"['’‘]", '', s.lower())))

SHORT = {'Psa': 'Psalm', 'Ps': 'Psalm', 'Psalms': 'Psalm', 'Cant': 'Song of Solomon', 'Song': 'Song of Solomon', 'Matt': 'Matthew', 'Phil': 'Philippians', 'Philem': 'Philemon', 'Jas': 'James', 'Jude': 'Jude',
         'Judg': 'Judges', 'Ex': 'Exodus', 'Jno': 'John', 'Prov': 'Proverbs', 'Pro': 'Proverbs', 'Song of Sol': 'Song of Solomon', 'Canticles': 'Song of Solomon', 'Rev': 'Revelation', 'Mk': 'Mark', 'Lk': 'Luke', 'Deut': 'Deuteronomy', 'Dt': 'Deuteronomy', 'Eccl': 'Ecclesiastes', 'Zech': 'Zechariah', 'Zeph': 'Zephaniah'}
def roman(s):
    if s.isdigit(): return int(s)
    v = dict(i=1, v=5, x=10, l=50, c=100); n = [v[c] for c in s.lower()]
    return sum(-a if a < b else a for a, b in zip(n, n[1:] + [0]))

def reference(s):
    """'HEBREWS xi. 6-10.' becomes 'Hebrews 11:6-10'. None if there is no such passage."""
    s = re.sub(r'\s+', ' ', s).strip(' .')
    over = re.fullmatch(r'(.+ )([ivxlc]+\. \d+)--([ivxlc]+\. \d+)', s)  # from one chapter into the next
    if over:
        a, b = reference(over[1] + over[2]), reference(over[1] + over[3])
        return a and b and f"{a}-{b.rsplit(' ', 1)[1]}"
    s = re.sub(r'^(Jude|PHILEMON) (?=\d+)', r'\1 1:', s)
    s = re.sub(r'(?<=Luke v\. )iii$', '3', s)
    m = re.fullmatch(r'(?:(I{1,3}|[123])\.? )?([A-Za-z][A-Za-z ]*?)[.,]? ([ivxlcIVXLC]+|\d+)[.:,]? ?(\d[\d ,\-–.]*)?', s)
    if not m: return None
    number, name, ch, verses = m.groups()
    name = name.strip().title().replace(' Of ', ' of ')
    name = SHORT.get(name, name)
    lead = f'{roman(number)} ' if number else ''
    book = next((b for b in BOOKS if b == lead + name), None) or next((b for b in BOOKS if lead + name != lead and b.startswith(lead + name)), None)
    if not book: return None
    verses = re.sub(r'\s*,\s*', ', ', re.sub(r'\s*[-–]\s*', '-', (verses or '').strip(' .,')))
    if any(f'{book} {roman(ch)}:{v}' not in KJV for v in re.findall(r'\d+', verses) or ['1']): return None
    return f"{book} {roman(ch)}" + (f':{verses}' if verses else '')

def in_kjv(quote, ref):
    m = re.fullmatch(r'(.+) (\d+)(?::(.+))?', ref)
    book, nums = m[1], []
    for part in (m[3] or '').split(', '):
        a, _, b = part.partition('-')
        if a: nums += range(int(a), int(b or a) + 1)
    nums += range(nums[-1] + 1, nums[-1] + 5) if nums else []  # the reference often names only the first verse
    british = lambda t: re.sub(r'\b(lab|hon|fav|sav|neighb|rig|val|vig)or', r'\1our', plain(t)).replace('today', 'to day').replace('tomorrow', 'to morrow').replace('everyone', 'every one').replace('show', 'shew').replace('forever', 'for ever').replace('anything', 'any thing').replace('everything', 'every thing')
    text = british(' '.join(KJV.get(f'{book} {m[2]}:{n}', '') for n in nums))
    return all(british(p) in text for p in re.split(r'\.\.\.|\. \. \.|…', quote))

def paragraphs(s): return '\n'.join(re.sub(r'\s+', ' ', p).strip() for p in re.split(r'\n\s*\n', s) if p.strip())

rows, notes = collections.defaultdict(dict), collections.defaultdict(list)
def add(book, m, d, period='', **row): rows[book].setdefault((m, d), []).append({k: v for k, v in {'period': period, **row}.items() if v})

# ---------- John Henry Jowett, My Daily Meditation for the Circling Year, 1914 ----------
ORDINALS = 'First Second Third Fourth Fifth Sixth Seventh Eighth Ninth Tenth Eleventh Twelfth Thirteenth Fourteenth Fifteenth Sixteenth Seventeenth Eighteenth Nineteenth Twentieth'.split() \
    + ['Twenty-' + x for x in 'first second third fourth fifth sixth seventh eighth ninth'.split()] + ['Thirtieth', 'Thirty-first']
SMALL = {'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'into', 'of', 'on', 'or', 'the', 'to', 'with'}
def headline(s):
    words = re.sub(r'[_\s]+', ' ', s).strip().lower().split(' ')
    up = lambda w: re.sub(r"(^|[-“\"‘(—])([a-z])", lambda x: x[1] + x[2].upper(), w)
    return curl(' '.join(up(w) if n in (0, len(words) - 1) or w not in SMALL or words[n - 1][-1] in ':!?—' else w for n, w in enumerate(words)))

text = re.split(r'\n\s*\*\*\* ?END', read(sys.argv[1]))[0]
parts = re.split(r'^([A-Z]+|April|May|October) [Tt]he ([A-Za-z-]+)$', text, flags=re.M)[1:]
for month, nth, body in zip(*[iter(parts)] * 3):
    key = MONTHS.index(month.lower()) + 1, [o.lower() for o in ORDINALS].index(nth.lower().replace('ninteenth', 'nineteenth')) + 1
    head, _, rest = re.sub(r'^\n+', '', body).partition('\n\n\n')
    title, _, under = head.partition('\n\n')
    under, _, early = under.strip('\n').partition('\n\n')
    rest = re.sub(r'(\n\s*(\* *)+\s*)+$', '', early + '\n\n' + rest)
    m = re.fullmatch(r'\s*"?_?(.*?)_?"?\s*--\s*([1-3A-Z].+?)', under.strip(), re.S)
    quote, ref = (re.sub(r'\s+', ' ', m[1]).strip('"_ '), reference(m[2])) if m else ('', reference(under.replace('xvii. 11-28', 'xvii. 11-26')))  # that chapter ends at 26
    if not ref: notes['jowett'].append((key, 'reference', under))
    rest = re.split(r'\n\s*[^\n]*\n?[^\n]*={10}', rest)[0]
    rest = re.sub(r'(\n\s*(\* *)+\s*)+$', '', rest)
    if '_' in re.sub(r'_([^_]*)_', '', rest) or len(rest) < 300: notes['jowett'].append((key, 'look', len(rest), rest[:60]))
    add('jowett', *key, title=headline(title.strip('"_ ') if title.startswith('"_') else title), quote=curl(quote), ref=ref, text=curl(paragraphs(rest).replace('_', '')))

# ---------- Thoughts for the Quiet Hour, edited by D. L. Moody, 1900 ----------
NAMES = {'G. Bowen.': 'George Bowen', 'G Bowen.': 'George Bowen', 'Bowen.': 'George Bowen', 'Cuyler.': 'Theodore Cuyler', 'Spurgeon.': 'Charles Spurgeon', 'C. H. Spurgeon.': 'Charles Spurgeon', 'Selected.': '',
         'Alex. McLaren.': 'Alexander McLaren', 'Alex. Whyte.': 'Alexander Whyte', 'Guthrie.': 'Thomas Guthrie', 'Thos. Champness.': 'Thomas Champness', 'W. Arnot.': 'William Arnot', 'R. Fuller.': 'Richard Fuller'}
LEFT_OUT = {'Orison Swett Marden.', 'Faber.', 'Francis de Sales.', 'Pascal.', 'Marcus Aurelius.'}  # the person wants no Catholic authors; the day keeps its Bible verse
text = re.split(r'\n\s*(?:\*\*\* ?END|End of (?:the )?Project)', read(sys.argv[2]))[0]
text = re.split(r'\nTranscriber', text)[0]
parts = re.split(r'^[=_]([A-Z][a-z]+) (\d+)(?:st|nd|rd|th|d)\.?[=_]$', text, flags=re.M)[1:]
for month, day, body in zip(*[iter(parts)] * 3):
    key = MONTHS.index(month.lower().replace('match', 'march')) + 1, int(day)  # one is misprinted
    body = re.sub(r'\[Illustration[^\]]*\]', '', body)
    m = re.match(r'\s*(.+?)\s*\n\s*\n(.+)', body, re.S)
    top = re.sub(r'\s+', ' ', m[1].replace('_', ''))
    revised = re.search(r'R\. ?V', top)
    top = re.sub(r'\s*\((?:R\. ?V|[Mm]arg)[^)]*\)\.?', '', top)
    r = re.fullmatch(r'(.+?[.!?;:,”"])(?: |--)((?:(?:I{1,3}\.|[123]) )?[A-Z][A-Za-z ]*[.,]? [ivxlc]+[.,] (?:iii\.|[\d ,.-]+)|[A-Z][A-Za-z.]* \d+\.?)', top.replace('angel Acts', 'angel. Acts'))
    ref = (r and reference(r[2])) or ''
    if not ref: notes['quiet'].append((key, 'reference', top))
    rest, extra = re.sub(r'(\n\s*(\* *)+\s*)+$', '', m[2]).rstrip(), []
    while True:  # some days have a second verse at the top
        n = re.match(r'\s*(_[^_]+_)\s*\n\s*\n(.+)', rest, re.S)
        v = n and re.fullmatch(r'(.+?[.!?;:,”"])(?: |--)((?:(?:I{1,3}\.|[123]) )?[A-Z][A-Za-z ]*[.,]? [ivxlc]+[.,] [\d ,.-]+)', re.sub(r'\s*\((?:R\. ?V|[Mm]arg)[^)]*\)\.?', '', re.sub(r'\s+', ' ', n[1].replace('_', ''))))
        if not v or not reference(v[2]): break
        extra.append(f'{v[1]} ({reference(v[2])})'); rest = n[2]
    a = re.search(r'\s*--[_=]([^_=]+)[_=]\s*$', rest)
    who = re.sub(r'\s+', ' ', a[1]) if a else ''
    if not a: notes['quiet'].append((key, 'no name', rest[-60:]))
    if a: rest = rest[:a.start()]
    verse = bool(re.search(r'^ {4,}\S', rest, re.M))
    if verse: notes['quiet'].append((key, 'poem', rest[:50]))
    quote = r[1] if r else top
    if who in LEFT_OUT: rest, who = '', ''
    body = '\n'.join('\n'.join(l.strip() for l in p.splitlines()) if re.search(r'^ {4,}\S', p, re.M) else re.sub(r'\s+', ' ', p) for p in re.split(r'\n\s*\n', rest.strip('\n')) if p.strip())
    body = '\n'.join(extra + [body]).strip()
    add('quiet', *key, quote=curl(quote.replace('. . .', '...')), ref=ref + (', Revised Version' if revised else ''), text=curl(re.sub('[_=]', '', body)).strip(), by=NAMES.get(who, who.rstrip('.') if not re.search(r'\b[A-Z]\.$', who) else who))

# ---------- Charles Spurgeon, Faith's Checkbook, 1888 ----------
for m, d in DAYS:
    s = read(pathlib.Path(sys.argv[3]) / MONTHS[m - 1] / f'{MONTHS[m - 1]}-{d}.md').split('---', 2)[2]
    s = html.unescape(s).replace('“', '"').replace('”', '"').replace('’', "'").replace('‘', "'")
    title = re.search(r'^# \w+ \d+ - (.+)$', s, re.M)
    top = re.search(r'^\*"?(.+?)"?\*\s*—\s*(.+)$', s, re.M | re.S)
    if not title or not top: notes['checkbook'].append(((m, d), 'form', s[:150])); continue
    q, rest = re.sub(r'\s+', ' ', top[1]), None
    refline = re.search(r'^\*.+?\*\s*—\s*([^\n]+)\n', s, re.M | re.S)
    ref, rest = reference('Ezekiel 34:11' if (m, d) == (4, 19) else refline[1]), s[refline.end():]
    if not ref: notes['checkbook'].append(((m, d), 'reference', refline[1]))
    elif not in_kjv(q, ref):  # a slip in this copy, or a verse that it names wrongly
        pieces, changes = verses.split_up(q, {re.sub(':.*', '', ref)})[0], []
        if any(not p[1] for p in pieces): notes['checkbook'].append(((m, d), 'verse', q, ref))
        q = ''.join(verses.corrected(*p, changes) for p in pieces)
        ref = '; '.join(verses.name(list(p[1].values())) for p in pieces if p[1]) or ref
        notes['checkbook'].append(((m, d), 'put right', changes, ref))
    blocks = []
    for p in re.split(r'\n\s*\n', rest):
        if not p.strip(): continue
        poem = p.lstrip().startswith('>')
        lines = [re.sub(r'^\s*> ?', '', l).strip() for l in p.strip().splitlines()]
        blocks.append('\n'.join(l for l in lines if l) if poem else re.sub(r'\s+', ' ', ' '.join(lines)))
    for a, b in {'rlghteous': 'righteous', 'forseeth': 'foreseeth', 'Pharoah': 'Pharaoh'}.items(): blocks = [x.replace(a, b) for x in blocks]  # slips of this copy
    t = re.sub(r'(?<=\w)-$', '—', '\n'.join(blocks), flags=re.M)
    if re.search(r'[*_#<>\[\]]', t): notes['checkbook'].append(((m, d), 'marks', re.findall(r'.{20}[*_#<>\[\]].{20}', t)[:2]))
    add('checkbook', m, d, title=curl(title[1].strip()), quote=curl(q), ref=ref, text=curl(re.sub(r'[*_]', '', t)))

# ---------- Daily Light on the Daily Path, compiled by the Bagster family ----------
# This copy has misread letters, and on many days the references have slipped by one. So every passage is looked up in the
# King James text, which gives the right letters and the right reference. What is too short to look up keeps its own.
BY_HAND = {'Look, I am with you alway.': 'Lo, I am with you alway.', 'Look, I am with you always, even unto the end of the world.': 'Lo, I am with you alway, even unto the end of the world.',
           'The fruit ot the Spirit is goodness.': 'The fruit of the Spirit is goodness.'}
SLIPS = [(r'\bot\b', 'of'), (r'\bl\b', 'I'), ('perseverence', 'perseverance'), ('God has said', 'God hath said'), ('learn O me', 'learn of me')]
REFS = {'Charity ... rejoiceth not in iniquity.': '1 Corinthians 13:4, 6', 'Follow me.': 'Matthew 4:19'}
for r in json.load(open(sys.argv[4], encoding='utf-8')):
    month, d = r['date'].rsplit('-', 1)
    key, before, out = (MONTHS.index(month) + 1, int(d)), None, []
    passages = [r['themeVerse']] + r['verses']
    likely = {verses.chapter(x) for x in (reference(re.sub(r'^Jude (\d)', r'Jude 1:\1', p['reference'].strip(' ,').title())) for p in passages) if x and ':' in x}
    for n, p in enumerate(passages):
        text = BY_HAND.get(p['text'], p['text']).strip()
        for a, b in SLIPS: text = re.sub(a, b, text)
        if not re.search('[A-Za-z]', text): notes['light'].append((key, 'empty', n, p)); continue
        pieces, before = verses.split_up(text, likely, before)
        changes, groups = [], []
        for piece, places in pieces:
            if not places:
                own = REFS.get(text) or reference(re.sub(r'^Jude (\d)', r'Jude 1:\1', p['reference']))
                notes['light'].append((key, 'by hand', text[:100], own)); groups.append([piece, [], own]); continue
            piece = verses.corrected(piece, places, changes)
            if groups and groups[-1][1] and verses.chapter(verses.V[groups[-1][1][0]]) == verses.chapter(verses.V[min(places.values())]) and min(places.values()) > max(groups[-1][1]):
                groups[-1][0] += piece; groups[-1][1] += places.values()
            else: groups.append([piece, list(places.values()), ''])
            for w in verses.WORD.findall(piece):
                if verses.norm(w) not in verses.VOCABULARY | verses.MODERN: notes['light'].append((key, 'word', w, piece[:80]))
        if changes: notes['light'].append((key, 'put right', changes))
        out += [(curl(piece.strip()), ref or verses.name(places)) for piece, places, ref in groups]
    add('light', *key, r['period'], quote=out[0][0], ref=out[0][1], text='\n'.join(f'{t} ({ref})' for t, ref in out[1:]))

for book, days in rows.items():
    missing = [k for k in DAYS if k not in days]
    print(f'{book}: {len(days)} days, missing {missing}, {len(notes[book])} to look at')
    for n in notes[book]: print('  ', *n)
    for m in range(1, 13):
        out = []
        for (mm, d), entries in sorted(days.items()):
            if mm != m: continue
            for e in entries:
                low = plain(e.get('text', '') + ' ' + e.get('quote', '')).split()
                theme = max(KEYWORDS, key=lambda k: sum(w in KEYWORDS[k].split() for w in low))
                out.append({'id': f"r-{book}-{m}-{d}" + (f"-{e['period']}" if e.get('period') else ''), 'theme': theme, 'date': f'{MONTHS[m - 1]}-{d}', **e})
        (OUT / f'{book}-{m}.json').write_text('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in out) + '\n]\n', encoding='utf-8')
