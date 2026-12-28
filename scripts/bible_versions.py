"""Lists every Bible the YouVersion app key can open, for the version picker, and reports how that went without showing the key.

Usage (deploy.yml): python3 scripts/bible_versions.py _site/data/versions.json
If YouVersion does not answer, the site goes online with the list in data/versions.json, from 2026-12-28.
"""
import json, os, sys, urllib.error, urllib.parse, urllib.request
KEY = os.environ.get('YOUVERSION_APP_KEY', '').strip()

def get(path):
    r = urllib.request.Request('https://api.youversion.com' + path, headers={'X-YVP-App-Key': KEY, 'Accept': 'application/json'})
    try:
        with urllib.request.urlopen(r, timeout=30) as f: return f.status, json.loads(f.read() or b'{}')
    except urllib.error.HTTPError as e: return e.code, e.read(300).decode(errors='replace')
    except (OSError, ValueError) as e: return 0, repr(e)

def main():
    if not KEY: return print('::warning title=YouVersion::No YOUVERSION_APP_KEY secret. The site goes online without YouVersion.')
    rows, page = [], ''
    while page is not None:
        status, got = get('/v1/bibles?' + urllib.parse.urlencode({'language_ranges[]': '*', 'page_size': 99, **({'page_token': page} if page else {})}))
        if status != 200: return print(f'::warning title=YouVersion::The list of Bibles answered {status}: {got}')
        rows += [{k: v.get(k) or '' for k in ('id', 'language_tag', 'localized_abbreviation', 'localized_title', 'copyright', 'books')} for v in got['data']]
        page = got.get('next_page_token')
    # The recordings: which versions can be listened to. Without this list the versions still show, only without Listen.
    audio, page = {}, ''
    while page is not None:
        status, got = get('/v1/audio-bibles?' + urllib.parse.urlencode({'page_size': 99, **({'page_token': page} if page else {})}))
        if status != 200: print(f'::warning title=YouVersion::The list of recordings answered {status}: {got}'); break
        for v in got['data']:
            for i in v['bible_ids']: audio[i] = 'full' if audio.get(i, v['coverage']) != v['coverage'] else v['coverage']
        page = got.get('next_page_token')
    for r in rows:
        if r['id'] in audio: r['audio'] = audio[r['id']]
    # The list leaves out the copyright line of most versions, and the publishers want it shown under their text.
    for r in rows:
        if r['copyright'] or not r['language_tag'].startswith('en'): continue
        status, got = get(f"/v1/bibles/{r['id']}")
        if status != 200: print(f"Version {r['id']} answered {status}"); continue
        r['copyright'] = got.get('copyright') or ''
        print(r['id'], r['localized_abbreviation'], '|', r['copyright'][:300] or f'no copyright line, only {sorted(got)}')
    with open(sys.argv[1], 'w', encoding='utf-8') as f: json.dump(rows, f, ensure_ascii=False, separators=(',', ':'))
    print(f'::notice title=YouVersion::{len(rows)} Bibles in {len({r["language_tag"] for r in rows})} languages, {len(audio)} with a recording')

main()
