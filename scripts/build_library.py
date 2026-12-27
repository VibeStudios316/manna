"""Builds data/library.json (passages from public domain books, plus short sourced quotes)
and data/author_prayers.json (prayers from public domain books).

Usage: python3 -I scripts/build_library.py DIR
  DIR holds one Project Gutenberg text per book, as DIR/<id>/<id>*.txt (github.com/GITenberg).
"""
import glob, json, pathlib, re, sys

OUT = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'library.json'
SRC = sys.argv[1]

# (Gutenberg id, author, book, [(theme, how the paragraph starts)])
BOOKS = [
 ('38162', 'J.C. Ryle', 'Practical Religion, 1878', [
  ('faith', 'How can we expect to be saved by an'), ('gospel', 'Come to Him, confessing that you are weary'),
  ('grace', 'They are led to Christ. They are led to the Bible'), ('love', 'Such a heart is deeply sensible'), ('strength', 'Now, how can we account for the difference')]),
 ('33015', 'D.L. Moody', 'The Overcoming Life', [
  ('peace', 'It says in another place, "Casting'), ('strength', 'It is folly for any man to attempt'), ('forgiveness', '"If we confess our sins'),
  ('wisdom', "My dear friends, isn't it humiliating"), ('courage', 'If you wish to be brought into the clear light')]),
 ('29296', 'Andrew Murray', 'The Ministry of Intercession, 1898', [
  ('hope', 'If at first you do not feel any special'), ('peace', 'The nearness of God gives rest'),
  ('strength', 'In your ignorance and feebleness'), ('faith', 'Without the Holy Spirit no man can call')]),
 ('25891', 'George Müller', 'Answers to Prayer', [
  ('faith', '"Yea, however weak our faith'), ('gratitude', '"Truly I prefer by far'), ('wisdom', 'I seek at the beginning to get my heart'), ('peace', '"God is pleased continually to vary')]),
 ('23438', 'Hudson Taylor', 'A Ribband of Blue', [
  ('courage', 'And the LORD GOD is a Shield'), ('praise', '"The LORD GOD is a Sun."'), ('comfort', 'III. How blessed it is'), ('hope', "May we not well say that if Job's"), ('grace', 'Sweet are his promises'),
  ('faith', 'We conclude, therefore, that Job'), ('wisdom', 'The child of GOD has no need'), ('comfort', 'Oftentimes shall we be helped'), ('strength', 'We need to put on the whole armor'),
  ('courage', 'If we have come to Him, with what blessedness')]),
 ('26744', 'Hudson Taylor', 'A Retrospect', [
  ('comfort', 'NOT infrequently our GOD brings'), ('gratitude', 'Many seem to think that I am very poor'), ('faith', 'Thus GOD encouraged me'), ('wisdom', 'In the study of that Divine Word'),
  ('courage', 'Praise GOD, the number is increasing')]),
 ('26172', 'Hudson Taylor', 'Union and Communion', [
  ('love', 'There is no change in His love'), ('praise', 'Wonderful thought! that God'), ('grace', 'It is in His presence and through'), ('strength', 'The consecration of all to our MASTER')]),
 ('26384', 'Hudson Taylor', 'Separation and Service', [
  ('love', "It was one of the objects of our SAVIOUR'S mission"), ('hope', 'And yet they were the richest tribe')]),
 ('57109', 'Hudson Taylor', 'Unfailing Springs', [
  ('hope', '"SHALL NEVER THIRST." What a promise!'), ('peace', 'There is something very delightful in the truth')]),
 ('34632', 'Jonathan Edwards', 'Selected Sermons', [
  ('gospel', 'They have an excellent and glorious Saviour'), ('grace', 'The grace of God in bestowing this gift'), ('praise', "Let the main thing that we prize in God's house")]),
 ('60669', 'Charles Spurgeon', 'Around the Wicket Gate, 1889', [
  ('hope', 'But one moans, "What if I come'), ('gospel', 'Most true is the gospel'), ('forgiveness', 'The remedy for your sins and mine'), ('faith', 'At one time I might have needed evidence'), ('grace', '"But must we not believe on him?"')]),
 ('131', 'John Bunyan', 'The Pilgrim’s Progress, 1678', [('forgiveness', None)]),
]

