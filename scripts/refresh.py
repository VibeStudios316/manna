"""Refreshes data/shorts.json, data/videos.json, data/free_music.json and data/podcasts.json. Runs every day on GitHub (see .github/workflows/refresh.yml).

Videos come from the list in videos.txt, checked with YouTube's public oEmbed service.
Shorts come from the Shorts page of each channel in SHORTS. YouTube does not give their length there, so the app checks
it before a Short comes into view, and passes over any that is not 15 to 60 seconds long (see measure in app.js).
Songs without ads come from the list in free_music.txt, checked with archive.org.
New author passages come from next_passages.json, which build_more.py fills.
Podcasts come from the shows' own RSS feeds. If a source cannot be read, its previous entries are kept.
"""
import concurrent.futures as cf, datetime, email.utils, html, json, pathlib, re, sys, urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from fitting import OUT, fits, fits_short
from titles import cased, tidy

HERE = pathlib.Path(__file__).resolve().parent
DATA = HERE.parent / 'data'

# Protestant ministries and artists whose own channels may appear in the feed.
CHANNELS = {'Desiring God', 'The Gospel Coalition', 'Gospel in Life', 'Grace to You', 'Ligonier Ministries', 'Truth For Life',
            'Truth for Life', 'Alistair Begg', 'Billy Graham Evangelistic Association', 'BibleProject', 'Living Waters', 'Crossway', 'Paul David Tripp',
            'CSLewisDoodle', 'CityAlight', 'Shane & Shane', 'The Worship Initiative', 'Keith & Kristyn Getty', 'KeithandKristyn Getty', 'Getty Music', 'Shane and Shane', 'Sovereign Grace Music',
            'C. S. Lewis Institute', 'SovereignGraceMusic', 'Founders Ministries', 'Voddie Baucham Ministries',
            'Gavin Ortlund', 'Sean McDowell', 'THE BEAT by Allen Parr', 'Daily Disciple', 'Spoken Gospel', 'Got Questions Ministries', 'Union Theology', 'Stand to Reason',
            'Every Woman a Theologian', 'The Village Church - Flower Mound',
            'Chip Ingram', 'HarperChristian Resources', 'Focus on the Family', 'wheatoncollege', 'NavPress', 'LaityLodge', 'Fuller Seminary',
            'Regent College (Vancouver, BC)', 'Vision Video', 'OMF International', 'Tim Timmons'}
# Channels for scripts/music.txt only. NAMES gives the artist where the channel is called something else.
MUSIC = {'Alan Jackson - Topic', 'Alison Krauss - Topic', 'Andrae Crouch - Topic', 'Andrew Peterson - Topic', 'Audio Adrenaline - Topic', 'Big Daddy Weave',
         'Billy Blue Records', 'Brooklyn Tabernacle Choir - Topic', 'Caroline Cobb', 'Casting Crowns', 'Celtic Worship', 'David Im', 'Ellie Holcomb',
         'Flame - Topic', 'Humble Beast', 'Jon Foreman', 'Josh Garrels - Topic', 'Josh Snodgrass', 'Kaleb Brasee', 'Keith & Kristyn Getty - Topic',
         'Keith Green - Topic', 'Mahalia Jackson - Topic', 'Malaco Gospel', 'Natalie Grant', 'Netherlands Bach Society', 'Oxford Choral Recordings',
         'Page CXVI', 'Pat Barrett', 'Poor Bishop Hooper', 'Reach Records', 'Reawaken Hymns', 'Relient K', 'Rend Co. Kids', 'Rich Mullins - Topic',
         'Richard Smallwood - Topic', 'Robert Shaw - Topic', 'Sandra McCracken - Topic', 'Scripture Lullabies', 'Seeds Kids Worship', 'Shai Linne - Topic',
         'Shane & Shane - Topic', 'Skillet', 'Slugs & Bugs', 'St. Olaf College', 'Switchfoot', 'Taryn Harbridge', 'Tenebrae Choir',
         'The Choir of Trinity College Cambridge', 'The Clark Sisters - Topic', 'The Collingsworth Family', 'The Corner Room', 'The Worship Initiative - Topic',
         'Thousand Foot Krutch', 'for KING + COUNTRY', 'We Are Messengers', 'Jon Reddick', 'Peter Burton', 'ELEVATION RHYTHM', 'Lauren Daigle', 'MercyMe',
         'Micah Tyler', 'Cochren & Co.', 'Forrest Frank', 'Phil Wickham', 'CeCe Winans', 'Elevation Worship',
         'Norton Hall Band - Topic', 'Fernando Ortega - Topic', 'Anthem Lights'}
