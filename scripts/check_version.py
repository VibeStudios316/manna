"""Compares the feed's verses in another Bible version with the Berean Standard Bible, to find numbers that point at other words.

Usage (check_version.yml): python3 scripts/check_version.py <version> <first chapter> <how many chapters> <seconds between requests>
Prints references and scores only, never the version's own words. The limit of YouVersion is on the key that all visitors share, so it
goes slowly and stops as soon as less than half of the allowance is left.
"""
import html, json, os, pathlib, re, sys, time, urllib.error, urllib.request
ROOT = pathlib.Path(__file__).resolve().parent.parent
CODES = re.search(r"CODES = '([^']+)'", (ROOT / 'app.js').read_text(encoding='utf-8'))[1].split()
BOOKS = list(dict.fromkeys(re.match(r'(.+?) \d+:\d+', l)[1] for l in (ROOT / 'data/bible.txt').read_text(encoding='utf-8').splitlines() if re.match(r'(.+?) \d+:\d+', l)))
COMMON = set('the a an and or of to in is are was were be been for with that this it as at by on from you your he his him i me my we our us they them their who will shall not no but so if all have has had do does did may let'.split())
version, first, count, pause = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]), float(sys.argv[4])

def words(t): return {re.sub(r'(ing|ed|es|s|eth|est)$', '', w) for w in re.findall(r"[a-z]+", t.lower().replace('’', "'")) if w not in COMMON}

def chapter(code):
    r = urllib.request.Request(f'https://api.youversion.com/v1/bibles/{version}/passages/{code}?format=html&include_headings=false&include_notes=false',
                               headers={'X-YVP-App-Key': os.environ['YOUVERSION_APP_KEY'].strip(), 'Accept': 'application/json'})
    with urllib.request.urlopen(r, timeout=30) as f: body, head = json.load(f)['content'], {k.lower(): v for k, v in f.headers.items()}
    parts = re.split(r'<span[^>]*class="[^"]*\byv-v\b[^"]*"[^>]*\bv="(\d+)[^"]*"[^>]*>', body)
    out = {}
    for n, t in zip(parts[1::2], parts[2::2]): out[int(n)] = out.get(int(n), '') + ' ' + html.unescape(re.sub(r'<span[^>]*yv-vlbl[^>]*>[^<]*</span>|<[^>]+>', ' ', t))
    return {n: t for n, t in out.items() if t.strip()}, head

groups = {}
for v in json.loads((ROOT / 'data/verses.json').read_text(encoding='utf-8')):
    book, c, a, b = re.fullmatch(r'(.+) (\d+):(\d+)(?:-(\d+))?', v['ref']).groups()
    groups.setdefault(f'{CODES[BOOKS.index(book)]}.{c}', []).append((v['ref'], int(a), int(b or a), v['text']))
todo, odd, fine, done = list(groups)[first:first + count], [], 0, 0
for n, code in enumerate(todo):
    if n: time.sleep(pause)
    try: rows, head = chapter(code)
    except urllib.error.HTTPError as e:
        print(code, 'answered', e.code)
        if e.code == 429: break
        odd += [r for r, *_ in groups[code]]; continue
    limits = {k: v for k, v in head.items() if 'limit' in k or 'retry' in k or k in ('cache-control', 'etag')}
    if not n: print('headers', limits)
    done += 1
    for ref, a, b, text in groups[code]:
        gone = [x for x in range(a, b + 1) if x not in rows]
        ours, theirs = words(text), words(' '.join(rows.get(x, '') for x in range(a, b + 1)))
        score = len(ours & theirs) / max(1, min(len(ours), len(theirs)))
        if gone or score < .34: odd.append(ref); print('LOOK', ref, f'{score:.2f}', f'missing {gone}' if gone else '')
        else: fine += 1
    left = next((int(v) for k, v in head.items() if k.endswith('remaining') and v.isdigit()), None)
    limit = next((int(v) for k, v in head.items() if k.endswith('limit') and v.isdigit()), None)
    if left is not None and limit and left < limit / 2: print('half of the allowance is used, stopping'); break
print(f'::notice title=Verses in version {version}::{fine} match, {len(odd)} to look at, {done} of {len(todo)} chapters read, from chapter {first} of {len(groups)}')
