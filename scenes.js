// Draws the landscape at the foot of each card. Every scene has fixed colours; the seed varies the hills.
const SCENES = {
  dawn:  { sky: '#f9c784', low: '#f28f5b', ink: '#3b1524', far: '#d9694f', mid: '#a93f4c', near: '#5f2142', orb: '#fff1cf' },
  water: { sky: '#bfe3e6', low: '#8cc9d2', ink: '#0d3440', far: '#5da3b3', mid: '#2f7a90', near: '#14505f', orb: '#fffbe8' },
  peaks: { sky: '#d9d3f0', low: '#f2b9b0', ink: '#2a1d4a', far: '#a193cb', mid: '#6d5da6', near: '#3a2c70', orb: '#fff4e6' },
  night: { sky: '#12283f', low: '#2b5670', ink: '#f4eedc', far: '#21465f', mid: '#17344a', near: '#0a1c2b', orb: '#f7ecc4' },
  wheat: { sky: '#fbe29a', low: '#f7c65b', ink: '#46250a', far: '#dd9a35', mid: '#b86f1e', near: '#7a4110', orb: '#fff8dc' },
  field: { sky: '#dcedc4', low: '#b4d99a', ink: '#17351f', far: '#7db873', mid: '#478b56', near: '#1f5638', orb: '#fffbe0' },
};
// The same places after sunset, for dark mode.
const DARK = {
  dawn:  { sky: '#2b1320', low: '#5a2533', ink: '#fbeadb', far: '#4b1f30', mid: '#371628', near: '#1c0a15', orb: '#f7d9a8' },
  water: { sky: '#0d2a33', low: '#1f5563', ink: '#e6f5f3', far: '#1b4a57', mid: '#123a46', near: '#071b22', orb: '#dff1e6' },
  peaks: { sky: '#1b1533', low: '#45366b', ink: '#f0eafa', far: '#372c5c', mid: '#281f47', near: '#110c22', orb: '#e6dcf5' },
  night: SCENES.night,
  wheat: { sky: '#2a1a0a', low: '#5f3d14', ink: '#faeccb', far: '#4c3010', mid: '#38230b', near: '#1a0f04', orb: '#f6dc96', grain: '#8a5f22' },
  field: { sky: '#11261a', low: '#2b5738', ink: '#eaf5dd', far: '#214a2e', mid: '#183823', near: '#0a1a10', orb: '#f0efc0' },
};
const SCENE_FOR = {
  hope: 'dawn', gospel: 'dawn', peace: 'water', forgiveness: 'water', grace: 'field', faith: 'field', strength: 'peaks',
  courage: 'peaks', comfort: 'night', wisdom: 'night', praise: 'wheat', gratitude: 'wheat', love: 'dawn',
};

function sceneFor(item) { return (document.documentElement.dataset.mode === 'dark' ? DARK : SCENES)[SCENE_FOR[item.theme] || 'dawn']; }

function drawScene(item) {
  const name = SCENE_FOR[item.theme] || 'dawn', c = sceneFor(item);
  let seed = 7;
  for (const ch of item.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const H = 400, W = Math.round(Math.max(440, Math.min(2400, H * innerWidth / (innerHeight * .36))));  // match the card, so nothing is cropped
  const ridge = (base, amp, n, fill, sharp) => {
    const p = Array.from({ length: n + 1 }, (_, i) => [i * W / n, base - amp * (i % 2 ? .55 + rnd() * .45 : rnd() * .45)]);
    let d = `M0 ${H}L0 ${p[0][1]}`;
    for (let i = 1; i <= n; i++) {
      const [x0, y0] = p[i - 1], [x, y] = p[i], m = (x0 + x) / 2;
      d += sharp ? `L${x} ${y}` : `C${m} ${y0} ${m} ${y} ${x} ${y}`;
    }
    return `<path d="${d}L${W} ${H}Z" fill="${fill}"/>`;
  };
  const ox = W * (.2 + rnd() * .45), oy = name === 'night' ? 60 : 130, r = name === 'night' ? 30 : 58;
  let s = `<circle cx="${ox}" cy="${oy}" r="${r * 1.9}" fill="${c.orb}" opacity=".25"/><circle cx="${ox}" cy="${oy}" r="${r}" fill="${c.orb}"/>`;
  if (name === 'night') for (let i = 0; i < W / 22; i++) s += `<circle cx="${rnd() * W}" cy="${rnd() * 210}" r="${1 + rnd() * 1.8}" fill="${c.orb}"/>`;
  if (name === 'water') {
    s += ridge(210, 90, 5, c.far) + `<path d="M0 215H${W}V${H}H0Z" fill="${c.mid}"/>`;
    for (let i = 0; i < 9; i++) { const w = 130 - i * 9 + rnd() * 40; s += `<rect x="${ox - w / 2 + (rnd() - .5) * 30}" y="${228 + i * 15}" width="${w}" height="4" rx="2" fill="${c.orb}" opacity="${.75 - i * .06}"/>`; }
    s += ridge(385, 60, 3, c.near);
  } else {
    const sharp = name === 'peaks';
    s += ridge(250, sharp ? 170 : 90, sharp ? 6 : 5, c.far, sharp) + ridge(310, sharp ? 140 : 80, sharp ? 5 : 4, c.mid, sharp);
    if (name === 'field') for (let i = 0; i < W / 110; i++) {
      const x = i * 110 + rnd() * 90, y = 262 + rnd() * 40, z = 14 + rnd() * 14;
      s += `<path d="M${x} 400V${y}" stroke="${c.near}" stroke-width="5"/><ellipse cx="${x}" cy="${y}" rx="${z}" ry="${z * 1.3}" fill="${c.near}"/>`;
    }
    s += ridge(380, 80, 3, c.near);
    if (name === 'wheat') for (let i = 0; i < W / 18; i++) {
      const x = i * 18 + rnd() * 10, h = 60 + rnd() * 60, t = H - h, k = (rnd() - .5) * 20;
      s += `<path d="M${x} ${H}Q${x} ${t + 30} ${x + k} ${t}" stroke="${c.grain || c.sky}" stroke-width="2.5" fill="none"/><ellipse cx="${x + k}" cy="${t - 8}" rx="5" ry="15" fill="${c.grain || c.sky}" transform="rotate(${k} ${x + k} ${t})"/>`;
    }
  }
  return `<svg class="scene" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${s}</svg>`;
}
