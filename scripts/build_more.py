"""Builds data/gospel.json, data/old_soul.json, data/passages.json and scripts/next_passages.json.

Usage: python3 -I scripts/build_more.py DIR [--restart]
  DIR/unspoken   github.com/standardebooks/george-macdonald_unspoken-sermons
  DIR/oldsoul.txt, gleanings.txt, wondrous.txt, cross.txt, wicket.txt   Project Gutenberg 1953, 42657, 33520, 62001, 60669
  DIR/chambers.txt   Biblical Psychology, 1914, from archive.org/details/biblicalpsycholo00cham (public domain in the USA)
  DIR/wsc.json   Westminster Shorter Catechism, github.com/olneyhymn/westminster-daily

Every passage is copied from its book: PASSAGES gives only where it starts and ends, and the build stops if a book does not hold it.
refresh.py moves passages from next_passages.json into the app through the week. --restart puts them all back in line.
"""
import glob, html, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = pathlib.Path(sys.argv[1])
bible = {}
for line in (ROOT / 'data/bible.txt').read_text(encoding='utf-8').splitlines():
    ref, text = line.split('\t'); bible[ref] = re.sub(r'\s+', ' ', text).strip()

def curl(s):
    s = re.sub(r'\s+', ' ', s).replace('_', '').replace('--', '—').strip()
    s = re.sub(r'(^|[\s(—])"', r'\1“', s).replace('"', '”')
    s = re.sub(r"(^|[\s(—“])'", r'\1‘', s).replace("'", '’')
    return re.sub(r'‘([Tt])(is|was|ill)\b', r'’\1\2', s)

def read(name):
    raw = (SRC / name).read_bytes()
    try: text = raw.decode('utf-8')
    except UnicodeDecodeError: text = raw.decode('latin-1')
    if name == 'chambers.txt':  # a scan: join the words that were split at line ends
        text = re.sub(r'-\s*\n\s*', '', html.unescape(text[text.index('<pre>'):]))
    return curl(text)

def sermons():
    text = ''
    for f in sorted(glob.glob(str(SRC / 'unspoken/src/epub/text/chapter-*.xhtml'))):
        t = re.sub(r'<a [^>]*noteref[^>]*>.*?</a>', '', pathlib.Path(f).read_text(encoding='utf-8'))
        text += ' '.join(re.sub('<[^>]+>', '', p) for p in re.findall(r'<p>(.*?)</p>', t, re.S)) + ' '
    return re.sub(r'\s+', ' ', html.unescape(text).replace('\u2060', ''))

BOOKS = {
    'mac': ('George MacDonald', 'Unspoken Sermons', sermons()),
    'cham': ('Oswald Chambers', 'Biblical Psychology, 1914', read('chambers.txt')),
    'glean': ('Charles Spurgeon', 'Gleanings Among the Sheaves', read('gleanings.txt')),
    'moody': ('D.L. Moody', 'Wondrous Love', read('wondrous.txt')),
    'cross': ('J.C. Ryle', 'The Cross', read('cross.txt')),
    'wicket': ('Charles Spurgeon', 'Around the Wicket Gate, 1889', read('wicket.txt')),
}
def cut(book, start, end):
    author, title, text = BOOKS[book]
    start, end = curl(start), curl(end)
    a = text.find(start)
    assert a >= 0, f'{title} does not have: {start}'
    b = text.find(end, a)
    assert b >= 0 and b - a < 700, f'{title}: no end {end!r} after {start!r}'
    return {'text': text[a:b + len(end)], 'source': author, 'ref': title}

