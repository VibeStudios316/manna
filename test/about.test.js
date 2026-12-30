// The public page about.html says the same as About in the app.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs');
const read = f => fs.readFileSync(`${__dirname}/../${f}`, 'utf8');
test('about.html holds every paragraph of About', () => {
  const said = [...read('app.js').match(/function aboutText\(\) \{([\s\S]*?)\n\}/)[1].matchAll(/<p>.*?<\/p>/g)].map(m => m[0]).filter(p => !p.includes('${') && !p.includes('<small>')), page = read('about.html');
  assert.ok(said.length > 4);
  for (const p of said) assert.ok(page.includes(p), p.slice(0, 60));
});
