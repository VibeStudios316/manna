"""Refreshes data/shorts.json, data/videos.json, data/free_music.json and data/podcasts.json. Runs every day on GitHub (see .github/workflows/refresh.yml).

Videos come from the list in videos.txt, checked with YouTube's public oEmbed service.
Shorts come from the Shorts page of each channel in SHORTS. YouTube does not give their length there, so the app checks
it before a Short comes into view, and passes over any that is not 15 to 60 seconds long (see measure in app.js).
Songs without ads come from the list in free_music.txt, checked with archive.org.
New author passages come from next_passages.json, which build_more.py fills, and new short quotes from next_quotes.json.
Podcasts come from the shows' own RSS feeds. If a source cannot be read, its previous entries are kept.
"""
import concurrent.futures as cf, datetime, email.utils, html, json, pathlib, re, sys, urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from fitting import OUT, fits, fits_short
from titles import cased, neat, tidy

HERE = pathlib.Path(__file__).resolve().parent
DATA = HERE.parent / 'data'

# Protestant ministries and artists whose own channels may appear in the feed.
CHANNELS = {'Desiring God', 'The Gospel Coalition', 'Gospel in Life', 'Grace to You', 'Ligonier Ministries', 'Truth For Life',
            'Truth for Life', 'Alistair Begg', 'Billy Graham Evangelistic Association', 'BibleProject', 'Living Waters', 'Crossway', 'Paul David Tripp',
            'CSLewisDoodle', 'CityAlight', 'Shane & Shane', 'The Worship Initiative', 'Keith & Kristyn Getty', 'KeithandKristyn Getty', 'Getty Music', 'Shane and Shane', 'Sovereign Grace Music',
            'C. S. Lewis Institute', 'SovereignGraceMusic', 'Founders Ministries', 'Voddie Baucham Ministries',
            'Gavin Ortlund', 'Sean McDowell', 'THE BEAT by Allen Parr', 'Daily Disciple', 'Spoken Gospel', 'Got Questions Ministries', 'Union Theology', 'Stand to Reason', 'Cross Examined',
            'Every Woman a Theologian', 'The Village Church - Flower Mound',
            'Chip Ingram', 'HarperChristian Resources', 'Focus on the Family', 'wheatoncollege', 'NavPress', 'LaityLodge', 'Fuller Seminary',
            'Regent College (Vancouver, BC)', 'Vision Video', 'OMF International', 'Tim Timmons', 'The Elisabeth Elliot Foundation',
            'YWAM  |  Youth with a Mission', 'PastorsStudy'}  # these two only for Corrie ten Boom's talks in videos.txt
