// Fetches ESV passages from Crossway for Manna, so that the ESV key stays secret. Runs on Cloudflare Workers, see esv.yml.
// Nothing is stored here, neither the text nor who asked for it. Crossway allows no AI to use the text, so tests use made-up words.
const SITE = 'https://scrollmanna.com';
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

export default {
  async fetch(request, env) {
    const say = (status, body = '') => new Response(body, { status, headers: { 'Access-Control-Allow-Origin': SITE, Vary: 'Origin', 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' } });
    if (request.headers.get('Origin') !== SITE) return say(403);
    if (request.method !== 'GET') return say(405);
    const q = reference(new URL(request.url).pathname.slice(1));
    if (!q) return say(404);
    if (!bare(env.ESV_API_KEY)) return say(503);
    if (!(await env.LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') || '' })).success) return say(429);
    const r = await fetch(`https://api.esv.org/v3/passage/html/?${new URLSearchParams({ q, ...LOOK })}`, { headers: { Authorization: `Token ${bare(env.ESV_API_KEY)}` } }).catch(() => null);
    if (!r?.ok) return say(r?.status === 429 ? 429 : 502);
    const text = (await r.json()).passages?.join('') || '';
    return text ? say(200, text) : say(404);
  },
};