NAMES = {'United States Air Force Singing Sergeants - Topic': 'U.S. Air Force Band Singing Sergeants', 'USAF The Singing Sergeants - Topic': 'U.S. Air Force Band Singing Sergeants',
         'The United States Air Force Band': 'U.S. Air Force Band', 'US Navy Band Sea Chanters Chorus - Topic': 'U.S. Navy Band Sea Chanters', 'United States Navy Band': 'U.S. Navy Band',
         'wheatoncollege': 'Wheaton College', 'LaityLodge': 'Laity Lodge', 'Regent College (Vancouver, BC)': 'Regent College',
         'mercymeVEVO': 'MercyMe', 'TimTimmonsVEVO': 'Tim Timmons', 'Tim Timmons': 'Tim Timmons', 'JeremyCampVEVO': 'Jeremy Camp', 'MatthewWestVEVO': 'Matthew West', 'SCChapmanVEVO': 'Steven Curtis Chapman',
         'GaitherVEVO': 'Gaither Music', 'carrieunderwoodVEVO': 'Carrie Underwood', 'zachwilliamsVEVO': 'Zach Williams', 'MattRedmanVEVO': 'Matt Redman', 'ChrisTomlinVEVO': 'Chris Tomlin',
         'PhilWickhamVEVO': 'Phil Wickham', 'PassionVEVO': 'Passion', 'AndrewPetersonVEVO': 'Andrew Peterson', 'ChrisRiceVEVO': 'Chris Rice',
         'KingsKVEVO': 'Kings Kaleidoscope', 'TheSelahVideos': 'Selah', 'CeCeWinansVEVO': 'CeCe Winans', 'EdwinHawkinsVEVO': 'The Edwin Hawkins Singers',
         'ErnieHaase': 'Ernie Haase & Signature Sound', 'JoeyRoryVEVO': 'Joey + Rory', 'HulveyVEVO': 'Hulvey', 'REDVEVO': 'Red', 'ThirdDayVEVO': 'Third Day',
         'RoyalChoralSoc': 'Royal Choral Society', 'apollosfirebaroque': "Apollo's Fire", 'YancynotNancy': 'Yancy',
         'SovereignGraceMusic': 'Sovereign Grace Music', 'KingsCollegeChoir': "King's College Choir", 'AnneWilsonVEVO': 'Anne Wilson', 'BrandonLakeVEVO': 'Brandon Lake',
         'TobyMacVEVO': 'TobyMac', 'JamieMacDonaldVEVO': 'Jamie MacDonald', 'JosiahQueenVEVO': 'Josiah Queen', 'LeannaCrawfordVEVO': 'Leanna Crawford',
         'MeganWoodsVEVO': 'Megan Woods', 'BenFullerVEVO': 'Ben Fuller', 'CAINVEVO': 'CAIN', 'taurenwellsVEVO': 'Tauren Wells', 'LOST & FOUND': 'Lost & Found',
         'Jervis Campbell': 'Andrew Ripp & Jervis Campbell', 'Hymns of Grace': 'Grace Community Church'}
SHOWS = [('Ask Pastor John', 'https://feed.desiringgod.org/ask-pastor-john.rss', 'wisdom'),
         ('Renewing Your Mind', 'https://renewingyourmind.ligonier.org/rss', 'faith'),  # the old feed, feeds.ligonier.org, stopped in 2024 and names this one
         ('Things Unseen with Sinclair Ferguson', 'https://thingsunseen.libsyn.com/rss', 'comfort'),
         ('Truth For Life with Alistair Begg', 'https://feeds.feedburner.com/TruthForLife', 'gospel'),
         ('Living on the Edge with Chip Ingram', 'https://media.rss.com/livingontheedge-daily/feed.xml', 'strength')]