# Channels for scripts/music.txt only. NAMES gives the artist where the channel is called something else.
MUSIC = {'Angel', 'Alan Jackson - Topic', 'Alison Krauss - Topic', 'Andrae Crouch - Topic', 'Andrew Peterson - Topic', 'Audio Adrenaline - Topic', 'Big Daddy Weave',
         'Billy Blue Records', 'Brooklyn Tabernacle Choir - Topic', 'Caroline Cobb', 'Casting Crowns', 'Celtic Worship', 'David Im', 'Ellie Holcomb',
         'Flame - Topic', 'Humble Beast', 'Jon Foreman', 'Josh Garrels - Topic', 'Josh Snodgrass', 'Kaleb Brasee', 'Keith & Kristyn Getty - Topic',
         'Keith Green - Topic', 'Mahalia Jackson - Topic', 'Malaco Gospel', 'Natalie Grant', 'Netherlands Bach Society', 'Oxford Choral Recordings',
         'Page CXVI', 'Pat Barrett', 'Poor Bishop Hooper', 'Reach Records', 'Reawaken Hymns', 'Relient K', 'Rend Co. Kids', 'Rich Mullins - Topic',
         'Richard Smallwood - Topic', 'Robert Shaw - Topic', 'Sandra McCracken - Topic', 'Scripture Lullabies', 'Seeds Kids Worship', 'Shai Linne - Topic',
         'Shane & Shane - Topic', 'Skillet', 'Slugs & Bugs', 'St. Olaf College', 'Switchfoot', 'Taryn Harbridge', 'Tenebrae Choir',
         'The Choir of Trinity College Cambridge', 'The Clark Sisters - Topic', 'The Collingsworth Family', 'The Corner Room', 'The Worship Initiative - Topic',
         'Thousand Foot Krutch', 'for KING + COUNTRY', 'We Are Messengers', 'Jon Reddick', 'Peter Burton', 'ELEVATION RHYTHM', 'Lauren Daigle', 'MercyMe',
         'Micah Tyler', 'Cochren & Co.', 'Forrest Frank', 'Phil Wickham', 'CeCe Winans', 'Elevation Worship',
         'Norton Hall Band - Topic', 'Fernando Ortega - Topic', 'Anthem Lights',
         'Tenth Avenue North', 'Tenth Avenue North - Topic', 'Aaron Strumpel', 'Aaron Strumpel - Topic', 'John Mark McMillan', 'John Mark McMillan - Topic',
         'Rend Collective', 'Rend Collective - Topic', 'Hillsong UNITED', 'Hillsong UNITED - Topic', 'Leeland', 'Leeland - Topic',
         'Bethel Music', 'Aaron Shust', 'Matthew West - Topic', 'North Point Worship', 'Kings Kaleidoscope - Topic',
         'Life.Church Worship', 'Stillcreek', 'Stillcreek - Topic', 'Igniter Music - Topic', 'Olivia Dyer', 'Paul Zach',
         'Paul Zach - Topic', 'Grace Graber - Topic', 'Jimmy Clifton', 'Megan Woods', 'Ghost Ship', 'The Modern Post - Topic',
         'Cory Asbury', 'Housefires', 'NEEDTOBREATHE', 'Mission House', 'Jess Ray', 'Gable Price and Friends',
         'Sidewalk Prophets', 'Brooke Ligertwood',
         'Aaron Keyes - Topic', 'Anthony Evans - Topic', 'Billy and Cindy Foote - Topic', 'Brenton Brown - Topic',
         'Brian Doerksen - Topic', 'Brooke Fraser - Topic', 'Casting Crowns - Topic', 'Chris August - Topic', 'Chris Tomlin - Topic',
         'Graham Kendrick - Topic', 'HeartCry Worship - Topic', 'Hillsong Worship', 'Integrity Music', 'Integrity Worship',
         'Jeremy Camp - Topic', 'Jesus Culture', 'Kutless - Topic', 'Lincoln Brewster - Topic', 'Maranatha! Music',
         'Maranatha! Music - Topic', 'Matt Redman', 'Matt Redman - Topic', 'Michael W. Smith', 'Michael W. Smith - Topic',
         'Passion - Topic', 'Paul Baloche - Topic', 'Reuben Morgan - Topic', 'Rick Founds - Topic', 'Robin Mark - Topic', 'Selah - Topic',
         'Seventh Day Slumber - Topic', 'Steve Hindalong - Topic', 'Stuart Townend - Topic', 'Tim Hughes - Topic', 'Todd Agnew - Topic',
         'Tommy Walker - Topic', 'Travis Cottrell - Topic', 'William Earl - Topic'}
NAMES = {'YWAM  |  Youth with a Mission': 'Corrie ten Boom', 'PastorsStudy': 'Corrie ten Boom', 'The Elisabeth Elliot Foundation': 'Elisabeth Elliot', 'Kari Jobe Carnes - Topic': 'Kari Jobe', 'FrancescaBattistelli': 'Francesca Battistelli', 'KathrynScottVEVO': 'Kathryn Scott',
         'United States Air Force Singing Sergeants - Topic': 'U.S. Air Force Band Singing Sergeants', 'USAF The Singing Sergeants - Topic': 'U.S. Air Force Band Singing Sergeants',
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
         'Jervis Campbell': 'Andrew Ripp & Jervis Campbell', 'Hymns of Grace': 'Grace Community Church',
         'tenthavenuenorthVEVO': 'Tenth Avenue North', 'MIKESCHAIR - Topic': 'Mikeschair', 'brandonheathVEVO': 'Brandon Heath', 'JasonGrayVEVO': 'Jason Gray',
         'NewsboysVEVO': 'Newsboys', 'Vineyard': 'Vineyard Worship', 'bodiebodieVEVO': 'Bodie', 'Shane & Shane - Topic': 'Shane and Shane',
         'CITIZENS': 'Citizens', 'CrowderVEVO': 'Crowder', 'AllSonsDaughtersVEVO': 'All Sons & Daughters', 'SanctusRealVEVO': 'Sanctus Real',
         'LizViceVEVO': 'Liz Vice', 'GrayHavensMusic': 'The Gray Havens', 'Ascend The Hill - Topic': 'Ascend the Hill'}
