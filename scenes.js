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

// The themes a person can pick on the Profile page. Each has four times of day, so the feed keeps changing colour,
// and the same four at night. The order of the colours is sky, low, ink, far, mid, near, orb.
const LOOKS = {
  landscapes: { name: 'Landscapes' },
  desert: { name: 'Desert', light: ['#fde3b3 #f8c98a #45210f #e8a765 #cf7f43 #7d3d1c #fff6dc', '#fbc9a0 #f29a74 #431729 #d5694b #a8443d #602331 #ffefcf', '#e3cfe6 #f3b7a4 #35194a #c08aa0 #8d5a82 #4a2a56 #fff2e0', '#cfe8e0 #f5dfae #17393a #e6b878 #c08a4c #6a4420 #fffae6'],
    dark: ['#2b190c #5f3a1a #fbe9cd #503115 #3a230e #1b0f05 #f7d99a', '#2e131a #63291f #fdeadb #54231e #3c1719 #1d090d #f8cfa0', '#201430 #4e2d4c #f3e8f7 #412743 #2e1a34 #150a1a #f0dcc8', '#10282a #4c4324 #eef5e6 #453a1f #322a17 #161207 #f5e5b0'] },
  mountain: { name: 'Mountain', light: ['#d6e6f2 #f4d6c2 #1b2f4a #a5bcd4 #6a8cb0 #274666 #fff8ea', '#f7d5cf #f3b39d #3b1d3f #c79bb7 #8d6a98 #46305f #fff3e2', '#d9ead9 #c3dcb8 #16352d #93b8a6 #558a78 #1f4d42 #fffde8', '#fbe3b0 #f3c07e #40260f #c7a07a #8f6c56 #4b3329 #fff8e0'],
    dark: ['#0f1f33 #2c4a68 #e8f0fa #274360 #1a304a #0a1522 #e9eef8', '#271629 #583a55 #f8e9f2 #4a3150 #34213b #170d1c #f5d9cf', '#0e231d #28503f #e7f5ec #234638 #173229 #081712 #e6f1cf', '#2a1d10 #5c4326 #faeed8 #4d3924 #36281a #18110a #f6dda6'] },
  ocean: { name: 'Ocean', light: ['#c6e6ee #9fd3e0 #0b3346 #6fb4c8 #3586a2 #124f69 #fffbe6', '#fcd2ae #f6a98b #3c1c3a #d0808a #7d5a8a #3a3364 #fff2d2', '#cdeee2 #a3ddce #0c3a36 #6cc0b2 #2f9488 #115a55 #fffde6', '#d3dcea #b4c3d8 #1a2b45 #8499b8 #526c93 #263d62 #fdf8ee'],
    dark: ['#0b2433 #1c5066 #e2f3f8 #1a475a #113445 #061721 #dcf0ee', '#2a1730 #5c3350 #fbe8ea #4b2c4b #302247 #130d22 #f8d3b0', '#0a2826 #1c554e #e2f6ef #194a44 #103633 #051917 #e0f3dc', '#141d2e #32455f #e9eef8 #2b3c55 #1d2b40 #0a111d #e5e9f0'] },
  space: { name: 'Space', light: ['#141a3a #38386e #f1eefc #4b4a8c #2b2d5e #0d1029 #f6e6b8', '#ddd6f5 #f3c9da #2a1c52 #b3a3e0 #7f6cc0 #3b2c7a #fff6e4', '#d0e8f0 #d8d4f4 #1a2b52 #9db4e0 #6280bf #2a407c #fffbe8', '#fbd5c6 #eeb3c4 #401a45 #d391b5 #9a5f9a #4f2a68 #fff4dc'],
    dark: ['#10142e #30305f #f1eefc #3e3d78 #24264f #0a0c20 #f6e6b8', '#17112e #3d2f63 #efeafb #473775 #241c40 #0e091d #efdff5', '#0b1730 #27406b #e6eefb #2c4a78 #172743 #070e1e #dcebf5', '#26112a #57304f #fae9f2 #5a3355 #311a31 #150816 #f8d6c2'] },
  animals: { name: 'Animals', light: ['#dfeec6 #bcdc9e #1b3518 #8abd74 #539556 #23562f #fffbe0', '#fbdfa4 #f6ba72 #42220c #d79a4c #a96b2e #63380f #fff6da', '#e2d6ee #f0bfc0 #2f1d46 #ab95c6 #76609f #3b2b66 #fff3e4', '#d2e7e4 #abd3cc #12383a #76b0aa #3f8482 #17514f #fffce8'],
    dark: ['#14261a #2f5836 #eaf5de #264b2e #1a3722 #0a1a0f #eeefc2', '#2a1b09 #5e4016 #faeccc #4c3412 #37250c #191004 #f6dc98', '#1d1632 #463868 #f0eafa #392e5a #291f45 #110c21 #e9daf0', '#0c2526 #1f5250 #e4f5f1 #1b4745 #123433 #061918 #dcf0e0'] },
};
let look = 'landscapes';
try { const l = localStorage.getItem('manna-look'); if (LOOKS[l]) look = l; } catch {}
const HOUR = { hope: 0, gospel: 1, peace: 2, forgiveness: 3, grace: 2, faith: 0, strength: 1, courage: 3, comfort: 2, wisdom: 3, praise: 1, gratitude: 0, love: 1 };

