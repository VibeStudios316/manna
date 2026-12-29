const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), crypto = require('crypto');
const { Taste, Played, proper } = require('../taste.js');

// The pages name every place they may load from. A script in the page itself runs only if its fingerprint is in that list.
for (const page of ['index.html', 'signin.html']) test(`${page} allows exactly its own inline scripts`, () => {
  const html = fs.readFileSync(`${__dirname}/../${page}`, 'utf8'), rule = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  const want = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`);
  const script = rule.match(/script-src ([^;]+)/)[1];
  assert.deepEqual(script.match(/'sha256-[^']+'/g), want);
  assert.doesNotMatch(script, /unsafe/);
  assert.doesNotMatch(html, /\son\w+="/);
});

const store = data => ({ getItem: k => data[k] ?? null, setItem(k, v) { data[k] = v; } });
test('damaged data on the device does not stop the app', () => {
  for (const bad of ['null', '[]', '3', '{', '{"votes":[],"saved":{},"days":5,"books":null,"topics":"x"}', '{"votes":{"a":null,"b":{"v":1}},"seen":7,"hidden":[1,null]}']) {
    const t = new Taste(store({ manna: bad }));
    assert.deepEqual(t.books, ['spurgeon'].slice(0, t.books.length || 1));
    t.visit(); t.sections(); t.streak();
    assert.deepEqual(new Played(store({ 'manna-played': bad })).list, []);
  }
});
test('the history takes only items with real web addresses', () => {
  const good = { id: 'c-1', kind: 'podcast', title: 'A', source: 'B', audio: 'https://example.org/a.mp3', year: 1910 };
  assert.ok(proper(good));
  for (const change of [{ kind: 'x' }, { kind: 'constructor' }, { audio: 'javascript:alert(1)' }, { link: 'data:text/html,x' }, { year: '<img>' }, { id: 3 }, { title: {} }]) assert.ok(!proper({ ...good, ...change }), JSON.stringify(change));
  assert.equal(new Played(store({ 'manna-played': JSON.stringify([{ item: good, when: 1 }, { item: { ...good, link: 'javascript:1' }, when: 2 }, null]) })).list.length, 1);
});
// A second animation of the same name silently replaces the first, which once made the word Manna vanish from the opening.
test('every animation in the stylesheet has its own name', () => {
  const names = [...fs.readFileSync(`${__dirname}/../style.css`, 'utf8').matchAll(/@keyframes ([\w-]+)/g)].map(m => m[1]);
  assert.deepEqual(names, [...new Set(names)]);
});
test('every script can be read by a browser', () => {
  const { Script } = require('node:vm'), fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..');
  for (const f of ['move', 'scenes', 'taste', 'search', 'youversion', 'link', 'app', 'sw']) new Script(fs.readFileSync(path.join(root, f + '.js'), 'utf8'), { filename: f + '.js' });
});
// The page runs all scripts in one room, so a name used at the top of two files stops the app.
test('no two scripts of the page use the same name', () => {
  const { Script } = require('node:vm'), html = fs.readFileSync(`${__dirname}/../index.html`, 'utf8');
  const files = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  assert.ok(files.length > 5);
  new Script(files.map(f => fs.readFileSync(`${__dirname}/../${f}`, 'utf8')).join('\n;\n'));
});