SHOWS = [('Ask Pastor John', 'https://feed.desiringgod.org/ask-pastor-john.rss', 'wisdom'),
         ('Renewing Your Mind', 'https://renewingyourmind.ligonier.org/rss', 'faith'),  # the old feed, feeds.ligonier.org, stopped in 2024 and names this one
         ('Things Unseen with Sinclair Ferguson', 'https://thingsunseen.libsyn.com/rss', 'comfort'),
         ('Truth For Life with Alistair Begg', 'https://feeds.feedburner.com/TruthForLife', 'gospel'),
         ('Living on the Edge with Chip Ingram', 'https://media.rss.com/livingontheedge-daily/feed.xml', 'strength'),
         ('The Elisabeth Elliot Podcast', 'https://feedpress.me/ee-podcast', 'peace')]
# Episodes of one show that stay out by title: about dating and the bedroom, and talks for or by other people.
LEAVE_SHOW = {'The Elisabeth Elliot Podcast': re.compile(r"virgin|sexual|gothard|valerie|\breal m[ea]n\b|submission", re.I)}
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
          'LivingontheEdgewithChipIngram': ('Chip Ingram', 'strength'), 'timtimmons': ('Tim Timmons', 'hope'),
          'CrossExamined': ('Frank Turek', 'faith')}
# What stays out of one channel only, besides fitting.py. Frank Turek also speaks about politics, other faiths and how old the earth is.
LEAVE = {'CrossExamined': re.compile('|'.join([
    r"minorit|\brights?\b|speaker ?johnson|congress|senat|president|governor|supreme court|\blaws?\b (?!of nature)|left.?wing|right.?wing|\bwoke\b|socialis|marxis|communis|america|\bgun|border|leftis|conservativ|patriot|assassin|cancel|megyn|candace|tucker|news",
    r"should i love|i should love|to love\b|wedding|marriage|marry|\bmen\b.*\bwomen\b|identity|war on reality|slavery|taois|sharia|atheists? (gets?|left)|jehovah|witness(es)?\b|scientolog",
    r"big bang|days? (of|that)|(literal|six) .*days|age of the (earth|universe)|young earth|old earth|evolution|dinosaur|aliens?\b|chosen but free|predestin",
    r"find another church|holiday|dose of truth|m.rder|pushes back|need some advice|you do you|forget this|fraternity|pagan|federer|mcclellan|\bvs\b|responding to|^the$|live (mon|tue|wed|thu|fri|sat|sun)"]), re.I)}
PER_CHANNEL = 120  # a channel keeps growing up to this many, then those older than a year make room first
YEAR = (datetime.date.today() - datetime.timedelta(365)).isoformat()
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
    line, _, given = (x.strip() for x in line.partition('|'))  # a title of our own may follow
    kind, theme, shape, vid = line.split() if len(line.split()) == 4 else ('music', line.split()[1], 'wide', line.split()[2])
    try: info = json.loads(get(f'https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v={vid}'))
    except urllib.error.HTTPError as e: return vid, None, f'HTTP {e.code}'   # 401: embedding off, 404: gone
    except OSError as e: return vid, 'keep', str(e)
    name = info['author_name']
    if not fits(info['title']): return vid, None, 'not fitting: ' + info['title']
    if name not in CHANNELS and not (kind == 'music' and (name in MUSIC or name in NAMES)): return vid, None, f'channel {name!r}'
    row = {'id': 'y-' + vid, 'kind': kind, 'theme': theme, 'video': vid, 'title': given or re.sub(r'\s*#\w+', '', info['title']).strip(), 'source': NAMES.get(name, name.replace('KeithandKristyn', 'Keith & Kristyn').removesuffix(' - Topic'))}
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
    given = {r['video'] for r in rows}
    also = {r['video'] for r in old('shorts.json')}  # what is a Short already does not come a second time as a video
    more = [r for r in fresh([*before.values()]) if r['video'] not in given | also]
    save('videos.json', rows + more)
    print(len(rows), 'videos of', len(lines), 'and', len(more), 'that came in by themselves')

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
    rows += old('worshipstart.json') + old('jfh.json')  # shared with Manna by permission, hosted here in music/. jfh.json goes if Manna ever earns money
    save('free_music.json', rows)
    print(len(rows), 'songs without ads')