PER_SHOW = 20
# Channel address on YouTube -> name shown in the app, and the topic used when a title does not suggest one.
SHORTS = {'desiringGod': ('Desiring God', 'faith'), 'ligonier': ('Ligonier Ministries', 'faith'), 'gospelinlife': ('Gospel in Life', 'gospel'),
          'thegospelcoalition': ('The Gospel Coalition', 'wisdom'), 'gracetoyou': ('Grace to You', 'wisdom'), 'truthforlife1': ('Alistair Begg', 'gospel'),
          'billygraham': ('Billy Graham Evangelistic Association', 'hope'), 'bibleproject': ('BibleProject', 'wisdom'),
          'PaulDavidTripp': ('Paul David Tripp', 'grace'), 'CSLewisInstitute': ('C. S. Lewis Institute', 'wisdom'),
          'shaneandshanemusic': ('Shane and Shane', 'praise'), 'sovereigngracemusic': ('Sovereign Grace Music', 'praise'),
          'theworshipinitiative': ('The Worship Initiative', 'praise'),
          'TruthUnites': ('Gavin Ortlund', 'faith'), 'SeanMcDowell': ('Sean McDowell', 'faith'), 'thebeatagp': ('Allen Parr', 'wisdom'),
          'dailydisciple': ('Daily Disciple', 'faith'), 'spokengospel': ('Spoken Gospel', 'gospel'), 'gotquestions': ('Got Questions', 'wisdom'),
          'uniontheology': ('Union Theology', 'grace'), 'STRvideos': ('Stand to Reason', 'faith'),
          'everywomanatheologian': ('Every Woman a Theologian', 'wisdom'), 'thevillagechurch': ('The Village Church', 'grace'),
          'LivingontheEdgewithChipIngram': ('Chip Ingram', 'strength'), 'timtimmons': ('Tim Timmons', 'hope')}
PER_CHANNEL = 60
SEASON = re.compile(r'\b(christmas|advent|easter|good friday|new year|halloween)\b', re.I)  # not at the front all year
POPULAR = 20  # of those, a channel's most watched
# Announcements, adverts and event clips.
PROMO = re.compile('|'.join([
    r"\b(double your|your gift|year-end|donat\w+|small group leader)\b",
    r"\b(out now|available|officially out|tickets?|coming (soon|october)|this friday|join us|invite you to join|with us!|pre-?order|sign up|start class|full (video|episode))\b",
    r"\b(apps?|download|dropbox|podcast series|podcast$|audiobook|listen to the sessions|live video|find out how|see what happened|free (online|resources|book)|reading plan)\b",
    r"\b(behind the scenes|bts|in the studio|meet the|event|tour|conference|weekend|highlights|gathered|declaration|proclaimed|lifted high|labor day|thanksgiving)\b",
    r"\b(help (cover|equip|make)|donat\w*|milestone|global (reach|community)|in \d+ languages|flip the script|got a group|join a conversation|with your group|daily devo\w*|happy easter|prepare him room|heard about god)\b",
    r"^sermon:|\d{1,2}/\d{1,2}\b|^(january|february|march|april|may|june|july|august|september|october|november|december) \d"]), re.I)

def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'feed-refresh/1.0'})
    return urllib.request.urlopen(req, timeout=30).read()

def old(name):
    try: return json.loads((DATA / name).read_text(encoding='utf-8'))
    except (OSError, ValueError): return []

def save(name, rows):
    (DATA / name).write_text('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in rows) + '\n]\n', encoding='utf-8')

def video(line):
    line, _, given = (x.strip() for x in line.partition('|'))  # in music.txt a title may follow
    kind, theme, shape, vid = line.split() if len(line.split()) == 4 else ('music', line.split()[1], 'wide', line.split()[2])
    try: info = json.loads(get(f'https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v={vid}'))
    except urllib.error.HTTPError as e: return vid, None, f'HTTP {e.code}'   # 401: embedding off, 404: gone
    except OSError as e: return vid, 'keep', str(e)
    name = info['author_name']
    if not fits(info['title']): return vid, None, 'not fitting: ' + info['title']
    if name not in CHANNELS and not (kind == 'music' and (name in MUSIC or name in NAMES)): return vid, None, f'channel {name!r}'
    row = {'id': 'y-' + vid, 'kind': kind, 'theme': theme, 'video': vid, 'title': re.sub(r'\s*#\w+', '', info['title']).strip(), 'source': NAMES.get(name, name.replace('KeithandKristyn', 'Keith & Kristyn').removesuffix(' - Topic'))}
    if kind == 'music': row |= {'genre': line.split()[0].split(','), 'title': given or tidy(info['title'], row['source'])}
    if shape == 'tall': row['tall'] = True
    return vid, row, 'ok'

def videos():
    lines = [l for name in ('videos.txt', 'music.txt') for l in (HERE / name).read_text().splitlines() if l.strip() and l[0] != '#']
    before, rows = {r['video']: r for r in old('videos.json')}, []
    with cf.ThreadPoolExecutor(6) as pool:
        for vid, row, note in pool.map(video, lines):
            if row == 'keep': row = before.get(vid)
            if row: rows.append(row)
            if note != 'ok': print('video', vid, note)
    save('videos.json', rows)
    print(len(rows), 'videos of', len(lines))