function sceneFor(item, theme = look) {
  const night = document.documentElement.dataset.mode === 'dark', set = LOOKS[theme][night ? 'dark' : 'light'];
  if (!set) return (night ? DARK : SCENES)[SCENE_FOR[item.theme] || 'dawn'];
  const [sky, low, ink, far, mid, near, orb] = set[HOUR[item.theme] || 0].split(' ');
  return { sky, low, ink, far, mid, near, orb };
}

// Small, still animals in one colour, standing at 0,0 and looking right.
const ANIMAL = {
  sheep: c => `<path d="M-11 -14V0M-5 -14V0M7 -14V0M13 -14V0" stroke="${c.near}" stroke-width="3.500"/><g fill="${c.orb}"><ellipse cy="-22" rx="20" ry="12"/><circle cx="-14" cy="-28" r="7"/><circle cx="-4" cy="-32" r="8"/><circle cx="7" cy="-31" r="8"/><circle cx="15" cy="-25" r="7"/></g><ellipse cx="24" cy="-28" rx="7.500" ry="5" fill="${c.near}" transform="rotate(24 24 -28)"/>`,
  deer: c => `<path d="M-22 -34C-10 -40 6 -37 13 -39L19 -56 14 -63 23 -61 34 -54 32 -50 25 -50 22 -32C21 -26 17 -24 16 -21L16.500 0H12.500L11 -20-12 -21-13 0H-17L-20 -20C-25 -24 -26 -30 -22 -34Z" fill="${c.near}"/><path d="M21 -60C17 -70 22 -77 19 -85M19.500 -72 11 -78M24 -60C26 -69 32 -73 33 -82M28 -69 37 -73" fill="none" stroke="${c.near}" stroke-width="2.500" stroke-linecap="round"/>`,
  rabbit: c => `<g fill="${c.near}"><path d="M-17 0C-20 -14 -10 -23 0 -21 9 -19 13 -10 13 0Z"/><circle cx="13" cy="-23" r="7.500"/><ellipse cx="8" cy="-38" rx="3" ry="10" transform="rotate(-12 8 -38)"/><ellipse cx="15" cy="-38" rx="3" ry="10" transform="rotate(8 15 -38)"/></g><circle cx="-18" cy="-6" r="4.500" fill="${c.orb}"/>`,
};