def blurb(it):
    """The first lines of what the publisher says about an episode, as it is written there."""
    text = it.findtext('description') or it.findtext(ITUNES + 'summary') or ''
    for part in re.split(r'</p>|<br\s*/?>|\n', text):
        part = ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', part)).split())
        if len(part) >= 40 and '://' not in part: break
    else: return ''
    if len(part) <= 260: return part
    cut = part[:260]
    end = max(cut.rfind(c) for c in ('. ', '? ', '! '))
    return cut[:end + 1] if end > 80 else cut[:cut.rfind(' ')] + '…'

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
        title = re.sub(r'\s*[|–-]\s*(The )?(Gateway to Joy|GTJ) Podcast.*$', '', title)
        if name in LEAVE_SHOW and LEAVE_SHOW[name].search(title): continue
        if enc is None or not title or not fits(title, about) or (it.findtext(ITUNES + 'explicit') or '').strip().lower() in ('yes', 'true', 'explicit'): continue
        audio = enc.get('url', '').replace('http://', 'https://', 1)
        if not audio.startswith('https://'): continue
        key = re.sub(r'[^A-Za-z0-9]+', '-', it.findtext('guid') or audio)[-60:].strip('-')
        date = email.utils.parsedate_to_datetime(it.findtext('pubDate')).date().isoformat() if it.findtext('pubDate') else ''
        link = (it.findtext('link') or '').strip().replace('http://', 'https://', 1)
        rows.append({'id': 'c-' + key, 'theme': theme, 'title': title, 'source': name, 'audio': audio, 'date': date,
                     'seconds': seconds(it.findtext(ITUNES + 'duration')), **({'about': blurb(it)} if blurb(it) and fits(blurb(it)) else {}), **({'link': link} if link.startswith('https://') else {})})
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

def uploads(channel, kind):
    """YouTube's own feed of a channel's 15 newest Shorts (UUSH) or longer videos (UULF): { video: (title, date, description) }."""
    A, M = '{http://www.w3.org/2005/Atom}', '{http://search.yahoo.com/mrss/}'
    feed = ET.fromstring(get(f'https://www.youtube.com/feeds/videos.xml?playlist_id={kind}{channel}'))
    return {e.findtext('{http://www.youtube.com/xml/schemas/2015}videoId'): (e.findtext(A + 'title') or '', (e.findtext(A + 'published') or '')[:10], e.findtext(f'.//{M}description') or '')
            for e in feed.iter(A + 'entry')}

def lengths(handle):
    """The length in seconds of the videos on a channel's page, by video."""
    page = get(f'https://www.youtube.com/@{handle}/videos').decode('utf-8', 'replace')
    return {part[:11]: seconds(m[1]) for part in re.split(r'i\.ytimg\.com/vi/', page) if (m := re.search(r'"text":"(\d+:\d\d(?::\d\d)?)"', part[:6000]))}

def published(row):
    """The day a Short came out, from its own page. Stays out if YouTube does not tell."""
    try: page = get('https://www.youtube.com/watch?v=' + row['video']).decode('utf-8', 'replace')
    except OSError: return
    day = re.search(r'"publishDate":\{"simpleText":"(\w{3} \d{1,2}, \d{4})"', page)
    if day: row['date'] = datetime.datetime.strptime(day[1], '%b %d, %Y').date().isoformat()

def trim(rows, most):
    """Makes room when there are too many: those older than a year go first, the least watched of them before the others.
    Without any, or as long as YouTube does not tell their age, the row may get a quarter longer. After that the oldest go."""
    if len(rows) <= most: return rows
    unknown = sorted((r for r in rows if 'date' not in r), key=lambda r: r.get('views', 0))[:len(rows) - most + 5]
    with cf.ThreadPoolExecutor(2) as pool: list(pool.map(published, unknown))
    aged = sorted((r for r in rows if r.get('date', '9') < YEAR), key=lambda r: r.get('views', 0))
    out = {r['id'] for r in aged[:len(rows) - most]}
    rows = [r for r in rows if r['id'] not in out]
    return rows if len(rows) <= most * 1.25 else sorted(rows, key=lambda r: (r.get('date', YEAR), r.get('views', 0)), reverse=True)[:most]