# (book, theme, starts with, ends with), in the order they reach the app. The first LIVE are there from the start.
LIVE = 33
PASSAGES = [
    ('mac', 'comfort', 'Troubled soul, thou art not bound to feel', 'whether thou feelest or not.'),
    ('cham', 'peace', 'What a rest there is when the love of God', 'God is love, not loving, but love;'),
    ('glean', 'strength', 'The way to grow strong in Christ', 'strength of God.'),
    ('mac', 'love', 'Love is the deepest depth', 'at the root of all his being.'),
    ('cham', 'faith', 'Prayer is definite talk to God', 'I get answers back.'),
    ('mac', 'faith', 'Trust in God. Obey the word', 'and be worthy of it.'),
    ('cross', 'gospel', 'Draw near to the Lord Jesus with boldness', 'full of love towards you.'),
    ('glean', 'hope', 'Do not give up those prayers', 'worth waiting for.'),
    ('mac', 'wisdom', 'The one use of the Bible', 'his God and our God.'),
    ('cham', 'love', 'The surest sign that God has done a work of grace', 'every other love of my life.'),
    ('moody', 'faith', 'Our God never dies', 'if we put our faith in Him.'),
    ('mac', 'praise', 'To be right with God is to be right with the universe', 'which he will not have in his kingdom.'),
    ('cham', 'courage', 'True liberty only exists when', 'the yoke of the Lord Jesus Christ.”'),
    ('glean', 'comfort', 'There is one place where change cannot put its finger', 'that name is Love.'),
    ('mac', 'faith', 'Every need of God, lifting up the heart', 'inspirer of all other prayer.'),
    ('glean', 'faith', 'Be much in prayer.', 'most healthful and strengthening.'),
    ('mac', 'love', 'To do as God does, is to receive God', 'is to receive the Father.'),
    ('cham', 'comfort', 'One of the greatest disciplines in spiritual life', 'walking in the light of the Lord.'),
    ('cross', 'love', 'I look at the cross of Christ. I see in it not the cause', 'but have eternal life.'),
    ('mac', 'forgiveness', 'God does destroy sin; he is always', 'destroying sin in me.'),
    ('glean', 'peace', 'Would you be free from doubts?', 'very scarce and rare things.'),
    ('cham', 'gospel', 'The salvation of Jesus Christ is the removal', 'planting in of the saint.'),
    ('mac', 'hope', 'The love of God is the perfecting of every love.', 'eternal remembrance.'),
    ('moody', 'gospel', 'Any faith that brings me to Christ', 'look to Christ.'),
    ('cham', 'wisdom', 'Character is the whole trend', 'here and there.'),
    ('mac', 'faith', 'Do you count it a great faith', 'worthy of reproach.'),
    ('glean', 'wisdom', 'Trials teach us what we are;', 'on to the surface.'),
    ('mac', 'grace', 'The law comes to make us long', 'for God is Love.'),
    ('cham', 'strength', 'Holiness is not only what God gives me', 'God has given me.'),
    ('glean', 'gospel', 'We can learn nothing of the gospel', 'only be learned by the heart.'),
    ('mac', 'love', 'Every tempest is but an assault', 'siege of love.'),
    ('mac', 'comfort', 'God is all ours. Even that in God', 'understand is ours.'),
    ('cham', 'forgiveness', 'No wonder the Book of God says', 'patient with one another!'),
    # In line for the weeks ahead.
    ('glean', 'love', 'There is nothing which makes one love Christ', 'yet he loves us!'),
    ('cham', 'love', 'You cannot appeal to saints on the line of self-interest', 'interests of Christ.'),
    ('mac', 'wisdom', 'Correctest notions without obedience', 'which alone is salvation.'),
    ('glean', 'hope', 'The best moment of a Christian’s life', 'sing to all eternity.'),
    ('cham', 'faith', 'The first effort of the soul, with its new disposition', 'effort of faith.'),
    ('cross', 'faith', 'Be thankful if you have grace', 'any work of your own.'),
    ('glean', 'comfort', 'As the nurse tenderly watches over her child', 'pity poor sinners.'),
    ('mac', 'praise', 'The God and Father of Jesus Christ could never possibly', 'to his own!'),
    ('cham', 'wisdom', 'Is the thing that is claiming my attention', 'sanctified me for?'),
    ('glean', 'peace', 'Besides, better men than you have had to wait.', 'wait on!'),
    ('mac', 'love', 'For no one loves because he sees why', 'because he loves.'),
    ('moody', 'faith', 'Is not God worthy of our confidence?', 'if you cannot trust Him.'),
    ('mac', 'faith', 'If he is not taught of God in that which he hopes for', 'else than he prays for.'),
    ('cham', 'praise', 'The restoration of a man by our Lord', 'shows itself in actions.'),
    ('glean', 'love', 'One hour with Christ is worth', 'bliss of heaven.'),
    ('mac', 'wisdom', 'If God sees that heart corroded with the rust of cares', 'sees things as they are.'),
    ('glean', 'faith', 'Little faith will get very great mercies', 'great faith still greater.'),
    ('cham', 'courage', 'Purity is something that has been tested', 'has overcome'),
    ('mac', 'grace', 'God will never let a man off with any fault.', 'true as his son Jesus Christ is true.'),
    ('glean', 'grace', 'If thou feelest thy need of a Saviour', 'Christ made thee weep.'),
    ('cham', 'strength', 'Our Lord distinctly showed His disciples', 'barter the natural life for it;'),
    ('moody', 'gospel', 'It is not to have faith in this church or that church', 'right hand of God.'),
    ('glean', 'courage', 'I will take up my cross, and follow Him', 'for His name’s sake.'),
    ('mac', 'praise', 'Because of that eternal love which has no beginning', 'must have the Son.'),
    ('cham', 'faith', 'There are possibilities below the threshold', 'much too big for themselves.'),
    ('glean', 'wisdom', 'High places, and God’s praise, do seldom agree', 'much grace.'),
    ('mac', 'forgiveness', 'Forgiveness, as I have said, is not love merely', 'towards our neighbour.'),
    ('glean', 'praise', 'Give us Christ always, Christ ever.', 'elements of harmony.'),
    ('glean', 'love', 'Christ, when He blesses, blesses not in word only', 'surely give.'),
    ('cross', 'grace', 'How can we love sin when we remember', 'crucified Lord.'),
    ('glean', 'strength', 'If you would be holy, you must live close to Jesus.', 'Good works spring only thence.'),
    ('cham', 'praise', 'The first wonderful thing done by the new life', 'manifestations become easier.'),
    ('mac', 'faith', 'You see, in praying for another we pray for ourselves', 'needs of our love;'),
    ('glean', 'love', 'Go not abroad, ye hungry wishes of my soul', 'empty and undesirable.'),
]
rows = []   # nothing is added to a passage; one cut mid-sentence is marked with three dots
for book, theme, start, end in PASSAGES:
    p = cut(book, start, end)
    if p['text'][-1] not in '.!?”': p['text'] = p['text'].rstrip(';, ') + ' …'
    if p['text'][0].islower(): p['text'] = '… ' + p['text']
    rows.append({'id': 'p-' + re.sub(r'[^a-z0-9]+', '-', f'{book} {start[:40]}'.lower()).strip('-'), 'theme': theme, **p})
