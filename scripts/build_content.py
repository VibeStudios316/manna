"""Builds data/verses.json, bible_prayers.json, hymns.json and devotionals.json from public domain sources.

Usage: python3 -I scripts/build_content.py bsb.txt devotionals.json hymns.json KJV.json m_e.json
  bsb.txt          the publisher's own file, https://bereanbible.com/bsb.txt
  devotionals.json npm package "morning-evening", data/devotionals.json
  hymns.json       npm package "trinity-hymnal-data", hymns.json
  KJV.json         github.com/scrollmapper/bible_databases, formats/json/KJV.json
  m_e.json         a second transcription of Spurgeon, github.com/russianryebread/morning-and-evening
"""
import difflib, json, re, sys, pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / 'data'
# The hymn file has its long dashes as \x97, which shows as a box on screen.
devos, hymns = (json.loads(open(p, encoding='utf-8').read().replace('\x97', '—').replace('\\u0097', '—')) for p in sys.argv[2:4])

BIBLE = {}
for line in open(sys.argv[1], encoding='utf-8-sig'):
    if m := re.match(r'(.+) (\d+):(\d+)\t([^\t\n]*)', line):
        BIBLE[m[1], int(m[2]), int(m[3])] = m[4].strip()

# Psalm titles ("For the choirmaster. A Psalm of David.") are part of verse 1 in the source file.
HEADING = r'^(?:To the tune of “[^”]*” |(?:For the choirmaster|Of (?:David|Solomon|Asaph|the sons of Korah)|(?:A|An?) (?:Psalm|Maskil|Miktam|Prayer|prayer|song|Song|Shiggaion)|According to|To the tune of|With stringed|When (?!I )|A Davidic)[^.]*\. )+'

def passage(ref):
    m = re.fullmatch(r'(.+) (\d+):(\d+)(?:-(\d+))?', ref)
    book, ch, a, z = m[1], int(m[2]), int(m[3]), int(m[4] or m[3])
    text = ' '.join(BIBLE[book, ch, n] for n in range(a, z + 1))
    text = re.sub(r'\s+', ' ', text)
    if book == 'Psalm':
        text = re.sub(HEADING, '', text)
    return re.sub(r' For the choirmaster\. With stringed instruments\.$', '', text)

