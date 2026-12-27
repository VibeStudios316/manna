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
  ['worship', 'praise'], ['wisdom', 'wise'], ['addiction', 'slave', 'enslaved', 'sober', 'drunkenness'], ['friendship', 'friend', 'friends'],
];
const SHORT_NAMES = { jn: 'john', mt: 'matthew', mk: 'mark', lk: 'luke', dt: 'deuteronomy', php: 'philippians', phlm: 'philemon', psalms: 'psalm', 'song of songs': 'song of solomon', jas: 'james', prv: 'proverbs' };

const plain = s => ` ${String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f’‘']/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;

class Search {
  constructor() { this.verses = []; this.books = []; this.rows = []; }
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
    const marks = new RegExp(`(?<![\\p{L}])(?:${words.filter(w => w.length > 1 || words.length === 1).concat([...related].map(o => o + '(?![\\p{L}])')).join('|')})[\\p{L}]*`, 'giu');
    return { bible, items, related: [...related].filter(o => bible.some(v => v.look.includes(` ${o} `)) || this.rows.some(r => r.look.includes(` ${o} `))), marks };
  }
}
if (typeof module !== 'undefined') module.exports = { Search, RELATED };