assert len({r['id'] for r in rows}) == len(rows)

# The Diary of an Old Soul: one verse for each day of the year.
MONTHS = 'JANUARY FEBRUARY MARCH APRIL MAY JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER'.split()
raw = (SRC / 'oldsoul.txt').read_text(encoding='latin-1')
raw = raw[raw.index('THE DIARY OF AN OLD SOUL.\r\n' if 'SOUL.\r\n' in raw else 'THE DIARY OF AN OLD SOUL.\n'):raw.index('End of the Project')]
days, month = [], None
for part in re.split(r'\n\s*(?=(?:\d+\.|[A-Z]+\.?)\s*\n)', raw.replace('\r', '')):
    head, _, body = part.strip().partition('\n')
    if head.rstrip('.') in MONTHS: month = head.rstrip('.').title()
    elif re.fullmatch(r'\d+\.', head) and month:
        lines = [l.strip() for l in body.strip().splitlines() if l.strip()]
        days.append({'id': f'o-{month.lower()}-{head[:-1]}', 'date': f'{MONTHS.index(month.upper()) + 1}-{head[:-1]}', 'theme': 'faith',
                     'text': '\n'.join(curl(l) for l in lines), 'source': 'George MacDonald', 'ref': f'The Diary of an Old Soul, {month} {head[:-1]}', 'poem': True})

# ---------- the Gospel section, in order ----------
def verse(ref):
    book, chapter, a, b = re.fullmatch(r'(.+) (\d+):(\d+)(?:-(\d+))?', ref).groups()
    return {'type': 'verse', 'text': ' '.join(bible[f'{book} {chapter}:{n}'] for n in range(int(a), int(b or a) + 1)), 'ref': ref, 'source': 'Berean Standard Bible'}
catechism = json.loads((SRC / 'wsc.json').read_text(encoding='utf-8'))
def question(n):
    plain = lambda s: curl(re.sub(r'\s+([.,;])', r'\1', html.unescape(re.sub('<sup.*?</sup>|<[^>]+>', '', s))))
    q = catechism[str(n)]
    return {'type': 'question', 'title': plain(q['question']), 'text': plain(q['answer']), 'source': 'The Westminster Shorter Catechism', 'ref': f'Question {n}'}
def quote(book, start, end): return {'type': 'quote', **cut(book, start, end)}
def vincent(text, page): return {'type': 'quote', 'text': text, 'source': 'Milton Vincent', 'ref': f'A Gospel Primer for Christians, page {page}'}
def links(*rows): return {'type': 'links', 'links': [dict(zip(('name', 'by', 'url'), r)) for r in rows], 'text': '', 'source': '', 'ref': ''}