# Songs without ads, from archive.org. What is known about a recording does not change, so each is looked up once.
# The licences a recording without ads may have. No NonCommercial or NoDerivatives ones: the app may earn money one day.
FREE = re.compile(r'publicdomain/(mark|zero)/1\.0|licenses/publicdomain|licenses/by(-sa)?/\d\.\d(/\w\w)?')
# Copies of US military recordings whose archive.org page has no licence and often another song's name.
# Works of the US government are in the public domain, so these get that licence and a link to the band's own page.
BANDS = {'U.S. Air Force Band Singing Sergeants': 'https://www.music.af.mil/Multimedia/Music/Public-Domain-Music/',
         'U.S. Air Force Band': 'https://www.music.af.mil/Multimedia/Music/Public-Domain-Music/',
         'U.S. Marine Band': 'https://www.marineband.marines.mil/Audio-Resources/'}

def free_music():
    known, pages, rows = {r['id']: r for r in old('free_music.json') if 'year' in r or 'licence' in r}, {}, []
    for line in (HERE / 'free_music.txt').read_text().splitlines():
        if not line.strip() or line[0] == '#': continue
        name, genre, theme, artist, *title = [x.strip() for x in line.split('|')]
        name, _, part = name.partition('/')
        key = 'm-' + name + ('-' + re.sub(r'\W+', '-', part.lower()).strip('-') if part else '')
        row = known.get(key)
        if not row:
            if name not in pages:
                try: pages[name] = json.loads(get('https://archive.org/metadata/' + name))
                except (OSError, ValueError) as e: print('song', key, e); continue
            about = pages[name].get('metadata', {})
            files = [f for f in pages[name].get('files', []) if f['name'].lower().endswith('.mp3') and (f['name'].split('/')[-1].startswith(part) if part.isdigit() else part in f['name'])]
            free, year = about.get('licenseurl', '').split('creativecommons.org/')[-1].strip('/'), int((about.get('date') or '0')[:4])
            jukebox, band = name.startswith('loc-jukebox'), name.startswith('parso-') and title and BANDS.get(artist)
            if band: free = 'publicdomain/mark/1.0'
            if not files or not FREE.fullmatch(free) or jukebox and not 0 < year < 1926: print('song', key, 'left out:', free, year); continue
            best = next((f for f in files if f.get('source') == 'original'), files[0])
            row = {'id': key, 'kind': 'music', 'title': about['title'].strip(), 'audio': f"https://archive.org/download/{name}/{urllib.parse.quote(best['name'])}",
                   'seconds': seconds(best['length']) or round(float(best['length'])), 'link': band or 'https://archive.org/details/' + name}
            row |= {'year': year, 'from': 'https://www.loc.gov/item/' + about['external-identifier']} if jukebox else {'licence': free}
        rows.append(row | {'theme': theme, 'source': artist, 'genre': genre.split(','), 'title': title[0] if title else cased(row['title'])})
    save('free_music.json', rows)
    print(len(rows), 'songs without ads')

def seconds(s):
    n = 0
    for part in (s or '').strip().split(':'):
        if not part.isdigit(): return 0
        n = n * 60 + int(part)
    return n

ITUNES = '{http://www.itunes.com/dtds/podcast-1.0.dtd}'
def show(name, url, theme):
    rows = []
    for it in ET.fromstring(get(url)).iter('item'):
        enc, title = it.find('enclosure'), html.unescape((it.findtext('title') or '').strip())
        about = ' '.join(it.findtext(k) or '' for k in ('description', ITUNES + 'summary', ITUNES + 'subtitle', ITUNES + 'keywords'))
        if enc is None or not title or not fits(title, about) or (it.findtext(ITUNES + 'explicit') or '').strip().lower() in ('yes', 'true', 'explicit'): continue
        audio = enc.get('url', '').replace('http://', 'https://', 1)
        if not audio.startswith('https://'): continue
        key = re.sub(r'[^A-Za-z0-9]+', '-', it.findtext('guid') or audio)[-60:].strip('-')
        date = email.utils.parsedate_to_datetime(it.findtext('pubDate')).date().isoformat() if it.findtext('pubDate') else ''
        link = (it.findtext('link') or '').strip().replace('http://', 'https://', 1)
        rows.append({'id': 'c-' + key, 'theme': theme, 'title': title, 'source': name, 'audio': audio, 'date': date,
                     'seconds': seconds(it.findtext(ITUNES + 'duration')), **({'link': link} if link.startswith('https://') else {})})
    return sorted(rows, key=lambda r: r['date'], reverse=True)

