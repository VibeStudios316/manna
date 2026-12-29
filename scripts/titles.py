"""Song titles as they are written on a record: "Phil Wickham - O HOLY NIGHT (Official Lyric Video)" becomes "O Holy Night".
The artist is shown apart from the title, so the title need not name them. Where a rule gets it wrong, music.txt and
free_music.txt can give the title themselves."""
import re

SMALL = set('a an the and but or nor for of in on at to by with from into feat ft'.split())
KEEP = {'BWV', 'II', 'III', 'IV', 'KB', 'CAIN', 'KING', 'COUNTRY', 'I'}
NOISE = re.compile(r'official|lyric|video|audio|chords|pseudo|performance|yule log|radio version|hand motions|visuali[sz]er|stream|sheet music|volume|everypsalm|pianos? instrumentals', re.I)

def cased(title):
    words, start = title.split(' '), True
    for n, w in enumerate(words):
        core = re.sub(r"^\W+|\W+$", '', w)
        opens = start or n == len(words) - 1 or words[n + 1][:1] in '([' or w[:1] in '("“[‘' and core.lower() not in {'feat', 'ft'}
        if core and core not in KEEP:
            if core.isupper() and len(core) > 1 and '.' not in core: core2 = core.lower()
            else: core2 = core
            if core2.lower() in SMALL and not opens: core2 = core2.lower()
            elif core2[0].islower(): core2 = core2[0].upper() + core2[1:]
            core2 = re.sub(r"(?<=\w)-([a-z])", lambda m: '-' + m[1].upper(), core2) if not re.search(r'-(to|the|of|and)\b', core2) else core2
            words[n] = w.replace(core, core2, 1)
        start = (not core and start) or w[-1:] in ':/|–-!?'
    return ' '.join(words)

EMOJI = '[\U0001F000-\U0001FAFF\u2600-\u27bf\u26d3\ufe0f\u200d]+'
def neat(title):
    """The title of a Short as the channel wrote it, without the emoji at its start or end, shouting, and the name of its website."""
    t = re.sub(rf'^{EMOJI}\s*|(?<!\bon)(?<!\bon )\s*{EMOJI}(?=\s*(\||$))', '', title)
    t = re.sub(r'\s*\|\s*GotQuestions\.org.*$', '', re.sub(r'\| (John Piper) Clip$', r'| \1', t))
    t = re.sub(r'\s{2,}', ' ', t).strip()
    return cased(t) if t.isupper() and ' ' in t else t

def tidy(title, artist):
    """A YouTube title without the artist's name and without what kind of video it is."""
    t = re.sub(r'\s*#\w+|\s*\(?@[^)]*\)?$', '', title).strip()
    t = re.sub(r'\s*[(\[]([^()\[\]]*)[)\]]', lambda m: '' if NOISE.search(m[1]) or m[1].strip().lower() == artist.lower() else m[0], t)
    known = artist.lower().split(' & ')[0]
    songs = [p.strip(' -') for p in re.split(r'\s*\|\s+', t) if p.strip() and known not in re.split(r'\s+[-–]\s+', p.lower())[-1] or ' - ' in p or ' – ' in p]
    parts = [p.strip() for p in re.split(r'\s+[-–]\s+|(?<=COUNTRY)-\s|(?<=^Shane & Shane):\s|(?<=^Caroline Cobb):\s', (songs or [t])[0]) if p.strip()]
    t = ' - '.join([p for p in parts if known not in p.lower() and not NOISE.search(p)] or parts)
    t = re.sub(r'\s+(?:ft|feat|with)\. [A-Z].*$', '', t)
    if t[:1] in '"“' and t[-1:] in '"”': t = t[1:-1]
    return cased(t.strip().strip('.'))