FOUND = {}  # the channels seen today: address on YouTube -> channel id
def shorts_page(handle):
    """The newest Shorts of a channel and its most watched ones: two times { video: (title, views) }."""
    def read(address):
        found = {}
        for m in re.finditer(r'"accessibilityText":"((?:[^"\\]|\\.)*?), ([\d.,]+) ?(thousand|million)? ?views? - play Short".{0,3000}?"videoId":"([\w-]{11})"', address):
            whole = json.loads(f'"{m[1]}"')
            title = re.sub(r'\s*#\w[\w ]*$|\s*#\w+|\s*\|\s*(#?shorts?)?\s*$', '', whole, flags=re.I).strip()
            views = round(float(m[2].replace(',', '')) * {'thousand': 1e3, 'million': 1e6}.get(m[3], 1))
            if handle == 'CrossExamined': title = re.sub(r'\s*\|\s*(frank turek)?\s*$|\s*(\bwith\s+|\bw/\s*)?@\w+', '', title, flags=re.I).strip()
            if title and not (handle in LEAVE and (LEAVE[handle].search(whole) or LEAVE[handle].search(title))) and fits(whole) and fits_short(title) and 's-' + m[4] not in OUT and not PROMO.search(title): found.setdefault(m[4], (title, views))
        return found
    page = get(f'https://www.youtube.com/@{handle}/shorts').decode('utf-8', 'replace')
    channel = re.search(r'"externalId":"UC([\w-]{22})"', page)
    if channel: FOUND[handle] = channel[1]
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

def picked(before):
    """The Shorts picked by hand: the funny ones in humor.txt, and picked_shorts.txt. One that YouTube no longer shows in other apps leaves; when it does not answer, all stay."""
    def read(name, n): return [[x.strip() for x in l.split('|', n)] for l in (HERE / name).read_text(encoding='utf-8').splitlines() if l.strip() and l[0] != '#']
    lines = [[v, who, views, 'humor', title] for v, who, views, title in read('humor.txt', 3)] + read('picked_shorts.txt', 4)
    def gone(v):
        try: get(f'https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/shorts/{v}'); return False
        except urllib.error.HTTPError as e: return e.code in (400, 401, 403, 404)
        except OSError: return False
    with cf.ThreadPoolExecutor(4) as pool: lost = list(pool.map(gone, [l[0] for l in lines]))
    if sum(lost) > len(lost) / 2: lost = [False] * len(lost)  # YouTube refuses everything today
    had = {r['video']: r for r in before}
    return [{'id': 's-' + v, 'theme': theme, 'video': v, 'title': title, 'source': who, 'tall': True, 'views': int(views)} | {k: had[v][k] for k in ('likes', 'long') if k in had.get(v, {})}
            for (v, who, views, theme, title), out in zip(lines, lost) if not out and fits_short(title)]

def once(rows):
    """Channels put some Shorts up twice. Of those with the same title, the most watched one stays."""
    best = {}
    for r in rows:
        r['title'] = neat(r['title'])
        key = r['source'], re.sub(r'\W', '', r['title'].lower())
        if key not in best or r['views'] > best[key]['views']: best[key] = r
    return [r for r in rows if best[r['source'], re.sub(r'\W', '', r['title'].lower())] is r]

def upright(row):
    try: urllib.request.urlopen(urllib.request.Request(f"https://i.ytimg.com/vi/{row['video']}/oardefault.jpg", method='HEAD'), timeout=20)
    except urllib.error.HTTPError as e:
        if e.code == 404: row['flat'] = True
    except OSError: pass
    return row

def shorts():
    before, rows = old('shorts.json'), []
    for handle, (name, theme) in SHORTS.items():
        kept = [r for r in before if r['source'] == name and fits_short(r['title']) and r['id'] not in OUT and not (handle in LEAVE and LEAVE[handle].search(r['title']))]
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
        try: dates = {v: day for v, (_, day, _) in uploads(FOUND[handle], 'UUSH').items()} if newest else {}
        except (OSError, ET.ParseError, KeyError) as e: dates = {}; print('dates', name, repr(e))
        mine = add + kept
        if handle in LEAVE: mine = [*{r['title'].lower(): r for r in sorted(mine, key=lambda r: views.get(r['video'], r.get('views', 0)))}.values()][::-1]  # it puts some up twice
        for r in mine:
            r['views'] = views.get(r['video'], r.get('views', 0))
            if r['video'] in dates: r['date'] = dates[r['video']]
        rows += trim(mine, PER_CHANNEL)
        print(f'{name}: {len(found)} suitable Shorts on the page, {len(add)} new')
    rows = once(rows + picked(before))
    # YouTube tells the likes only one by one, so they are looked up for the most watched, and again on Sundays.
    best = sorted(rows, key=lambda r: -r['views'])[:200]
    with cf.ThreadPoolExecutor(6) as pool: list(pool.map(liked, [r for r in best if 'likes' not in r or datetime.date.today().weekday() == 6]))
    print(sum('likes' in r for r in best), 'of the', len(best), 'most watched Shorts have their likes')
    seen = {r['video'] for r in before}
    with cf.ThreadPoolExecutor(8) as pool:  # a few have no upright picture: the app is told, so it does not ask for it
        for r in pool.map(upright, [r for r in rows if r['video'] not in seen]): pass
    save('shorts.json', rows)

