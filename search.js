// Finds words, topics and Bible references. The whole Bible is one text file, loaded the first time someone searches.
const RELATED = [
  ['anxiety', 'anxious', 'worry', 'worries', 'worried', 'worrying'], ['depression', 'depressed', 'downcast', 'despair', 'brokenhearted'],
  ['marriage', 'marry', 'married', 'husband', 'wife', 'wives'], ['money', 'riches', 'wealth', 'rich'], ['grief', 'grieve', 'mourn', 'mourning', 'sorrow'],
  ['healing', 'heal', 'healed', 'heals'], ['fear', 'afraid', 'fearful'], ['parenting', 'parents', 'children', 'fathers', 'mothers'], ['joy', 'joyful', 'rejoice'],
  ['anger', 'angry', 'wrath'], ['loneliness', 'lonely', 'alone', 'forsaken'], ['forgiveness', 'forgive', 'forgiven', 'forgiving', 'forgave'],
  ['prayer', 'pray', 'prayed', 'praying'], ['salvation', 'saved', 'savior'], ['patience', 'patient', 'patiently', 'endure'], ['death', 'die', 'died', 'dying', 'dead'],
  ['thankfulness', 'thankful', 'thanks', 'thanksgiving', 'gratitude', 'grateful'], ['temptation', 'tempted', 'tempt'], ['faith', 'believe', 'believed', 'trust'],
  ['strength', 'strong', 'strengthen'], ['courage', 'courageous', 'bold', 'boldness'], ['suffering', 'suffer', 'suffered', 'affliction', 'trials'],
  ['christmas', 'nativity', 'incarnation', 'manger', 'bethlehem'], ['easter', 'resurrection', 'risen'], ['work', 'labor', 'toil'], ['pride', 'proud', 'arrogant'],
  ['corrie', 'corey', 'cory', 'corie'], ['elizabeth', 'elisabeth'], ['elliot', 'elliott', 'eliot'], ['worship', 'praise'], ['wisdom', 'wise'], ['addiction', 'slave', 'enslaved', 'sober', 'drunkenness'], ['friendship', 'friend', 'friends'],
];
const SHORT_NAMES = { jn: 'john', mt: 'matthew', mk: 'mark', lk: 'luke', dt: 'deuteronomy', php: 'philippians', phlm: 'philemon', psalms: 'psalm', 'song of songs': 'song of solomon', jas: 'james', prv: 'proverbs' };

