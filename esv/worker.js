// Fetches ESV passages from Crossway for Manna, so that the ESV key stays secret. Runs on Cloudflare Workers, see esv.yml.
// Nothing is stored here, neither the text nor who asked for it. Crossway allows no AI to use the text, so tests use made-up words.
const SITE = 'https://scrollmanna.com';
export const MOST = { one: 200, hour: 800, day: 4000 }  // Crossway allows 1,000 an hour and 5,000 a day;
const CODES = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ');
// Crossway allows at most half a book on a page. These chapters are longer than that, so only that many verses are given out at once.
const HALF = { 'OBA.1': 10, 'HAG.2': 19, 'PHM.1': 12, '2JN.1': 6, '3JN.1': 7, 'JUD.1': 12 };
const LOOK = { 'include-passage-references': false, 'include-footnotes': false, 'include-headings': false, 'include-subheadings': true, 'include-short-copyright': false, 'include-audio-link': false, 'include-chapter-numbers': false };

const NAMES = 'Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|1 Samuel|2 Samuel|1 Kings|2 Kings|1 Chronicles|2 Chronicles|Ezra|Nehemiah|Esther|Job|Psalm|Proverbs|Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|1 Corinthians|2 Corinthians|Galatians|Ephesians|Philippians|Colossians|1 Thessalonians|2 Thessalonians|1 Timothy|2 Timothy|Titus|Philemon|Hebrews|James|1 Peter|2 Peter|1 John|2 John|3 John|Jude|Revelation'.split('|');
// JHN.3, JHN.3.16 or JHN.3.16-18 in words that Crossway knows, such as John 3:16-18. Null for anything else.
export function reference(passage) {
  const [, book, c, from, to = from] = /^(\w{3})\.(\d{1,3})(?:\.(\d{1,3})(?:-(\d{1,3}))?)?$/.exec(passage) || [], name = NAMES[CODES.indexOf(book)], half = HALF[`${book}.${+c}`];
  if (!name || +c < 1 || from && (+from < 1 || +to < +from) || half && !(to - from < half)) return null;
  return `${name} ${+c}${from ? `:${+from}${+to > +from ? `-${+to}` : ''}` : ''}`;
}
// The key may have been saved together with the words that stand before it on Crossway's page.
export const bare = key => (key || '').trim().split(/\s+/).pop();

// Counts what everybody asks together, so that one script cannot use up what the publisher allows. A network address is
// kept only scrambled, and only until the day ends (UTC).
export class Count {
  constructor(state) { this.store = state.storage; }
  async fetch(request) {
    const { ip } = await request.json(), now = Date.now(), day = Math.floor(now / 864e5), hour = Math.floor(now / 36e5);
    let c = await this.store.get('c');
    if (c?.day !== day) c = { day, salt: crypto.randomUUID(), all: 0, hour, inHour: 0, who: {} };
    if (c.hour !== hour) Object.assign(c, { hour, inHour: 0 });
    const who = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(c.salt + ip)))].slice(0, 12).join('.');
    if (c.all >= MOST.day || c.inHour >= MOST.hour || (c.who[who] || 0) >= MOST.one) return Response.json(false);
    c.all++; c.inHour++; c.who[who] = (c.who[who] || 0) + 1;
    await this.store.put('c', c);
    return Response.json(true);
  }
}
// If the counting itself fails, the request goes through.
async function room(env, ip) {
  try { return await (await env.COUNT.get(env.COUNT.idFromName('all')).fetch('https://count/', { method: 'POST', body: JSON.stringify({ ip }) })).json(); }
  catch { return true; }
}

export default {
  async fetch(request, env) {
    const say = (status, body = '') => new Response(body, { status, headers: { 'Access-Control-Allow-Origin': SITE, Vary: 'Origin', 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' } });
    if (request.headers.get('Origin') !== SITE) return say(403);
    if (request.method !== 'GET') return say(405);
    // /JHN.3 gives the words, /audio/JHN.3 the address of Crossway's recording of them.
    const path = new URL(request.url).pathname.slice(1), audio = path.startsWith('audio/'), q = reference(audio ? path.slice(6) : path);
    if (!q) return say(404);
    if (!bare(env.ESV_API_KEY)) return say(503);
    if (!(await env.LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') || '' })).success) return say(429);
    if (!await room(env, request.headers.get('CF-Connecting-IP') || '')) return say(429);
    if (audio) {  // Crossway answers with the place of the MP3, which the app's player then fetches itself
      const a = await fetch(`https://api.esv.org/v3/passage/audio/?${new URLSearchParams({ q })}`, { headers: { Authorization: `Token ${bare(env.ESV_API_KEY)}` }, redirect: 'manual' }).catch(() => null);
      const url = a?.headers.get('Location') || '';
      return url.startsWith('https://') && !url.includes(bare(env.ESV_API_KEY)) ? say(200, JSON.stringify({ url })) : say(a?.status === 429 ? 429 : 502);
    }
    const r = await fetch(`https://api.esv.org/v3/passage/html/?${new URLSearchParams({ q, ...LOOK })}`, { headers: { Authorization: `Token ${bare(env.ESV_API_KEY)}` } }).catch(() => null);
    if (!r?.ok) return say(r?.status === 429 ? 429 : 502);
    const text = (await r.json()).passages?.join('') || '';
    return text ? say(200, text) : say(404);
  },
};
