// Bible reading plans. A plan is a list of days, and a day is a list of chapters. Nothing here depends on a date: the next day
// is the first one not marked done, so nobody is ever "behind". What is done stands in reader.plans, which linked devices share.
const Plans = {
  LIST: [
    { id: 'year', name: 'The Bible in a year', about: 'Genesis to Revelation in 365 days.' },
    { id: 'nt90', name: 'New Testament in 90 days', about: 'Matthew to Revelation, about three chapters a day.' },
    { id: 'wisdom', name: 'Psalms and Proverbs', about: 'Both books in 31 days, a chapter of Proverbs each day.' },
    { id: 'gospels', name: 'The four Gospels in 30 days', about: 'The life of Jesus in Matthew, Mark, Luke and John.' },
    { id: 'john', name: 'John in 21 days', about: 'One chapter a day. A good place to begin.' },
  ],
  // Cuts chapters, kept in order, into so many days of about as many verses each.
  split(chapters, days) {
    const out = [];
    let left = chapters.reduce((s, c) => s + c[2], 0), k = 0;
    for (let d = 0; d < days; d++) {
      const aim = left / (days - d), day = [];
      let have = 0;
      while (k < chapters.length && (!day.length || chapters.length - k > days - d - 1 && have + chapters[k][2] / 2 <= aim)) { have += chapters[k][2]; day.push(chapters[k].slice(0, 2)); k++; }
      left -= have; out.push(day);
    }
    return out;
  },
  // verses: every verse of the Bible in order, as { book, chapter }.
  days(id, verses) {
    const all = [];
    for (const v of verses) { const last = all.at(-1); if (last && last[0] === v.book && last[1] === v.chapter) last[2]++; else all.push([v.book, v.chapter, 1]); }
    const of = (...books) => all.filter(c => books.includes(c[0])), from = book => all.slice(all.findIndex(c => c[0] === book));
    if (id === 'year') return Plans.split(all, 365);
    if (id === 'nt90') return Plans.split(from('Matthew'), 90);
    if (id === 'wisdom') return Plans.split(of('Psalm'), 31).map((day, d) => [...day, ['Proverbs', d + 1]]);
    if (id === 'gospels') return Plans.split(of('Matthew', 'Mark', 'Luke', 'John'), 30);
    if (id === 'john') return of('John').map(c => [c.slice(0, 2)]);
    return [];
  },
  // "Genesis 1–3, Exodus 1"
  label(day, name = b => b) {
    const runs = [];
    for (const [book, n] of day) { const last = runs.at(-1); if (last && last[0] === book && last[2] === n - 1) last[2] = n; else runs.push([book, n, n]); }
    return runs.map(([book, a, b]) => `${name(book)} ${a}${b > a ? `–${b}` : ''}`).join(', ');
  },
  // The first day not done yet, counted from 1. 0 when all of them are.
  next(done, days) { const had = new Set(done); for (let d = 1; d <= days; d++) if (!had.has(d)) return d; return 0; },
};
if (typeof module !== 'undefined') module.exports = Plans;