# Channels whose newest longer videos come in by themselves, next to the ones picked by hand in videos.txt.
FRESH = ['desiringGod', 'ligonier', 'gospelinlife', 'thegospelcoalition', 'gracetoyou', 'truthforlife1', 'billygraham', 'bibleproject', 'PaulDavidTripp',
         'CSLewisInstitute', 'spokengospel', 'gotquestions', 'uniontheology', 'LivingontheEdgewithChipIngram', 'timtimmons']
AT_ONCE, MOST_FRESH = 6, 200
PLAIN = re.compile(r'daily devotional|podcast|\blive\b|livestream|q ?& ?a|\bepisode\b|\bep\.? ?\d|trailer|teaser|book (tour|launch)|wrote a book|stories you shared|visual podcast|announc|update\b|chapel service|full service', re.I)
def fresh(before):
    """The newest videos of those channels, twice a week: at most one from each and AT_ONCE together, 1 to 25 minutes long."""
    kept, today = [r for r in before if 'added' in r], datetime.date.today()
    def still(r): return video(f"video {r['theme']} {'tall' if r.get('tall') else 'wide'} {r['video']}")[1]
    with cf.ThreadPoolExecutor(6) as pool: kept = [r for r, row in zip(kept, pool.map(still, kept)) if row]
    if kept and (today - max(datetime.date.fromisoformat(r['added']) for r in kept)).days < 3: return kept
    have, new = {r['video'] for r in before}, []
    names = [r['source'] for r in kept]
    for handle in sorted((h for h in FRESH if h in FOUND), key=lambda h: names.count(SHORTS[h][0])):  # those with the fewest so far first
        if len(new) == AT_ONCE: break
        try: found, long = uploads(FOUND[handle], 'UULF'), lengths(handle)
        except (OSError, ET.ParseError) as e: print('new videos', handle, repr(e)); continue
        for v, (title, day, about) in found.items():
            if v in have or day < YEAR or SEASON.search(title) or PROMO.search(title) or PLAIN.search(title) or not fits_short(title) or not fits('', about): continue
            if not 60 <= long.get(v, 0) <= 1500: continue
            theme = next((t for t, w in THEMES if w.search(title)), SHORTS[handle][1])
            _, row, note = video(f'video {theme} wide {v}')
            if row in (None, 'keep') or not clean(v): continue
            new.append(row | {'source': SHORTS[handle][0], 'title': re.sub(r'\s*\|\s*GotQuestions\.org$', '', row['title']), 'date': day, 'added': today.isoformat()}); break
    print(len(new), 'new videos:', [r['title'] for r in new])
    return trim(new + kept, MOST_FRESH)

def quotes():
    """On the days without a new passage, the next short quote in line goes into the app."""
    waiting = json.loads((HERE / 'next_quotes.json').read_text(encoding='utf-8'))
    if datetime.date.today().weekday() not in (0, 2, 4) and waiting:
        save('library.json', old('library.json') + [waiting[0] | {'added': datetime.date.today().isoformat()}])
        save('../scripts/next_quotes.json', waiting[1:])
        save('../scripts/quotes.json', old('../scripts/quotes.json') + [{k: v for k, v in waiting[0].items() if k not in ('id', 'kind')}])
    print(len(waiting), 'quotes in line')

def passages():
    """Three times a week, the next author passage in line goes into the app."""
    line = HERE / 'next_passages.json'
    waiting = json.loads(line.read_text(encoding='utf-8'))
    if datetime.date.today().weekday() in (0, 2, 4) and waiting:
        save('passages.json', old('passages.json') + [waiting[0] | {'added': datetime.date.today().isoformat()}])
        save('../scripts/next_passages.json', waiting[1:])
    print(len(waiting), 'author passages in line')

if __name__ == '__main__':
    shorts(); videos(); free_music(); podcasts(); passages(); quotes()