# 'Who Is Jesus? (Part 2 of 6)' belongs to the series 'who is jesus'. seriesOf in app.js does the same.
PART = re.compile(r'^(.+?)[\s,(:–—-]+(?:Part|Pt\.?)\s+(\d+)\b', re.I)
def series(row):
    m = PART.match(row['title'])
    return m and (row['source'], re.sub(r'\W+', ' ', m[1].lower()).strip())

def podcasts():
    before, rows, parts = old('podcasts.json'), [], []
    for name, url, theme in SHOWS:
        try: new = show(name, url, theme)
        except Exception as e: new = []; print('podcast', name, repr(e))
        parts += [r for r in new[PER_SHOW:] if series(r)]
        new = new[:PER_SHOW]
        rows += new or [r for r in before if r['source'] == name and fits(r['title'])]
        print(len(new), 'new episodes:', name)
    rows += json.loads((HERE / 'sermons.json').read_text(encoding='utf-8'))  # sermon series without a podcast feed
    save('podcasts.json', rows)
    # Episodes that left the feed, so that a link someone shared keeps working.
    # And the other parts of every series in it, which the shows' own feeds hold for longer than Manna shows them.
    here, gone = {r['id'] for r in rows}, {r['id']: r for r in old('older_podcasts.json') + before if fits(r['title'])}
    known = {series(r) for r in [*rows, *gone.values()]}
    gone |= {r['id']: r for r in parts if series(r) in known}
    save('older_podcasts.json', sorted((r for k, r in gone.items() if k not in here), key=lambda r: r['date'])[-3000:])

THEMES = [(t, re.compile(rf'\b({w})', re.I)) for t, w in [
    ('gratitude', 'thank|grateful'), ('forgiveness', 'forgiv|mercy|merciful|repent|sin\\b|sins\\b|guilt|restored'),
    ('comfort', 'suffer|grief|griev|comfort|weak|hospital|lost|death|dying|struggl|sorrow|valley|storm|overwhelm'),
    ('peace', 'peace|anxi|worry|rest\\b|calm|still'), ('courage', 'courage|fear|afraid|bold|stand'), ('strength', 'strength|strong|power|endure'),
    ('hope', 'hope|heaven|resurrect|waiting|wait\\b|future|christmas|advent|emmanuel|immanuel'), ('love', 'love|beloved'), ('grace', 'grace|undeserv'),
    ('praise', 'prais|sing|song|worship|joy|glory|rejoice|magnif'), ('gospel', 'gospel|cross\\b|saved?\\b|salvation|incarnat|justif|savior|jesus|christ\\b'),
    ('faith', 'faith|believ|trust|pray|doubt'), ('wisdom', 'wis|bible|scripture|theolog|commandment|why|how|what|should')]]

def shorts_page(handle):
    """The newest Shorts of a channel and its most watched ones: two times { video: (title, views) }."""
    def read(address):
        found = {}
        for m in re.finditer(r'"accessibilityText":"((?:[^"\\]|\\.)*?), ([\d.,]+) ?(thousand|million)? ?views? - play Short".{0,3000}?"videoId":"([\w-]{11})"', address):
            whole = json.loads(f'"{m[1]}"')
            title = re.sub(r'\s*#\w[\w ]*$|\s*#\w+|\s*\|\s*(#?shorts?)?\s*$', '', whole, flags=re.I).strip()
            views = round(float(m[2].replace(',', '')) * {'thousand': 1e3, 'million': 1e6}.get(m[3], 1))
            if title and fits(whole) and fits_short(title) and 's-' + m[4] not in OUT and not PROMO.search(title): found.setdefault(m[4], (title, views))
        return found
    page = get(f'https://www.youtube.com/@{handle}/shorts').decode('utf-8', 'replace')
    channel = re.search(r'"externalId":"UC([\w-]{22})"', page)
    try: top = read(get('https://www.youtube.com/playlist?list=UUPS' + channel[1]).decode('utf-8', 'replace')) if channel else {}  # YouTube's own list
    except OSError as e: top = {}; print('popular shorts', handle, repr(e))
    return read(page), top

