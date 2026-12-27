"""Reports what the YouVersion app key can open, without showing the key. Run by deploy.yml."""
import json, os, urllib.error, urllib.parse, urllib.request
KEY = os.environ.get('YOUVERSION_APP_KEY', '').strip()

def get(path):
    r = urllib.request.Request('https://api.youversion.com' + path, headers={'X-YVP-App-Key': KEY, 'Accept': 'application/json'})
    try:
        with urllib.request.urlopen(r, timeout=30) as f: return f.status, json.loads(f.read() or b'{}')
    except urllib.error.HTTPError as e: return e.code, e.read(300).decode(errors='replace')
    except (OSError, ValueError) as e: return 0, repr(e)

if not KEY:
    print('::warning title=YouVersion::No YOUVERSION_APP_KEY secret. The site goes online without YouVersion sign-in.')
else:
    status, page = get('/v1/bibles?' + urllib.parse.urlencode({'language_ranges[]': 'en', 'page_size': 99}))
    if status != 200: print(f'::warning title=YouVersion::Bible list answered {status}: {page}')
    else:
        print('::notice title=YouVersion versions::' + '; '.join(f"{v['id']} {v['localized_abbreviation']}" for v in page['data']) + f" | more: {bool(page.get('next_page_token'))}")
        for v in (3034, 111):
            s, p = get(f'/v1/bibles/{v}/passages/JHN.3.16-17?format=html&include_headings=true')
            print(f'::notice title=YouVersion passage {v}::{s} ' + json.dumps(p)[:1500])
