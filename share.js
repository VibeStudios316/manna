// Draws a card as a picture to share: the words in full, who said them, and the scene from the theme in use.
// Only a text too long for a picture is cut, after a whole sentence, and marked as an excerpt.
const SITE = 'https://vibestudios316.github.io/manna/';
const LONGEST = 1000;

// The first whole sentences of a text, up to n letters.
function excerpt(text, n = 520) {
  if (text.length <= n) return text;
  const ends = [...text.slice(0, n).matchAll(/[.!?][”’"')]*(?=\s)/g)].map(m => m.index + m[0].length);
  return ends.length ? text.slice(0, ends.at(-1)) : text.slice(0, text.lastIndexOf(' ', n)) + ' …';
}

// What goes on the picture. link is set when there is more to read than the picture shows.
function forPicture(i) {
  const bible = i.source === 'Berean Standard Bible', more = `${SITE}#read=${encodeURIComponent(i.id)}`;
  if (i.day) {  // whole verses, as many as fit
    let n = 0, size = 0;
    while (n < i.verses.length && (!n || size + i.verses[n].length < 420)) size += i.verses[n++].length;
    return { text: i.verses.slice(0, n).join(' '), by: `${i.ref}:1-${n}`, from: i.source, link: more };
  }
  if (i.kind === 'hymn') return { title: i.title, text: i.stanzas[0], by: i.source, link: i.stanzas.length > 1 ? more : '', part: i.stanzas.length > 1 ? 'First verse' : '' };
  if (i.kind === 'devotional') {
    const [month, date] = i.date.split('-');
    return { title: i.quote || '', under: i.quote ? `${i.ref}, King James Version` : i.ref, text: excerpt(i.text), by: i.source,
      from: `Morning and Evening, ${month[0].toUpperCase()}${month.slice(1)} ${date}, ${i.period}`, link: more, part: 'Excerpt' };
  }
  const long = i.text.length > LONGEST, verse = bible || i.kind === 'verse';
  return { title: i.title || '', text: excerpt(i.text, long ? 700 : Infinity), by: verse ? i.ref : i.source, from: verse ? i.source : i.ref,
    link: long ? i.full || more : '', part: long ? 'Excerpt' : '', serif: verse || i.kind === 'author' || i.kind === 'gospel' };
}

const asImage = src => new Promise((yes, no) => { const m = new Image(); m.onload = () => yes(m); m.onerror = no; m.src = src; });

async function drawPicture(i) {
  const c = sceneFor(i), p = forPicture(i), W = 1080, EDGE = 90, FOOT = 120, SCENE = look === 'plain' ? 0 : 600;
  const head = '"Young Serif", Georgia, serif', body = 'Figtree, system-ui, sans-serif';
  await Promise.all([`400 40px ${head}`, `500 40px ${body}`, `700 40px ${body}`].map(f => document.fonts.load(f).catch(() => {})));
  const canvas = document.createElement('canvas'), x = canvas.getContext('2d');
  const rtl = /[\u0590-\u08ff]/.test(p.text);
  const wrap = (text, font) => {
    x.font = font;
    const wide = t => x.measureText(t).width > W - EDGE * 2, lines = [];
    for (const row of text.split('\n')) {
      let line = '';
      for (const word of row.split(' ')) {
        if (!wide(line ? `${line} ${word}` : word)) { line = line ? `${line} ${word}` : word; continue; }
        if (line) lines.push(line);
        line = '';
        for (const ch of word) { if (wide(line + ch)) { lines.push(line); line = ''; } line += ch; }  // languages without spaces
      }
      lines.push(line);
    }
    return lines;
  };
  const blocks = size => {
    const out = [], put = (text, font, px, gap, dim) => { if (text) out.push({ lines: wrap(text, font), font, high: px * 1.36, gap: out.length ? gap : 0, dim, words: text === p.text }); };
    put(p.title, `400 ${Math.round(size * (p.under ? 1.05 : 1.2))}px ${head}`, size * (p.under ? 1.05 : 1.2), 0);
    put(p.under, `700 32px ${body}`, 32, 14);
    put(p.text, p.serif ? `400 ${size}px ${head}` : `500 ${size}px ${body}`, size, 40);
    put(p.by, `700 38px ${body}`, 38, 44);
    put([p.from, p.part].filter(Boolean).join(' · '), `500 30px ${body}`, 30, 6, true);
    return { out, tall: out.reduce((n, b) => n + b.gap + b.lines.length * b.high, 0) };
  };
  const room = H => H - FOOT - SCENE - EDGE;
  let H = 1350, size = 76, b = blocks(size);
  const broken = () => p.text.includes('\n') && size > 48 && b.out.find(k => k.words).lines.length > p.text.split('\n').length;  // keeps the lines of a poem whole
  while ((b.tall > room(H) || broken()) && size > 42) b = blocks(size -= 2);
  H = Math.max(H, Math.ceil(H + b.tall - room(H)));  // still too long: a taller picture, never smaller letters
  canvas.width = W; canvas.height = H;

  const sky = x.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, c.sky); sky.addColorStop(.45, c.sky); sky.addColorStop(1, c.low);
  x.fillStyle = sky; x.fillRect(0, 0, W, H);
  if (SCENE) {
    const svg = drawScene(i, look, W / SCENE).replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${SCENE}" `);
    x.drawImage(await asImage('data:image/svg+xml,' + encodeURIComponent(svg)), 0, H - FOOT - SCENE + 1, W, SCENE);
  }
  if (look !== 'plain') { x.fillStyle = c.near; x.fillRect(0, H - FOOT, W, FOOT); }

  x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = rtl ? 'rtl' : 'ltr'; x.fillStyle = c.ink;
  let y = EDGE + (room(H) - b.tall) / 2;
  for (const { lines, font, high, gap, dim } of b.out) {
    x.font = font; x.globalAlpha = dim ? .85 : 1; y += gap;
    for (const line of lines) { x.fillText(line, W / 2, y + high / 2); y += high; }
  }
  x.globalAlpha = 1; x.direction = 'ltr'; x.fillStyle = look === 'plain' ? c.ink : c.orb;
  x.textAlign = 'left'; x.font = `400 44px ${head}`; x.fillText('Manna', EDGE, H - FOOT / 2);
  x.textAlign = 'right'; x.font = `500 28px ${body}`; x.fillText(SITE.slice(8, -1), W - EDGE, H - FOOT / 2 + 4);
  const blob = await new Promise(done => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('no picture');
  return { file: new File([blob], `Manna ${p.by.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}.png`, { type: 'image/png' }), ...p };
}