VERSES = {
 'hope': 'Romans 15:13; Jeremiah 29:11; Lamentations 3:22-23; Romans 8:18; Romans 5:3-5; Hebrews 10:23; Psalm 42:11; Isaiah 43:18-19; Revelation 21:4; 1 Peter 1:3; Titus 2:13; Psalm 130:5; Romans 8:24-25; Micah 7:7; Hebrews 6:19; Revelation 21:5; Psalm 27:13-14; 2 Corinthians 4:16-18',
 'peace': 'John 14:27; Philippians 4:6-7; Isaiah 26:3; Psalm 4:8; Colossians 3:15; Matthew 11:28-30; Psalm 23:1-3; John 16:33; Numbers 6:24-26; Psalm 46:10; 2 Thessalonians 3:16; Romans 5:1; Isaiah 32:17; Psalm 131:2; 1 Peter 5:7; Matthew 6:34; Psalm 62:1-2',
 'faith': 'Hebrews 11:1; Proverbs 3:5-6; 2 Corinthians 5:7; Hebrews 11:6; Mark 9:23-24; Romans 10:17; James 1:2-4; Psalm 56:3-4; Matthew 17:20; Habakkuk 2:4; John 20:29; 1 John 5:4; Hebrews 12:1-2; Psalm 37:5; Isaiah 55:8-9; Galatians 2:20; Psalm 9:10',
 'love': 'Romans 8:38-39; 1 John 4:9-10; John 15:13; 1 Corinthians 13:4-7; Zephaniah 3:17; 1 John 4:19; John 13:34-35; Ephesians 3:17-19; 1 John 3:1; Jeremiah 31:3; Psalm 36:7; Romans 12:9-10; 1 John 3:16; Psalm 63:3; Colossians 3:14; 1 John 4:18; Matthew 22:37-39',
 'strength': 'Isaiah 40:31; Philippians 4:13; Psalm 46:1; 2 Corinthians 12:9; Nehemiah 8:10; Psalm 28:7; Isaiah 41:10; Ephesians 6:10-11; Psalm 73:26; Habakkuk 3:19; Exodus 15:2; Psalm 121:1-2; Isaiah 40:29; Psalm 18:2; 1 Corinthians 16:13; Galatians 6:9; Psalm 16:8',
 'courage': 'Joshua 1:9; Deuteronomy 31:6; Psalm 27:1; 2 Timothy 1:7; Isaiah 43:1-2; Psalm 118:6; Romans 8:31; Psalm 31:24; Hebrews 13:6; Acts 4:29; Proverbs 28:1; Matthew 10:28; Psalm 56:11; Ephesians 6:13; 1 Chronicles 28:20; John 14:1',
 'grace': 'Ephesians 2:8-9; Hebrews 4:16; John 1:16; Romans 3:23-24; Titus 2:11-12; 2 Corinthians 8:9; Romans 11:6; Titus 3:5; 1 Corinthians 15:10; Romans 5:8; James 4:6; Ephesians 1:7; 2 Corinthians 9:8; Romans 5:20-21; Psalm 84:11; 2 Timothy 1:9',
 'forgiveness': '1 John 1:9; Psalm 103:11-12; Isaiah 1:18; Micah 7:18-19; Ephesians 4:32; Colossians 3:13; Psalm 32:1-2; Romans 8:1; Isaiah 43:25; Acts 3:19; Psalm 130:3-4; Luke 6:37; Psalm 51:17; Joel 2:13; Colossians 2:13-14; Matthew 6:14; Isaiah 53:5',
 'gospel': 'John 3:16-17; Romans 6:23; Romans 10:9; John 14:6; 1 Corinthians 15:3-4; 2 Corinthians 5:21; Romans 1:16; Acts 4:12; John 11:25-26; John 5:24; 1 Peter 2:24; 2 Corinthians 5:17; John 1:12; Luke 19:10; 1 Timothy 1:15; 1 Peter 3:18; Revelation 3:20; John 10:10-11; John 8:12; Philippians 2:8-11; Mark 10:45',
 'wisdom': 'James 1:5; Proverbs 1:7; Psalm 119:105; Proverbs 4:23; Proverbs 15:1; Micah 6:8; Proverbs 16:3; Romans 12:2; Psalm 90:12; Proverbs 27:17; James 1:19-20; Proverbs 18:10; Proverbs 11:2; 2 Timothy 3:16-17; Psalm 1:1-3; Colossians 3:16; Ephesians 5:15-16; Proverbs 16:9; Ecclesiastes 12:13; Matthew 7:24-25; Philippians 4:8; Joshua 1:8; Proverbs 12:25; Hebrews 4:12; Proverbs 19:21; James 3:17; Psalm 119:11; Isaiah 40:8',
 'comfort': 'Psalm 34:18; 2 Corinthians 1:3-4; Matthew 5:4; Psalm 23:4; Psalm 147:3; Isaiah 66:13; Psalm 30:5; Psalm 55:22; Deuteronomy 33:27; John 14:18; Isaiah 49:15-16; Nahum 1:7; Psalm 91:1-2; Romans 8:26; Romans 8:28; Psalm 139:7-10; Isaiah 46:4; Psalm 56:8; Hebrews 4:15',
 'praise': 'Psalm 150:6; Psalm 100:1-3; Psalm 19:1; Psalm 95:1-2; Revelation 4:11; Psalm 103:1-2; Psalm 34:1-3; Isaiah 6:3; Psalm 145:3; Hebrews 13:15; Psalm 8:3-4; Psalm 96:1-3; Romans 11:33; Psalm 63:1; Exodus 15:11; Psalm 27:4; Isaiah 25:1; Jude 1:24-25; Romans 11:36; Psalm 139:13-14; Isaiah 12:5; Psalm 29:2',
 'gratitude': '1 Thessalonians 5:16-18; Psalm 107:1; Psalm 118:24; Colossians 3:17; James 1:17; Psalm 100:4-5; 2 Corinthians 9:15; Philippians 4:11-12; Psalm 126:3; 1 Corinthians 15:57; Psalm 136:1; Ephesians 5:20; Psalm 9:1; 1 Timothy 6:6-7; Colossians 2:6-7; Psalm 16:5-6; Psalm 92:1-2',
}

