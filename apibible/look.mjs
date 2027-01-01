// Asks API.Bible what the key opens and how a chapter is marked up. Prints no words of the text, only names of tags and classes.
import { BIBLES, address } from './worker.js';
const ask = async url => { const r = await fetch(url, { headers: { 'api-key': process.env.API_BIBLE_KEY.trim() } }), j = await r.json().catch(() => ({})); return [r.status, j]; };
const [status, list] = await ask('https://rest.api.bible/v1/bibles?language=eng');
console.log('The list answers', status, list.message || '', (list.data || []).map(b => `${b.abbreviationLocal || b.abbreviation} (${b.id.slice(0, 6)})`).join(', '));
for (const bible in BIBLES) {
  const [s, j] = await ask(address(`${bible}/PSA.51`)), html = j.data?.content || '', kinds = {};
  for (const [, tag, rest] of html.matchAll(/<(\w+)([^>]*)>/g)) { const k = `${tag} ${/class="([^"]*)"/.exec(rest)?.[1] ?? ''} [${[...rest.matchAll(/([\w-]+)=/g)].map(m => m[1])}]`; kinds[k] = (kinds[k] || 0) + 1; }
  console.log(`\n${bible} answers ${s}`, j.message || '', '\nToken:', !!j.meta?.fumsToken, '\nCopyright:', j.data?.copyright, '\nMarkup:', kinds);
}

// Which recordings the key opens: names and ids only, and whether one chapter gives an address.
for (const q of ['?language=eng', ...Object.values(BIBLES).map(id => `?bibleId=${id}`)]) {
  const [s, j] = await ask(`https://rest.api.bible/v1/audio-bibles${q}`);
  console.log('Recordings', q, 'answers', s, j.message || '', (j.data || []).map(a => `${a.abbreviationLocal || a.abbreviation} ${a.name} (${a.id})`).join('; ') || 'none');
  for (const a of (j.data || []).slice(0, 6)) { const [cs, c] = await ask(`https://rest.api.bible/v1/audio-bibles/${a.id}/chapters/JHN.3`); console.log('  ', a.id, 'John 3 answers', cs, c.message || '', c.data?.resourceUrl ? 'with an address' : 'no address'); }
}
