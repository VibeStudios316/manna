// Fetches chapters from API.Bible for Manna's Bible tab, so that the key stays secret. Runs on Cloudflare Workers, see apibible.yml.
// Nothing is stored here, neither the text nor who asked for it. The key allows 5,000 requests a month for everybody together.
const SITE = 'https://scrollmanna.com';
export const BIBLES = { NLT: 'd6e14a625393b4da-01', NKJV: '63097d2a0a2f7db3-01', CSB: 'a556c5305ee15c3f-01' };
const CODES = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ');

// NLT/JHN.3 as an address at API.Bible. Null for anything else.
export function address(path) {
  const [, bible, book, n] = /^([A-Z]+)\/(\w{3})\.([1-9]\d{0,2})$/.exec(path) || [];
  if (!Object.hasOwn(BIBLES, bible || '') || !CODES.includes(book) || n > 150) return null;
  return `https://rest.api.bible/v1/bibles/${BIBLES[bible]}/chapters/${book}.${n}?content-type=html&include-titles=true&include-verse-numbers=true&include-notes=false&include-chapter-numbers=false&include-verse-spans=false`;
}
// API.Bible answers 403 to nearly everything it refuses, and says in words why.
export const refusal = (status, message = '') => status === 404 ? 404 : status === 429 || /limit exceeded/i.test(message) ? 429 : /not authorized to access that bible/i.test(message) ? 403 : 502;

export default {
  async fetch(request, env) {
    const say = (status, body = '', type = 'text/plain') => new Response(body, { status, headers: { 'Access-Control-Allow-Origin': SITE, Vary: 'Origin', 'Cache-Control': 'no-store', 'Content-Type': `${type}; charset=utf-8` } });
    if (request.headers.get('Origin') !== SITE) return say(403);
    if (request.method !== 'GET') return say(405);
    const url = address(new URL(request.url).pathname.slice(1)), key = (env.API_BIBLE_KEY || '').trim();
    if (!url) return say(404);
    if (!key) return say(503);
    if (!(await env.LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') || '' })).success) return say(429);
    const r = await fetch(url, { headers: { 'api-key': key } }).catch(() => null), got = await r?.json().catch(() => null);
    if (!r?.ok) return say(refusal(r?.status, got?.message));
    if (!got?.data?.content) return say(404);
    // The token tells API.Bible, and through it the publisher, that this chapter was read. The app sends it on.
    return say(200, JSON.stringify({ html: got.data.content, copyright: got.data.copyright || '', token: got.meta?.fumsToken || '' }), 'application/json');
  },
};