# (theme, passage). Shown with no title of our own: only the Bible's words and the reference.
BIBLE_PRAYERS = [
 ('faith', 'Matthew 6:9-13'),
 ('forgiveness', 'Psalm 51:10-12'),
 ('love', 'Ephesians 3:16-19'),
 ('forgiveness', 'Psalm 139:23-24'),
 ('wisdom', 'Psalm 19:14'),
 ('wisdom', 'Psalm 25:4-5'),
 ('love', 'Philippians 1:9-11'),
 ('faith', 'Habakkuk 3:17-18'),
 ('praise', '1 Chronicles 29:11-13'),
 ('gratitude', 'Psalm 90:14'),
 ('peace', 'Hebrews 13:20-21'),
 ('faith', 'Psalm 86:11-12'),
 ('strength', 'Colossians 1:9-12'),
 ('comfort', 'Psalm 61:1-3'),
 ('praise', 'Luke 1:46-50'),
 ('forgiveness', 'Psalm 130:1-4'),
 ('gospel', 'Luke 18:13-14'),
 ('hope', 'Psalm 71:17-18'),
]

HYMNS = [
 ('Amazing grace', 'Amazing Grace', 'John Newton, 1779', 'grace'), ('A mighty fortress', 'A Mighty Fortress Is Our God', 'Martin Luther, tr. Frederick Hedge', 'strength'),
 ('Rock of Ages', 'Rock of Ages', 'Augustus Toplady, 1776', 'forgiveness'), ('When I survey', 'When I Survey the Wondrous Cross', 'Isaac Watts, 1707', 'gospel'),
 ('Holy, Holy, Holy, Lord God Almighty', 'Holy, Holy, Holy', 'Reginald Heber, 1826', 'praise'), ('When peace, like', 'It Is Well with My Soul', 'Horatio Spafford, 1873', 'peace'),
 ('Come, thou fount', 'Come, Thou Fount of Every Blessing', 'Robert Robinson, 1758', 'gratitude'), ('O for a thousand', 'O for a Thousand Tongues to Sing', 'Charles Wesley, 1739', 'praise'),
 ('Just as I am', 'Just as I Am', 'Charlotte Elliott, 1835', 'grace'), ('What a friend', 'What a Friend We Have in Jesus', 'Joseph Scriven, 1855', 'comfort'),
 ('Abide with me', 'Abide with Me', 'Henry Francis Lyte, 1847', 'comfort'), ('Jesus paid it all', 'Jesus Paid It All', 'Elvina Hall, 1865', 'forgiveness'),
 ('My hope is built', 'My Hope Is Built on Nothing Less', 'Edward Mote, 1834', 'hope'), ('I need thee every', 'I Need Thee Every Hour', 'Annie Hawks, 1872', 'faith'),
 ('Take my life', 'Take My Life, and Let It Be', 'Frances Havergal, 1874', 'love'), ('Crown him', 'Crown Him with Many Crowns', 'Matthew Bridges and Godfrey Thring', 'praise'),
 ('Alas! and did', 'Alas! and Did My Savior Bleed', 'Isaac Watts, 1707', 'gospel'), ('Joy to the world', 'Joy to the World', 'Isaac Watts, 1719', 'praise'),
 ('Hark! the herald', 'Hark! The Herald Angels Sing', 'Charles Wesley, 1739', 'gospel'), ('There is a fountain', 'There Is a Fountain', 'William Cowper, 1772', 'forgiveness'),
 ('How firm', 'How Firm a Foundation', '“K” in Rippon’s Selection, 1787', 'courage'), ('A debtor to mercy', 'A Debtor to Mercy Alone', 'Augustus Toplady, 1771', 'grace'),
]
HYMNS = [h for h in HYMNS if 'Bridges' not in h[2]]  # Bridges became Roman Catholic; left out at the owner's request