def liked(row):
    """Likes and length, from the page of the Short itself. Both stay out if YouTube does not tell."""
    try: page = get('https://www.youtube.com/watch?v=' + row['video']).decode('utf-8', 'replace')
    except OSError: return
    likes, long = re.search(r'like this video along with ([\d,]+) other', page), re.search(r'"lengthSeconds":"(\d+)"', page)
    if likes: row['likes'] = int(likes[1].replace(',', ''))
    if long: row['long'] = int(long[1])

def clean(v):
    """Whether YouTube calls a video safe for families, and its description names no subject for adults."""
    try: page = get('https://www.youtube.com/watch?v=' + v).decode('utf-8', 'replace')
    except OSError: return True   # YouTube does not always answer. The title has been checked already.
    about = re.search(r'"shortDescription":"((?:[^"\\]|\\.)*)"', page)
    return '"isFamilySafe":false' not in page and fits('', json.loads(f'"{about[1]}"') if about else '')

def humor(before):
    """The funny Shorts in humor.txt. One that YouTube no longer shows in other apps leaves; when it does not answer, all stay."""
    lines = [[x.strip() for x in l.split('|', 3)] for l in (HERE / 'humor.txt').read_text(encoding='utf-8').splitlines() if l.strip() and l[0] != '#']
    def gone(v):
        try: get(f'https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/shorts/{v}'); return False
        except urllib.error.HTTPError as e: return e.code in (400, 401, 403, 404)
        except OSError: return False
    with cf.ThreadPoolExecutor(4) as pool: lost = list(pool.map(gone, [l[0] for l in lines]))
    if sum(lost) > len(lost) / 2: lost = [False] * len(lost)  # YouTube refuses everything today
    had = {r['video']: r for r in before}
    return [{'id': 's-' + v, 'theme': 'humor', 'video': v, 'title': title, 'source': who, 'tall': True, 'views': int(views)} | {k: had[v][k] for k in ('likes', 'long') if k in had.get(v, {})}
            for (v, who, views, title), out in zip(lines, lost) if not out and fits_short(title)]

def shorts():
    before, rows = old('shorts.json'), []
    for handle, (name, theme) in SHORTS.items():
        kept = [r for r in before if r['source'] == name and fits_short(r['title']) and r['id'] not in OUT]
        try: newest, top = shorts_page(handle)
        except OSError as e: newest = top = {}; print('shorts', name, repr(e))
        views = {v: n for v, (_, n) in [*newest.items(), *top.items()]}
        top = {v: t for v, (t, _) in top.items() if not SEASON.search(t)}
        found = {**dict([*top.items()][:POPULAR]), **{v: t for v, (t, _) in newest.items()}}
        have = {r['video'] for r in kept}
        new = [v for v in found if v not in have]
        def playable(v):
            try: return json.loads(get(f'https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/shorts/{v}'))['author_name'] in CHANNELS and clean(v)
            except (OSError, ValueError): return False   # not allowed in other apps, gone, or checked again tomorrow
        with cf.ThreadPoolExecutor(4) as pool: ok = [v for v, good in zip(new, pool.map(playable, new)) if good]
        add = [{'id': 's-' + v, 'theme': next((t for t, w in THEMES if w.search(found[v])), theme), 'video': v, 'title': found[v], 'source': name, 'tall': True} for v in ok]
        mine = add + kept
        for r in mine: r['views'] = views.get(r['video'], r.get('views', 0))
        first = [r for r in mine if r['video'] in [*top][:POPULAR]]
        rows += first + [r for r in mine if r not in first][:PER_CHANNEL - len(first)]
        print(f'{name}: {len(found)} suitable Shorts on the page, {len(add)} new')
    rows += humor(before)
    # YouTube tells the likes only one by one, so they are looked up for the most watched, and again on Sundays.
    best = sorted(rows, key=lambda r: -r['views'])[:200]
    with cf.ThreadPoolExecutor(6) as pool: list(pool.map(liked, [r for r in best if 'likes' not in r or datetime.date.today().weekday() == 6]))
    print(sum('likes' in r for r in best), 'of the', len(best), 'most watched Shorts have their likes')
    save('shorts.json', rows)

def passages():
    """Three times a week, the next author passage in line goes into the app."""
    line = HERE / 'next_passages.json'
    waiting = json.loads(line.read_text(encoding='utf-8'))
    if datetime.date.today().weekday() in (0, 2, 4) and waiting:
        save('passages.json', old('passages.json') + waiting[:1])
        save('../scripts/next_passages.json', waiting[1:])
    print(len(waiting), 'author passages in line')

shorts(); videos(); free_music(); podcasts(); passages()
