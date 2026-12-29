# Manna

The app: https://scrollmanna.com/

An endless feed of Bible verses, prayers, devotionals, hymns, historic Christian authors, videos, music and podcasts. Thumbs up and down teach it what each person likes. It is a plain web app with no build step and no server: likes are kept in the browser.

- Run it: `python3 -m http.server`, then open http://localhost:8000
- Test it: `node --test test/taste.test.js test/search.test.js`
- Host it: Settings > Pages > Source > GitHub Actions. `.github/workflows/deploy.yml` puts every change online.

`taste.js` picks what comes next, `search.js` searches the feed and the whole Bible (`data/bible.txt`, the publisher's own text), `app.js` runs the feed, `scenes.js` draws the landscapes.

## Content

Nothing in the feed is generated. Every verse, prayer, reading and quote comes from a named source, and `scripts/check_text.py` compares each verse with the Bible publisher's own file on every change.

- `scripts/build_comments.py` builds `data/comments/`, the commentary shown for a verse in the Bible: Matthew Henry's Concise Commentary and Spurgeon's own words from The Treasury of David, both public domain.
- `scripts/split_months.py` writes `data/months/` from `devotionals.json` and `old_soul.json`, so that the feed fetches one month and not a year.
- `scripts/more_verses.py` adds the verses named in `scripts/more_verses.txt` to the feed, word for word from `data/bible.txt`.
- `scripts/build_content.py` and `scripts/build_library.py` build the text in `data/` from public domain sources. Each script names its sources.
- `scripts/build_more.py` builds the Gospel section, George MacDonald's *Diary of an Old Soul* (one verse a day) and the author passages. It copies every passage out of the book itself. `refresh.py` adds the next passage in line on Mondays, Wednesdays and Fridays; to add more, put them in `PASSAGES`.
- `scripts/quotes.json` holds short quotes from authors still under copyright, such as C.S. Lewis, Billy Graham and J.I. Packer.
- `scripts/videos.txt` lists the videos and `CHANNELS` in `scripts/refresh.py` lists the channels allowed. `SHOWS` lists the podcasts.
- Shorts come from the channels in `SHORTS` in `scripts/refresh.py`. YouTube gives their length only to a player, so the app checks it before a Short comes into view (`measure` in `app.js`).
- `.github/workflows/refresh.yml` runs `refresh.py` every day. It loads new Shorts and podcast episodes and drops videos that no longer play. About twice a week it adds up to six new videos from the channels in `FRESH`, and on Tuesdays, Thursdays and weekends the next quote from `scripts/next_quotes.json`. A Shorts channel grows to `PER_CHANNEL`; then Shorts older than a year make room first.

## Paintings

The theme Paintings shows real art from the [Smithsonian American Art Museum](https://americanart.si.edu/), only pieces the museum marks CC0. They are listed as `ART` in `scenes.js`, the pictures are in `data/art/`.

## YouVersion

`youversion.js` handles sign-in, highlight syncing and Bible versions other than the built-in one. The King James Version is `data/kjv.txt`, built by `scripts/build_kjv.py`. The app key is the GitHub Actions secret `YOUVERSION_APP_KEY`; `deploy.yml` writes it to `youversion.json` on the site, and without it these features stay off. The key is the app's public ID, not a password. The callback URL in the YouVersion app settings must be the site's address followed by `signin.html`. `scripts/bible_versions.py` lists the Bibles each time the site goes online, so new versions show up within a day once YouVersion allows the key to open them.

## Daily reminder

`reminder/` is a small server on Cloudflare Workers that sends one notification a day to those who switched it on in Settings. It keeps the notification address, the time and the time zone of a device, nothing else. `.github/workflows/reminder.yml` puts it online with the secret `CLOUDFLARE_API_TOKEN`. Its address goes into `REMINDER` in `app.js` and into the list of allowed addresses in `index.html`.

## Copyright

© 2026 ScrollManna. All rights reserved. Bible versions, quotes, music, videos and podcasts belong to their own publishers and authors, or are in the public domain.