KEYWORDS = {
 'hope': 'hope heaven glory promise eternal', 'peace': 'peace rest quiet calm still', 'faith': 'faith believe trust unbelief',
 'love': 'love loved beloved affection', 'strength': 'strength strong power mighty weak', 'courage': 'fear courage bold brave battle',
 'grace': 'grace mercy free unmerited', 'forgiveness': 'sin sins pardon forgive forgiven repentance guilt', 'gospel': 'cross blood saviour salvation redeemed died',
 'wisdom': 'wisdom word scripture learn truth path', 'comfort': 'sorrow comfort trouble affliction trial tears', 'praise': 'praise sing worship glorify majesty',
 'gratitude': 'thank thanks thankful bless blessings gratitude',
}

def theme_of(text):
    words = re.findall(r'[a-z]+', text.lower())
    n = len(words) or 1
    base = {k: BASE.get(k, 1) for k in KEYWORDS}
    return max(KEYWORDS, key=lambda k: sum(w in KEYWORDS[k].split() for w in words) / n / base[k])

def curl(s):
    s = s.replace('--', '—')
    s = re.sub(r'(^|[\s(—])"', r'\1“', s, flags=re.M).replace('"', '”')
    return re.sub(r"(^|[\s(—“])'", r'\1‘', s, flags=re.M).replace("'", '’')

def slug(s): return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')

def save(name, rows):
    (OUT / name).write_text('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in rows) + '\n]\n', encoding='utf-8')
    print(name, len(rows))

BASE = {}
total = re.findall(r'[a-z]+', ' '.join(d['text'] for d in devos).lower())
BASE = {k: sum(w in v.split() for w in total) / len(total) for k, v in KEYWORDS.items()}

verses, seen = [], set()
for theme, refs in VERSES.items():
    for ref in refs.split('; '):
        assert ref not in seen, ref
        seen.add(ref)
        verses.append({'id': 'v-' + slug(ref), 'theme': theme, 'text': passage(ref), 'ref': ref, 'source': 'Berean Standard Bible'})
save('verses.json', verses)

prayers = [{'id': 'p-' + slug(r), 'theme': t, 'text': passage(r), 'ref': r, 'source': 'Berean Standard Bible'} for t, r in BIBLE_PRAYERS]
save('bible_prayers.json', prayers)

rows = []
for start, title, by, theme in HYMNS:
    h = next(x for x in hymns if x['title'].lower().startswith(start.lower()))
    text = re.sub(r'\n\n(?!\n)', '\n', h['lyrics']) if '\n\n\n' in h['lyrics'] else h['lyrics']
    stanzas = [re.sub(r'\n+', '\n', s).strip() for s in re.split(r'\n{2,}', text) if s.strip()]
    rows.append({'id': 'h-' + slug(title), 'theme': theme, 'title': title, 'stanzas': [curl(s) for s in stanzas], 'source': by})
save('hymns.json', rows)

# A devotional is kept only if two separate transcriptions of the reading agree. Its opening verse is shown only if it is word for word
# in the King James Bible at the reference given (Spurgeon often shortened or reworded it). Otherwise only the reference is shown.
SPELLING = {'forever': 'for ever', 'today': 'to day', 'tonight': 'to night', 'tomorrow': 'to morrow', 'ever living': 'everliving', 'fulfillment': 'fulfilment',
            'fullness': 'fulness', 'melchisedek': 'melchizedek', 'aye': 'ay', 'defenselessness': 'defencelessness', 'show': 'shew', 'any thing': 'anything', 'hill side': 'hillside',
            'tenour': 'tenor', 'merchandize': 'merchandise', 'favorites': 'favourites', 'fulfill': 'fulfil', 'succor': 'succour', 'enquire': 'inquire', 'paralyzed': 'paralysed',
            'aggrandisement': 'aggrandizement', 'idolators': 'idolaters', 'goldbeater': 'gold beater', 'harpstrings': 'harp strings', 'heartsearching': 'heart searching', 'bloodwashed': 'blood washed',
            'unskillfully': 'unskilfully', 'syrophenicia': 'syrophoenicia', 'benoni': 'ben oni'}