BCP = ('29622', 'The Book of Common Prayer', 'Church of England', [
  ('peace', 'O God, who art the author of peace'), ('strength', 'O Lord our heavenly Father, Almighty and everlasting God, who hast safely'),
  ('peace', 'O God, from whom all holy desires'), ('comfort', 'Lighten our darkness'), ('forgiveness', 'O God, whose nature and property'),
  ('gratitude', 'Almighty God, Father of all mercies'), ('hope', 'Almighty God, give us grace that we may cast away'), ('wisdom', 'Blessed Lord, who hast caused all holy Scriptures'),
  ('peace', 'Almighty and everlasting God, who dost govern'), ('strength', 'O God, who knowest us to be set in the midst'), ('love', 'O Lord, who hast taught us that all our doings'),
  ('forgiveness', 'Almighty and everlasting God, who hatest nothing'), ('strength', 'Almighty God, who seest that we have no power'), ('gospel', 'Almighty and everlasting God, who, of thy tender love'),
  ('gospel', 'Almighty Father, who hast given thine only Son'), ('hope', 'O almighty God, who alone canst order'), ('wisdom', 'O Lord, from whom all good things do come'),
  ('grace', 'O God, the strength of all them'), ('faith', 'O God, the protector of all that trust'), ('love', 'O God, who hast prepared for them that love thee'),
  ('love', 'Lord of all power and might, who art'), ('grace', 'O God, who declarest thy almighty power'), ('grace', 'Almighty and everlasting God, who art always more ready'),
  ('faith', 'Almighty and everlasting God, give unto us the increase'), ('courage', 'Lord, we beseech thee, grant thy people grace to withstand'), ('wisdom', 'O God, forasmuch as without thee'),
  ('forgiveness', 'Grant, we beseech thee, merciful Lord'), ('faith', 'Almighty and ever-living God, who for the more confirmation'), ('gospel', 'O almighty God, whom truly to know'),
  ('praise', 'Almighty God, unto whom all hearts be open')])
HABERMANN = ('34994', 'John Habermann', 'Morning and Evening Prayers', [
  ('faith', 'O my dear Lord Jesus, illumine me today'), ('comfort', 'Lord God, Heavenly Father! Thou art a faithful God'), ('gratitude', 'Gracious Father, who feedest and nourishest')])
LUTHER = ('1670', 'Martin Luther', 'The Small Catechism', [
  ('peace', r'My Heavenly Father, I thank You, through Jesus Christ, Your beloved Son, that You have protected me.*?over me\. Amen'),
  ('gratitude', r'Lord God, Heavenly Father, bless us and these gifts.*?our Lord\. Amen')])

# Short quotations only: these authors' books are still under copyright.
QUOTES = json.load(open(pathlib.Path(__file__).with_name('quotes.json'), encoding='utf-8'))

def load(book):
    files = sorted(glob.glob(f'{SRC}/{book}/*.txt'), key=lambda f: '-8' not in f)
    raw = open(files[0], 'rb').read()
    try: return raw.decode('utf-8')
    except UnicodeDecodeError: return raw.decode('latin-1')

def curl(s):
    s = re.sub(r'\s+', ' ', s).replace('_', '').replace('--', '—').strip()
    s = re.sub(r'(^|[\s(—])"', r'\1“', s).replace('"', '”')
    s = s.replace("'Twas", '’Twas')
    return re.sub(r"(^|[\s(—“])'", r'\1‘', s).replace("'", '’')

def paragraphs(text):
    return [re.sub(r'\s+', ' ', p).strip().replace('_', '') for p in re.split(r'\r?\n\s*\r?\n', text)]

rows = []
for book, author, title, picks in BOOKS:
    text = load(book)
    paras = [re.sub(r'\s+', ' ', p).strip() for p in re.split(r'\r?\n\s*\r?\n', text)]
    for i, (theme, start) in enumerate(picks):
        if start:
            p = next((p for p in paras if p.startswith(start)), None)
            assert p, (book, start)
        else:
            flat = re.sub(r'\s+', ' ', re.sub(r'\{\d+\}|\[[^\]]*\]', '', text))
            p = re.search(r'So I saw in my dream, that just as Christian came up.*?sent the waters down his cheeks\.', flat)[0]
        p = curl(re.sub(r'^I+\. ', '', p))
        if p.count('“') > p.count('”') or p.count('”') > p.count('“'): p = p.strip('“”')
        for name in ('GOD', 'CHRIST', 'JESUS', 'SHEPHERD', 'BISHOP', 'OVERSEER', 'FATHER', 'HOLY', 'SPIRIT', 'SAVIOUR', 'MASTER'):
            p = re.sub(rf'\b{name}\b', name.capitalize(), p)
        p = re.sub(r'(God|Christ|Father|Saviour)’S', r'\1’s', p)
        p = re.sub(r'\b(HE HIMSELF|HEAVENLY|HIM)\b', lambda m: m[0].title(), re.sub(r'^NOT\b', 'Not', p))
        rows.append({'id': f'l-{book}-{i}', 'kind': 'passage', 'theme': theme, 'text': p, 'source': author, 'ref': title})
for i, q in enumerate(QUOTES):
    rows.append({'id': 'q-' + re.sub(r'[^a-z0-9]+', '-', (q['source'] + ' ' + q['text'][:36]).lower()).strip('-'), 'kind': 'quote', **q})
def save(path, rows):
    path.write_text('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in rows) + '\n]\n', encoding='utf-8')
    print(path.name, len(rows))
save(OUT, rows)

rows = []
for book, author, title, picks in (BCP, HABERMANN, LUTHER):
    paras = paragraphs(load(book))
    for i, (theme, start) in enumerate(picks):
        if author == 'Martin Luther': p = re.search(start, ' '.join(paras))[0]
        else: p = next(p for p in paras if p.startswith(start))
        p = re.sub(r'Amen\.?$', 'Amen.', curl(p)).replace('under standing', 'understanding')  # a scanning slip in the ebook
        rows.append({'id': f'a-{book}-{i}', 'theme': theme, 'text': p, 'source': author, 'ref': title})
save(OUT.with_name('author_prayers.json'), rows)