const plain = s => ` ${String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f’‘']/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;

// How many letters to change, add, leave out or swap with the next one to get from a to b.
function lettersOff(a, b) {
  let older = [], old = Array.from({ length: b.length + 1 }, (_, n) => n);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(old[j] + 1, row[j - 1] + 1, old[j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], older[j - 2] + 1);
    }
    older = old; old = row;
  }
  return old[b.length];
}

// Where a story's reference begins and ends: "Genesis 6:9-8:22", "Matthew 7:12".
function storyPlace(ref) {
  const m = /^(.+) (\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$/.exec(ref);
  return m ? { book: m[1], chapter: +m[2], from: +m[3], last: +(m[4] || m[2]), to: +(m[5] || m[3]) } : null;
}
const SMALL_WORDS = ['a', 'an', 'and', 'the', 'of', 'in', 'on', 'to', 'story', 'stories', 'bible'];

class Search {
  constructor() { this.verses = []; this.books = []; this.rows = []; this.stories = []; this.help = []; }
  // data/stories.txt: name | references, split by ";" | other words people might search for.
  loadStories(text) {
    this.stories = text.split('\n').filter(l => l.includes('|')).map(l => {
      const [name, refs, also = ''] = l.split('|');
      return { name, refs: refs.split(';').map(r => r.trim()), title: plain(name), look: plain(`${name} ${also} ${refs.replace(/[\d:;-]+/g, ' ')}`) };
    });
  }
  // data/help.json: hard things people look for help with, each with its words, passages, and talks.
  findHelp(q) {
    const look = plain(q);
    return this.help.filter(t => t.words.some(w => look.includes(plain(w).trimEnd())));
  }
  // Stories whose name or other words hold every word that was typed, those named by them first.
  findStories(q) {
    const words = plain(q).trim().split(' ').filter(w => w && !SMALL_WORDS.includes(w));
    if (!words.length) return [];
    const score = s => words.every(w => s.look.includes(` ${w}`)) ? 1 + words.filter(w => s.title.includes(` ${w}`)).length * 2 + (s.title.includes(plain(q)) ? 10 : 0) : 0;
    return this.stories.map(s => [s, score(s)]).filter(r => r[1]).sort((a, b) => b[1] - a[1]).map(r => r[0]);
  }
  loadBible(text, favourites = new Set()) {
    for (const line of text.split('\n')) {
      const m = /^(.+) (\d+):(\d+)\t(.*\S)/.exec(line);
      if (!m) continue;
      if (this.books.at(-1) !== m[1]) this.books.push(m[1]);
      const ref = `${m[1]} ${m[2]}:${m[3]}`;
      this.verses.push({ ref, book: m[1], chapter: +m[2], verse: +m[3], text: m[4], look: plain(m[4]), known: favourites.has(ref) });
    }
  }
  loadItems(items) {
    this.rows = items.map(i => ({ item: i, title: plain(i.title || i.quote), look: plain([i.title, i.quote, i.text, i.ref, i.source, i.theme, i.part, ...(i.genre || []), ...(i.links || []).map(l => l.name + ' ' + l.by), ...(i.stanzas || [])].join(' ')) }));
  }

  // "John 3:16", "1 cor 13", "Psalm 23:1-4" -> { book, chapter, from, to }
  reference(q) {
    const m = /^\s*([1-3]?\s*[a-z][a-z ]*?)\.?\s*(\d+)(?:\s*[:.]\s*(\d+)(?:\s*[-–]\s*(\d+))?)?\s*$/i.exec(q);
    if (!m) return null;
    let name = plain(m[1]).trim().replace(/^([1-3])\s*/, '$1 ');
    name = SHORT_NAMES[name] || name;
    const book = this.books.find(b => b.toLowerCase() === name) || this.books.find(b => b.toLowerCase().startsWith(name));
    if (!book || !this.chapter(book, +m[2]).length) return null;
    return { book, chapter: +m[2], from: +m[3] || 0, to: +m[4] || +m[3] || 0 };
  }
  chapter(book, n) { return this.verses.filter(v => v.book === book && v.chapter === n); }

  // "anxeity" -> "anxiety": each word that is nowhere to be found becomes the nearest known one, by one or two letters. null if there is none.
  nearest(q) {
    const known = new Map();
    for (const { look } of [...this.verses, ...this.rows]) for (const w of look.split(' ')) if (w.length > 2) known.set(w, (known.get(w) || 0) + 1);
    for (const w of RELATED.flat()) if (!known.has(w)) known.set(w, 1);
    const words = plain(q).trim().split(' ').filter(Boolean);
    const right = words.map(w => {
      if (known.has(w) || w.length < 4) return w;
      const most = w.length < 7 ? 1 : 2;
      let best = null, far = most + .6, often = 0;
      for (const [k, n] of known) {
        if (Math.abs(k.length - w.length) > most) continue;
        const d = lettersOff(w, k) + (w[0] === k[0] ? 0 : .5);  // the first letter is seldom the wrong one
        if (d < far || d === far && n > often) { best = k; far = d; often = n; }
      }
      return best || w;
    });
    return right.join(' ') === words.join(' ') ? null : right.join(' ');
  }

  // Every word must match, as itself or the start of a longer word. Related words count for less.
  // Results: { bible: [verse], items: [item], related: [word], marks: RegExp for highlighting }
  find(q) {
    const words = plain(q).trim().split(' ').filter(Boolean);
    if (!words.length) return { bible: [], items: [], related: [], marks: null };
    const related = new Set(), groups = words.map(w => {
      const others = w.length < 3 ? [] : RELATED.filter(g => g.includes(w)).flat().filter(o => !o.startsWith(w));
      others.forEach(o => related.add(o));
      return [w, others];
    });
    const phrase = words.join(' ');
    const score = look => {
      let s = 0;
      for (const [w, others] of groups) {
        if (look.includes(` ${w} `)) s += 4;
        else if (w.length > 1 && look.includes(` ${w}`)) s += 3;
        else if (others.some(o => look.includes(` ${o} `))) s += 1;
        else return 0;
      }
      return s + (words.length > 1 && look.includes(` ${phrase}`) ? 20 : 0);
    };
    const rank = (list, of) => list.map((x, n) => [x, of(x), n]).filter(r => r[1]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(r => r[0]);
    const bible = rank(this.verses, v => { const s = score(v.look); return s && s + (v.known ? 4 : 0); });
    const items = rank(this.rows, r => { const s = score(r.look); return s && s + score(r.title); }).map(r => r.item);
    const marks = new RegExp(`(?<![\\p{L}])(?:${words.filter(w => words.length === 1 || w.length > 1 && !SMALL_WORDS.includes(w)).concat([...related].map(o => o + '(?![\\p{L}])')).join('|')})[\\p{L}]*`, 'giu');
    return { bible, items, related: [...related].filter(o => bible.some(v => v.look.includes(` ${o} `)) || this.rows.some(r => r.look.includes(` ${o} `))), marks };
  }
}
if (typeof module !== 'undefined') module.exports = { Search, RELATED, storyPlace };