CHECKED = {('december-1', 'morning')}  # the second transcription has a typing error here: 'soul' for 'soil'
def words(s):
    s = ' '.join(re.findall(r'[a-z0-9]+', re.sub(r"['’‘]", '', s.lower())))
    for a, b in SPELLING.items(): s = re.sub(rf'\b{a}\b', b, s)
    return s

KJV = {}
for b in json.load(open(sys.argv[4], encoding='utf-8'))['books']:
    name = re.sub(r'^(I{1,3}) ', lambda m: f'{len(m[1])} ', b['name']).replace('Revelation of John', 'Revelation')
    for c in b['chapters']:
        for v in c['verses']: KJV[name, c['chapter'], v['verse']] = v['text']
MONTHS = 'january february march april may june july august september october november december'.split()
SECOND = {}
for x in json.load(open(sys.argv[5], encoding='utf-8')):
    for x in x if isinstance(x, list) else [x]:
        if x: SECOND[MONTHS[x['month'] - 1] + f"-{x['day']}", x['time']] = SECOND.get((MONTHS[x['month'] - 1] + f"-{x['day']}", x['time']), '') + ' ' + x['body']

def verse_ok(d):
    m = re.fullmatch(r'(.+?) (?:(\d+):)?(\d+)(?:[-,] ?(\d+))?', d['scripture'].strip())
    if not m: return False
    book, ch, a, z = {'Psalm': 'Psalms'}.get(m[1], m[1]), int(m[2] or 1), int(m[3]), int(m[4] or m[3])
    return words(d['verse']) in words(' '.join(KJV.get((book, ch, n), '') for n in range(a, z + 1)))

def text_ok(d):
    a = words(d['text']).split()
    b = words(SECOND.get((d['date'], 'am' if d['period'] == 'morning' else 'pm'), '')).split()
    ops = [o for o in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes() if o[0] != 'equal']
    return '[' not in d['text'] and all(o[0] == 'insert' and o[1] in (0, len(a)) for o in ops)  # only the heading may be extra

for d in devos:  # two readings in the file have their verse in the text and a page link where the reference belongs
    if d['scripture'].startswith('['): d['verse'], d['scripture'], d['text'] = re.fullmatch(r'"(.+?)"\n\n(.+? \d+:\d+)\n\n(.+)', d['text'], re.S).groups()

wrong_verse = [d for d in devos if not verse_ok(d)]
wrong_text = [d for d in devos if not text_ok(d) and (d['date'], d['period']) not in CHECKED]
print(len(wrong_verse), 'shown without the verse,', len(wrong_text), 'left out for the text')
devos = [d for d in devos if d not in wrong_text]
assert len({d['date'] for d in devos}) == 366, 'a day has no reading'
save('devotionals.json', [{'id': f"d-{d['date']}-{d['period']}", 'theme': theme_of(d['text']), 'date': d['date'], 'period': d['period'],
    'quote': '' if d in wrong_verse else curl(d['verse']), 'ref': d['scripture'], 'text': curl(d['text']), 'source': 'Charles Spurgeon'} for d in devos])

# The Proverbs chapter for each day of the month.
save('proverbs.json', [{'id': f'proverb-{n}', 'theme': 'wisdom', 'day': n, 'ref': f'Proverbs {n}', 'source': 'Berean Standard Bible',
    'verses': [passage(f'Proverbs {n}:{v}') for v in range(1, 40) if ('Proverbs', n, v) in BIBLE]} for n in range(1, 32)])
