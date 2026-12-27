"""Lists every Bible the YouVersion app key can open, for the version picker, and reports how that went without showing the key.

Usage (deploy.yml): python3 scripts/bible_versions.py _site/data/versions.json
Without the file the app asks YouVersion itself, so a failure here does not stop the site from going online.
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
    with open(sys.argv[1], 'w', encoding='utf-8') as f: json.dump(rows, f, ensure_ascii=False, separators=(',', ':'))
    print(f'::notice title=YouVersion::{len(rows)} Bibles in {len({r["language_tag"] for r in rows})} languages')

main()
