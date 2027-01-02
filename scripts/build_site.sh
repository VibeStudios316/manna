#!/usr/bin/env bash
# Puts the files of the website into _site, for GitHub Pages and for Cloudflare. Needs YOUVERSION_APP_KEY, which is the
# app's public ID, so visitors may see it, but it stays out of the code.
set -eo pipefail
mkdir _site
cp -r *.html *.css *.js manifest.webmanifest robots.txt sitemap.xml icons fonts data music _site/
# Name the code after its version, so a page never runs with the code of another version.
sed -i -E "s/(src|href)=\"([a-z]+\.(js|css))\"/\1=\"\2?v=${GITHUB_SHA::8}\"/" _site/index.html
# The daily run asks YouVersion for its list. YouVersion limits requests, so a push uses the saved one.
[ "$GITHUB_EVENT_NAME" = push ] || python3 scripts/bible_versions.py _site/data/versions.json
# A sign-in may only come back to an address registered at YouVersion. Until the new one is, use the old one, which GitHub forwards.
BACK=https://scrollmanna.com/signin.html
code=$(curl -s -m 20 -o /dev/null -w '%{http_code}' -G https://api.youversion.com/auth/authorize -d response_type=code --data-urlencode "client_id=$(echo "$YOUVERSION_APP_KEY" | tr -d '[:space:]')" --data-urlencode "redirect_uri=$BACK" -d scope=openid -d state=check -d nonce=check -d code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM -d code_challenge_method=S256) || true
[ "$code" = 400 ] && BACK=https://vibestudios316.github.io/manna/signin.html
echo "Sign-in comes back to $BACK ($code)"
BACK=$BACK python3 -c 'import json, os; json.dump({"key": os.environ["YOUVERSION_APP_KEY"].strip(), "back": os.environ["BACK"]}, open("_site/youversion.json", "w"))'