function drawScene(item, theme = look) {
  const name = theme === 'landscapes' ? SCENE_FOR[item.theme] || 'dawn' : theme, c = sceneFor(item, theme), dark = document.documentElement.dataset.mode === 'dark';
  let seed = 7;
  for (const ch of item.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const H = 400, W = Math.round(Math.max(440, Math.min(2400, H * innerWidth / (innerHeight * .36))));  // match the card, so nothing is cropped
  let line = [];  // the hill drawn last, for things that stand on it
  const ridge = (base, amp, n, fill, sharp) => {
    const p = Array.from({ length: n + 1 }, (_, i) => [i * W / n, base - amp * (i % 2 ? .55 + rnd() * .45 : rnd() * .45)]);
    line = p;
    let d = `M0 ${H}L0 ${p[0][1]}`;
    for (let i = 1; i <= n; i++) {
      const [x0, y0] = p[i - 1], [x, y] = p[i], m = (x0 + x) / 2;
      d += sharp ? `L${x} ${y}` : `C${m} ${y0} ${m} ${y} ${x} ${y}`;
    }
    return `<path d="${d}L${W} ${H}Z" fill="${fill}"/>`;
  };
  const ground = x => {  // how high the last hill is at x
    const i = Math.min(line.length - 1, Math.max(1, Math.ceil(x * (line.length - 1) / W))), [x0, y0] = line[i - 1], [x1, y1] = line[i];
    let a = 0, b = 1, t = .5;
    for (let k = 0; k < 14; k++, t = (a + b) / 2) (1.5 * t * (1 - t) + t ** 3 < (x - x0) / (x1 - x0) ? a = t : b = t);
    return y0 + (y1 - y0) * (3 * t * t - 2 * t ** 3);
  };
  const ox = W * (.2 + rnd() * .45), oy = name === 'night' ? 60 : 130, r = name === 'night' ? 30 : 58;
  let s = `<circle cx="${ox}" cy="${oy}" r="${r * 1.9}" fill="${c.orb}" opacity=".25"/><circle cx="${ox}" cy="${oy}" r="${r}" fill="${c.orb}"/>`;
  if (name === 'night') for (let i = 0; i < W / 22; i++) s += `<circle cx="${rnd() * W}" cy="${rnd() * 210}" r="${1 + rnd() * 1.8}" fill="${c.orb}"/>`;
  if (name === 'desert') {
    for (let x = -40 + rnd() * 60; x < W; x += 210 + rnd() * 150) {  // flat rocks far away
      const w = 90 + rnd() * 90, t = 150 + rnd() * 50;
      s += `<path d="M${x} 300L${x + 16} ${t + 34}H${x + 26}L${x + 32} ${t}H${x + w}L${x + w + 8} ${t + 34}H${x + w + 18}L${x + w + 36} 300Z" fill="${c.far}"/>`;
    }
    s += ridge(290, 60, 4, c.mid);
    for (let x = 40 + rnd() * 120; x < W - 30; x += 170 + rnd() * 190) {
      const y = ground(x) + 14, h = 58 + rnd() * 46, a = h * .45, k = rnd() < .5 ? 1 : -1;
      s += `<path d="M${x} ${y}V${y - h}M${x} ${y - a * .7}h${18 * k}v${-a * .8}M${x} ${y - a * 1.1}h${-16 * k}v${-a * .6}" fill="none" stroke="${c.near}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    s += ridge(385, 70, 3, c.near);
  } else if (name === 'mountain') {
    const range = (base, tall, gap, fill, snow) => {
      let out = '';
      for (let x = -gap * rnd(); x < W + gap * .6; x += gap * (.75 + rnd() * .5)) {
        const h = tall * (.65 + rnd() * .35), w = h * .95, t = base - h, f = .3, at = (k, q) => `${x + w * k * q} ${t + h * q}`;
        out += `<path d="M${x - w} ${H}V${base}L${x} ${t}L${x + w} ${base}V${H}Z" fill="${fill}"/>`;
        if (snow) out += `<path d="M${x} ${t}L${at(1, f)}L${at(.35, f * .78)}L${at(.05, f * 1.15)}L${at(-.4, f * .8)}L${at(-1, f)}Z" fill="${c.orb}" opacity=".85"/>`;
      }
      return out;
    };
    s += range(300, 220, 190, c.far, true) + range(350, 150, 170, c.mid) + ridge(385, 55, 3, c.near);
    for (let x = rnd() * 40; x < W; x += 26 + rnd() * 60) {
      const y = ground(x) + 10, h = 40 + rnd() * 34, w = h * .3;
      s += `<path d="M${x} ${y - h}l${w * .6} ${h * .36}h${-w * .25}l${w * .5} ${h * .34}h${-w * .3}l${w * .5} ${h * .3}h${-w * 2.1}l${w * .5} ${-h * .3}h${-w * .3}l${w * .5} ${-h * .34}h${-w * .25}Z" fill="${c.near}"/>`;
    }
  } else if (name === 'ocean') {
    const boat = rnd() < .55, bx = ox < W / 2 ? W * .78 : W * .2;
    if (!boat) s += ridge(222, 60, 4, c.far);
    s += `<path d="M0 210H${W}V${H}H0Z" fill="${c.far}"/>`;
    for (let i = 0; i < 5; i++) { const w = 120 - i * 12 + rnd() * 40; s += `<rect x="${ox - w / 2 + (rnd() - .5) * 26}" y="${220 + i * 13}" width="${w}" height="4" rx="2" fill="${c.orb}" opacity="${.8 - i * .1}"/>`; }
    if (boat) s += `<g transform="translate(${bx} 236)"><path d="M-30 -10H32L22 6H-20Z" fill="${c.near}"/><path d="M2 -16V-78L34 -16Z" fill="${c.orb}"/><path d="M-3 -16V-66L-26 -16Z" fill="${c.orb}" opacity=".75"/></g>`;
    const waves = (y, w, h, fill) => {
      let d = `M${-w * rnd()} ${y}`;
      for (let x = -w; x < W + w * 2; x += w) d += `q${w * .25} ${-h} ${w * .5} 0t${w * .5} 0`;
      return `<path d="${d}V${H}H${-w}Z" fill="${fill}"/>`;
    };
    s += waves(290, 150, 26, c.mid) + `<g opacity=".55">${waves(325, 190, 30, c.near)}</g>` + waves(362, 230, 32, c.near);
  } else if (name === 'space') {
    s = '';
    for (let i = 0; i < W / 12; i++) s += `<circle cx="${rnd() * W}" cy="${rnd() * 300 - 20}" r="${1 + rnd() * 1.9}" fill="${c.orb}" opacity="${.5 + rnd() * .5}"/>`;
    const R = 46 + rnd() * 16, py = 120, qx = ox < W * .42 ? ox + W * .4 : ox - W * .28, q = 13 + rnd() * 9, tilt = -24 + rnd() * 12;
    const half = (sweep, w) => `<path d="M${-R * 1.75} 0A${R * 1.75} ${R * .42} 0 0 ${sweep} ${R * 1.75} 0" fill="none" stroke="${dark ? c.orb : c.mid}" stroke-width="${w}"/>`;
    s += `<g transform="translate(${ox} ${py}) rotate(${tilt})">${half(1, 7)}<circle r="${R}" fill="${c.orb}"/><path d="M${-R * .94} ${-R * .34}Q0 ${-R * .1} ${R * .94} ${-R * .34}L${R} 0Q0 ${R * .26} ${-R} 0Z" fill="${c.far}" opacity=".55"/>${half(0, 7)}</g>`
      + `<circle cx="${qx}" cy="${190 + rnd() * 30}" r="${q}" fill="${c.far}"/>` + ridge(320, 60, 4, c.mid);
    for (let x = 30 + rnd() * 50; x < W; x += 90 + rnd() * 90) { const w = 14 + rnd() * 16; s += `<ellipse cx="${x}" cy="${ground(x) + 26 + rnd() * 10}" rx="${w}" ry="${w * .3}" fill="${c.near}" opacity=".4"/>`; }
    s += ridge(385, 50, 3, c.near);
  } else if (name === 'animals') {
    s += ridge(255, 80, 5, c.far);  // the animals stand here, clear of the buttons
    const kind = ['sheep', 'deer', 'rabbit', 'birds'][HOUR[item.theme] || 0];
    if (kind === 'birds' || rnd() < .4) for (let i = 0, n = kind === 'birds' ? 6 : 3, x0 = ox < W / 2 ? W * .6 : W * .1; i < n; i++) {
      const w = 9 + rnd() * 5;
      s += `<path d="M${x0 + i * 24 + rnd() * 12} ${70 + Math.abs(i - 2) * 16 + rnd() * 10}q${w * .5} ${-w * .7} ${w} 0q${w * .5} ${-w * .7} ${w} 0" fill="none" stroke="${dark ? c.orb : c.near}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    if (kind !== 'birds') for (let i = 0, n = kind === 'deer' ? 2 : 3, x = W * (.14 + rnd() * .2); i < n && x < W - 30; i++, x += (kind === 'deer' ? 110 : 80) + rnd() * 60)
      s += `<g transform="translate(${x} ${ground(x) + (kind === 'sheep' ? 42 : 3)}) scale(${(rnd() < .5 ? -1 : 1) * (i ? .82 : 1)} ${i ? .82 : 1})">${ANIMAL[kind](c)}</g>`;
    s += ridge(330, 50, 4, c.mid) + ridge(385, 45, 3, c.near);
  } else if (name === 'water') {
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
