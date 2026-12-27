"""Finds passages in the King James text, so that a compilation of verses can be checked word for word and get the right references."""
import collections, difflib, pathlib, re

LINES = [l.split('\t', 1) for l in (pathlib.Path(__file__).resolve().parent.parent / 'data' / 'kjv.txt').read_text(encoding='utf-8').splitlines()]
WORD = re.compile(r"[A-Za-z][A-Za-z'’]*")
norm = lambda w: re.sub(r"['’‘]", '', w.lower())
W, RAW, V = [], [], []
for ref, t in LINES:
    for w in WORD.findall(t): W.append(norm(w)); RAW.append(w); V.append(ref)
VOCABULARY = set(W)
IDX = collections.defaultdict(list)
for i in range(len(W) - 2): IDX[W[i], W[i + 1], W[i + 2]].append(i)
chapter = lambda ref: ref.rsplit(':', 1)[0]
FIRST = {}
for i, v in enumerate(V): FIRST.setdefault(chapter(v), i)

def locate(words, likely=(), before=None):
    """(share of the words found, their places in the text) for the best passage. Likely chapters and the one before win a tie."""
    votes = collections.Counter()
    for k in range(len(words) - 2):
        for p in IDX.get(tuple(words[k:k + 3]), ()): votes[(p - k) // 4] += 1; votes[(p - k) // 4 + 1] += .5
    spots = [b * 4 - 6 for b, _ in votes.most_common(10)]
    spots += [b * 4 - 6 for b in votes if chapter(V[max(0, min(len(V) - 1, b * 4))]) in likely][:20]
    best = None
    for a in dict.fromkeys(max(0, s) for s in spots):
        blocks = [b for b in difflib.SequenceMatcher(None, words, W[a:a + len(words) + 14], autojunk=False).get_matching_blocks() if b.size]
        if not blocks: continue
        share = sum(b.size for b in blocks) / len(words)
        here = chapter(V[a + blocks[0].b])
        score = share + (.12 if here in likely else 0) + (.04 if here == before else 0)
        if best is None or score > best[0] + 1e-9: best = score, share, {b.a + n: a + b.b + n for b in blocks for n in range(b.size)}
    return best and best[1:]

def split_up(p, likely=(), before=None):
    """Cuts a passage where the compiler joined verses. [(piece, the places of its words)], where a piece that is not in the text has None."""
    units, out, i = re.findall(r'[^.?!:;,]+(?:[.?!:;,)\]]+|$)\s*', p), [], 0
    while i < len(units):
        for j in range(len(units), i, -1):
            piece = ''.join(units[i:j]); words = [norm(x) for x in WORD.findall(piece)]
            if len(words) < 3 or len(words) > 220: continue
            got = locate(words, likely, before)
            last = len(WORD.findall(units[j - 1]))
            if got and got[0] >= .86 and sum(n in got[1] for n in range(len(words) - last, len(words))) >= .6 * last: break
        else:
            if out: out[-1][0] += units[i]
            else: out.append([units[i], None])
            i += 1; continue
        before = chapter(V[min(got[1].values())]); out.append([piece, got[1]]); i = j
    return out, before

def corrected(piece, places, changes):
    """The piece with misread letters put right: a word that differs a little from the word at its place in the King James text."""
    spans, k = list(WORD.finditer(piece)), 0
    have = lambda n: places.get(n)
    for n in reversed(range(len(spans))):
        if have(n) is not None: continue
        a, b = have(n - 1), have(n + 1)
        at = a + 1 if a is not None and (b is None or b == a + 2) else b - 1 if b is not None and a is None else None
        if at is None or not 0 <= at < len(W): continue
        old, new = spans[n][0], RAW[at]
        if norm(old) in MODERN or norm(old) == norm(new): continue
        beside = [norm(spans[n + k][0]) for k in (-1, 1) if 0 <= n + k < len(spans)]
        if norm(new) in (norm(old) + beside[-1], beside[0] + norm(old)): continue  # one word written as two
        if difflib.SequenceMatcher(None, norm(old), norm(new)).ratio() < .6 and (old, new) != ('Look', 'lo'): continue
        if old[0].isupper(): new = new[0].upper() + new[1:]
        changes.append((old, new, V[at])); piece = piece[:spans[n].start()] + new + piece[spans[n].end():]
    return piece
MODERN = set('today tomorrow forever everything anything everyone everywhere marvelous honor steadfast fulfill strongholds defense'.split())

def name(places):
    """'John 3:16, 18' for the places of the words."""
    found = collections.Counter(V[p] for p in places)
    verses = sorted({int(v.rsplit(':', 1)[1]) for v, n in found.items() if n > 2 or n == max(found.values())})
    runs = []
    for v in verses:
        if runs and v == runs[-1][1] + 1: runs[-1][1] = v
        else: runs.append([v, v])
    return f"{chapter(V[min(places)])}:{', '.join(str(a) if a == b else f'{a}-{b}' for a, b in runs)}"