PATH = [
    ('What is the gospel?', [verse('1 Corinthians 15:3-4'), verse('John 3:16'), {'type': 'use', 'use': 'y-JaFRMaqHAdY'}]),
    ('Who God is', [verse('Revelation 4:11'), verse('Exodus 34:6')]),
    ('Our sin', [verse('Romans 3:23'), question(14), verse('Isaiah 53:6'), verse('Romans 6:23')]),
    ('What Jesus did', [verse('Romans 5:8'), verse('1 Peter 3:18'), quote('cross', 'I look at the cross of Christ. I see in it not the cause', 'but have eternal life.'), verse('2 Corinthians 5:21'), verse('Romans 4:25'), verse('John 14:6'),
        vincent('But wonder of wonders, so great to behold,\nMy God chose to save me with method so bold', 76)]),
    ('A free gift', [verse('Ephesians 2:8-9'), verse('Titus 3:5'), quote('wicket', 'The remedy for your sins and mine', 'for us to bear.')]),
    ('How to become a Christian', [verse('Acts 16:30-31'), verse('Mark 1:15'), question(87), question(86), verse('Romans 10:9-10'), quote('wicket', 'There is a wretched tendency among men', 'in the Lord Jesus for himself.'),
        verse('John 1:12'), verse('John 6:37'), quote('wicket', 'But one moans, "What if I come', 'begun to cast them out.'), verse('Romans 10:13')]),
    ('Coming to God in prayer', [verse('Luke 18:13'), verse('Psalm 51:10-12')]),
    ('Talk with someone', [links(('Live chat', 'Billy Graham Evangelistic Association', 'https://bgea.echoglobal.org/chat/Peace_with_God'),
        ('Ask a question', 'Billy Graham Evangelistic Association', 'https://peacewithgod.net/i-have-a-question/'),
        ('24/7 Prayer Line', 'Billy Graham Evangelistic Association', 'https://billygraham.org/billy-graham-24-7-prayer-line'),
        ('Church directory', 'The Gospel Coalition', 'https://www.thegospelcoalition.org/churches/'))]),
    ('Can I be sure?', [verse('1 John 5:13'), verse('John 5:24'), verse('Romans 8:38-39')]),
    ('A new life', [verse('2 Corinthians 5:17'), vincent('He shattered sin’s chains which had held me before,\nAnd thus made me free not to sin any more', 81), verse('1 Peter 2:2'), verse('Acts 2:42'),
        vincent('God did not give us His gospel just so we could embrace it and be converted.', 5)]),
    ('Keep going', [links(('The Gospel of John', 'Read it here, from chapter 1', '#John'),
        ('4 Steps to Peace With God', 'Billy Graham Evangelistic Association', 'https://peacewithgod.net/steps'),
        ('Quest for Joy: Six Biblical Truths', 'John Piper', 'https://www.desiringgod.org/articles/quest-for-joy-six-biblical-truths'),
        ('The Gospel, a free teaching collection', 'Ligonier Ministries', 'https://learn.ligonier.org/collections/the-gospel'))]),
    ('Books', [links(
        ('Around the Wicket Gate, free book', 'Charles Spurgeon', 'https://www.gutenberg.org/ebooks/60669'),
        ('A Gospel Primer for Christians, to buy', 'Milton Vincent', 'https://www.christianbook.com/gospel-primer-christians-learning-glories-love/milton-vincent/9781885904676/pd/904670'))]),
]
gospel = [{'id': f"g-{re.sub(r'[^a-z0-9]+', '-', (part + ' ' + (c.get('ref') or c.get('use') or 'links') + ' ' + c.get('text', '')[:16]).lower()).strip('-')}", 'theme': 'gospel', 'part': part, **c} for part, cards in PATH for c in cards]
assert len({g['id'] for g in gospel}) == len(gospel)

def save(path, rows):
    path.write_text('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in rows) + '\n]\n', encoding='utf-8')
    print(path.name, len(rows))
save(ROOT / 'data/gospel.json', gospel)
save(ROOT / 'data/old_soul.json', days)
live = ROOT / 'data/passages.json'
have = set() if '--restart' in sys.argv or not live.exists() else {r['id'] for r in json.loads(live.read_text(encoding='utf-8'))}
first = {r['id'] for r in rows[:LIVE]} | have
save(live, [r for r in rows if r['id'] in first])
save(ROOT / 'scripts/next_passages.json', [r for r in rows if r['id'] not in first])
