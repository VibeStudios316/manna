"""Builds data/gospel.json, data/old_soul.json, data/passages.json and scripts/next_passages.json.

Usage: python3 -I scripts/build_more.py DIR [--restart]
  DIR/unspoken   github.com/standardebooks/george-macdonald_unspoken-sermons
  DIR/oldsoul.txt, gleanings.txt, wondrous.txt, cross.txt, wicket.txt   Project Gutenberg 1953, 42657, 33520, 62001, 60669
  DIR/chambers.txt   Biblical Psychology, 1914, from archive.org/details/biblicalpsycholo00cham (public domain in the USA)
  DIR/ten   for the authors on desiringgod.org/interviews/ten-authors-for-your-soul: ThML books from ccel.org (Owen, Edwards, Ryle's Holiness),
            53527-0.txt from Project Gutenberg (Charnock), part-1.xhtml and part-2.xhtml from Standard Ebooks (The Pilgrim's Progress)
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

def ccel(name):
    text = read(f'ten/{name}.xml')
    text = re.sub(r'<(note|h\d|index|added|scripCom)\b.*?</\1>', '', text[text.index('<ThML.body'):], flags=re.S)
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', text)))

def charnock():  # without its footnote numbers and page numbers
    text = re.sub(r' ?\{[ab]\d+\}|\[\d+\]', '', read('ten/53527-0.txt'))
    return text.replace('\u2011', '-')

def pilgrim():  # songs keep their lines
    text = ''.join((SRC / f'ten/part-{n}.xhtml').read_text(encoding='utf-8') for n in (1, 2))
    text = re.sub(r'<a [^>]*noteref[^>]*>.*?</a>', '', text)
    text = re.sub(r'\s+', ' ', text).replace('<br/>', '\n')
    return re.sub(r' *\n *', '\n', re.sub(r' +', ' ', html.unescape(re.sub(r'<[^>]+>', '', text)).replace('\u2060', '')))

BOOKS = {
    'mort': ('John Owen', 'The Mortification of Sin, 1656', ccel('owen-mort')),
    'comm': ('John Owen', 'Communion with God, 1657', ccel('owen-communion')),
    'glory': ('John Owen', 'The Glory of Christ, 1684', ccel('owen-glory')),
    'aff': ('Jonathan Edwards', 'Religious Affections, 1746', ccel('edwards-affections')),
    'pilgrims': ('Jonathan Edwards', 'The True Christian’s Life a Journey Towards Heaven, 1733', ccel('edwards-works2')),
    'pardon': ('Jonathan Edwards', 'Great Guilt No Obstacle to the Pardon of the Returning Sinner', ccel('edwards-works2')),
    'enfield': ('Jonathan Edwards', 'Sinners in the Hands of an Angry God, 1741', ccel('edwards-works2')),
    'char': ('Stephen Charnock', 'The Existence and Attributes of God, 1682', charnock()),
    'pil': ('John Bunyan', 'The Pilgrim’s Progress', pilgrim()),
    'holi': ('J.C. Ryle', 'Holiness', ccel('ryle-holiness')),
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
LIVE = 43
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
    ('mort', 'strength', 'Do you mortify; do you make it your daily work', 'it will be killing you.'),
    ('char', 'comfort', 'Our evils can never be so great to oppress us', 'light out of our darkness.'),
    ('pilgrims', 'praise', 'God is the highest good of the reasonable creature', 'God is the ocean.'),
    ('holi', 'strength', 'Would you be holy? Then Christ is the manna', 'more and more every day.'),
    ('pil', 'faith', 'What a fool, quoth he, am I', 'any lock in Doubting Castle.'),
    ('comm', 'love', 'Though we change every day', 'it had long since ceased.'),
    ('char', 'praise', 'We must not only have a loud voice', 'a receiving heart;'),
    ('aff', 'wisdom', 'As on the one hand, there must be light', 'they will affect the heart.'),
    ('holi', 'courage', 'A religion that costs nothing is worth nothing!', 'without a crown.'),
    ('pil', 'courage', 'Who would true valour see', 'To be a pilgrim.'),
    # In line for the weeks ahead.
    ('comm', 'comfort', 'Few can carry up their hearts', 'serene and quiet.'),
    ('glean', 'love', 'There is nothing which makes one love Christ', 'yet he loves us!'),
    ('char', 'faith', 'Who is better than God?', 'unworthy of his infinite majesty.'),
    ('cham', 'love', 'You cannot appeal to saints on the line of self-interest', 'interests of Christ.'),
    ('pil', 'peace', 'He that is down needs fear no fall;', 'Is best from age to age.'),
    ('mac', 'wisdom', 'Correctest notions without obedience', 'which alone is salvation.'),
    ('holi', 'wisdom', 'Holiness is the habit of being of one mind', 'the most holy man.'),
    ('glean', 'hope', 'The best moment of a Christian’s life', 'sing to all eternity.'),
    ('pardon', 'forgiveness', 'The greatness of divine grace appears very much', 'grace did much more abound.”'),
    ('cham', 'faith', 'The first effort of the soul, with its new disposition', 'effort of faith.'),
    ('mort', 'faith', 'Set faith at work on Christ', 'dead at thy feet.'),
    ('cross', 'faith', 'Be thankful if you have grace', 'any work of your own.'),
    ('char', 'praise', 'The works of creation are the footsteps', 'by the prints of his feet.'),
    ('glean', 'comfort', 'As the nurse tenderly watches over her child', 'pity poor sinners.'),
    ('pil', 'hope', 'I see myself now at the end of my journey', 'I delight myself.'),
    ('mac', 'praise', 'The God and Father of Jesus Christ could never possibly', 'to his own!'),
    ('holi', 'comfort', 'When days of darkness come upon us', 'meant to make me grow.”'),
    ('cham', 'wisdom', 'Is the thing that is claiming my attention', 'sanctified me for?'),
    ('aff', 'hope', 'It is grace that is the seed of glory', 'the earnest of the future inheritance.'),
    ('glean', 'peace', 'Besides, better men than you have had to wait.', 'wait on!'),
    ('glory', 'peace', 'One real view of the glory of Christ', 'this transcendent glory?'),
    ('mac', 'love', 'For no one loves because he sees why', 'because he loves.'),
    ('char', 'courage', 'The omnipresence of God is a comfort in all violent temptations.', 'his own holy purposes'),
    ('moody', 'faith', 'Is not God worthy of our confidence?', 'if you cannot trust Him.'),
    ('pil', 'grace', 'This is Christ, who continually, with the oil', 'prove gracious still.'),
    ('mac', 'faith', 'If he is not taught of God in that which he hopes for', 'else than he prays for.'),
    ('holi', 'gospel', 'Away with the thought!', 'Come just as you are.'),
    ('cham', 'praise', 'The restoration of a man by our Lord', 'shows itself in actions.'),
    ('comm', 'grace', 'Not only when we have done no good', 'himself is infinitely good.'),
    ('glean', 'love', 'One hour with Christ is worth', 'bliss of heaven.'),
    ('enfield', 'gospel', 'now you have an extraordinary opportunity', 'loud voice to poor sinners;'),
    ('mac', 'wisdom', 'If God sees that heart corroded with the rust of cares', 'sees things as they are.'),
    ('char', 'hope', 'The comforts of this world are as candles', 'to a perfect day.'),
    ('glean', 'faith', 'Little faith will get very great mercies', 'great faith still greater.'),
    ('mort', 'strength', 'A man may easier see without eyes', 'one sin without the Spirit.'),
    ('cham', 'courage', 'Purity is something that has been tested', 'has overcome'),
    ('glory', 'hope', 'No man shall ever behold the glory of Christ', 'faith for sight.'),
    ('mac', 'grace', 'God will never let a man off with any fault.', 'true as his son Jesus Christ is true.'),
    ('char', 'faith', 'Prayer is not to administer knowledge to God', 'perfection of the Divine nature.'),
    ('glean', 'grace', 'If thou feelest thy need of a Saviour', 'Christ made thee weep.'),
    ('aff', 'strength', 'True religion is evermore a powerful thing', 'original seat of it.'),
    ('cham', 'strength', 'Our Lord distinctly showed His disciples', 'barter the natural life for it;'),
    ('comm', 'gospel', '“Come with your burdens;', 'thy soul delivered.”'),
    ('moody', 'gospel', 'It is not to have faith in this church or that church', 'right hand of God.'),
    ('holi', 'faith', 'we must begin with Christ.', 'mercy and grace.'),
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

# ---------- the Gospel page and its cards, in order ----------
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
    ('What is the gospel?', [{'type': 'quote', 'source': 'John Piper', 'ref': 'The Gospel in 6 Minutes, Desiring God',  # one sentence, credited; the article is under copyright
        'text': 'The gospel is the news that Jesus Christ, the Righteous One, died for our sins and rose again, eternally triumphant over all his enemies, so that there is now no condemnation for those who believe, but only everlasting joy.'}, verse('1 Corinthians 15:3-4'), verse('John 3:16'), {'type': 'use', 'use': 'y-JaFRMaqHAdY'}]),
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
        ('The Gospel in 6 Minutes', 'John Piper', 'https://www.desiringgod.org/articles/the-gospel-in-6-minutes'),
        ('Quest for Joy: Six Biblical Truths', 'John Piper', 'https://www.desiringgod.org/articles/quest-for-joy-six-biblical-truths'),
        ('The Gospel, a free teaching collection', 'Ligonier Ministries', 'https://learn.ligonier.org/collections/the-gospel'))]),
    ('Books', [links(
        ('Around the Wicket Gate, free book', 'Charles Spurgeon', 'https://www.gutenberg.org/ebooks/60669'),
        ('A Gospel Primer for Christians, to buy', 'Milton Vincent', 'https://www.christianbook.com/gospel-primer-christians-learning-glories-love/milton-vincent/9781885904676/pd/904670'))]),
]
gospel = [{'id': f"g-{re.sub(r'[^a-z0-9]+', '-', (part + ' ' + (c.get('ref') or c.get('use') or 'links') + ' ' + c.get('text', '')[:16]).lower()).strip('-')}", 'theme': 'gospel', 'part': part, **c} for part, cards in PATH for c in cards]
assert len({g['id'] for g in gospel}) == len(gospel)
# The Gospel page shows these. All of them also come up as cards in the feed.
ON_PAGE = {'The Gospel in 6 Minutes, Desiring God', '1 Corinthians 15:3-4', 'Romans 3:23', 'Romans 6:23', 'Romans 5:8', '2 Corinthians 5:21', 'Ephesians 2:8-9',
           'Romans 10:9-10', 'John 6:37', '2 Corinthians 5:17', 'A Gospel Primer for Christians, page 5'}
for g in gospel:
    if g['type'] == 'links' or g.get('ref') in ON_PAGE: g['page'] = True
assert sum(g.get('page', False) for g in gospel) == len(ON_PAGE) + 3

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
