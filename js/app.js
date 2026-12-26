/* SCREENS. All the judgement lives in engine.js; this file only asks it questions and draws the answers. */
(function () {
  const E = Engine, $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const byId = Object.fromEntries(SPOTS.map(s => [s.id, s]));
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS_SHOWN = 7, SHORE_HOURS = [4, 21];

  /* ------------------------------------------------------------- saved choices */
  const PREFS_KEY = 'fishing-prefs';
  const prefs = { spots: [], region: '' };
  try { const p = JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; prefs.spots = p.spots || []; prefs.region = p.region || ''; } catch (e) { /* nothing saved */ }
  prefs.spots = prefs.spots.filter(id => byId[id]);
  const save = () => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) { /* private browsing */ } };

  /* --------------------------------------------------------------------- time */
  // South African time whatever the phone is set to. SAST is UTC+2 all year.
  const nowSA = () => new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 16);
  const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
  const weekday = d => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-ZA', { weekday: 'short', timeZone: 'UTC' });
  const nice = d => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]}`;
  const dayName = d => d === nowSA().slice(0, 10) ? 'Today' : d === addDays(nowSA().slice(0, 10), 1) ? 'Tomorrow' : weekday(d);
  let day = 0, search = '', reorder = false;
  const opened = new Map();   // which fold-outs are open, so a redraw leaves them alone
  const date = () => addDays(nowSA().slice(0, 10), day);

  /* --------------------------------------------------- one spot on one day */
  const STALE_MS = 24 * 3600e3;
  function look(spot, d) {
    const f = Data.stored(spot.id);
    if (!f) return null;
    if (!f.tagged) { f.turns = E.tagTides(f.hours); f.tideUp = E.tideOffset(spot, f.hours); Object.defineProperty(f, 'tagged', { value: true }); }
    const now = nowSA(), sun = f.sun[d];
    const all = f.hours.filter(h => h.time.startsWith(d));
    const left = all.filter(h => h.time.slice(0, 13) >= now.slice(0, 13));
    const shoreHours = left.filter(h => { const x = E.hourOf(h.time); return x >= SHORE_HOURS[0] && x <= SHORE_HOURS[1]; });
    const light = sun ? left.filter(h => h.time >= sun.rise.slice(0, 16) && h.time <= sun.set.slice(0, 16)) : [];
    const shore = E.shoreDay(spot, shoreHours, f.hours, sun);
    let kayak = E.kayakDay(spot, light);
    // an old forecast is fine for planning a beach session, but not for going out through the surf
    if (Date.now() - f.at > STALE_MS && spot.launch) kayak = { status: 'unknown', title: "Can't say", old: true, reasons: [], hours: [] };
    let fish;   // slow to work out, and the All Spots list never asks for it
    return { spot, f, d, sun, all, shore, kayak, get fish() { return fish ||= bites(spot, d, E.fishDay(spot, shoreHours, f.hours, sun, SPECIES), kayak); }, turns: f.turns.filter(t => t.time.startsWith(d)) };
  }

  // an offshore wind says it all, so the plain wind reading is left out beside it
  const reasons = (k, n) => k.reasons.filter(r => r.key !== 'wind' || !k.reasons.some(x => x.key === 'off')).slice(0, n).map(r => r.text);
  const kayakWhy = (k, n = 1) => k.status === 'none' ? 'Fish this one from the beach'
    : k.old ? 'The forecast is more than a day old. Refresh it first'
    : k.status === 'unknown' ? 'Part of the forecast is missing'
    : k.reasons[0] ? cap(reasons(k, n).join(', and ')) : 'Try tomorrow';
  const shoreLine = s => s.unsafe ? s.unsafe : s.window ? `Best ${s.window.from} to ${s.window.to}` : s.status === 'over' ? 'Try tomorrow' : 'Part of the forecast is missing';
  const MARK = { go: '✓', best: '✓', care: '!', low: '–', no: '✕', unknown: '?', over: '–', none: '–' };
  const badge = (cls, text) => `<span class="badge ${cls}"><i aria-hidden="true">${MARK[cls] || '–'}</i>${esc(text)}</span>`;
  /* Every fish for the spot, most likely first. A `target` fish is listed even out of season. */
  function bites(spot, d, list, kayak) {
    const missing = list.length ? (spot.target || []).filter(id => !list.some(x => x.fish.id === id)).map(id => SPECIES.find(f => f.id === id)) : [];
    return E.fishOrder([...list, ...missing.map(f => ({ fish: f, score: 0, season: 0, time: null, hits: [], plus: [], minus: [], closed: E.inClosed(f, d) }))], kayak.status);
  }
  const noBoat = (x, k) => x.fish.from === 'kayak' && !['go', 'care'].includes(k.status);
  const chance = (x, k) => x.closed ? { label: 'Closed season', cls: 'no' } : noBoat(x, k) ? { label: k.status === 'unknown' ? "Can't say" : 'No launch', cls: k.status === 'unknown' ? 'unknown' : 'low' } : E.fishBand(x.score);
  const short = f => f.name.replace(/ \(.*/, '');
  const SEASON_WORDS = ['Not the season', 'Slow time of year', 'Fair time of year', 'Peak season'];

  let problem = null, from = '#/';   // the last failed load, and where a spot page goes back to

  /* ------------------------------------------------------------------- pieces */
  const dayTabs = () => Array.from({ length: DAYS_SHOWN }, (_, i) => {
    const d = addDays(nowSA().slice(0, 10), i);
    return `<button type="button" data-day="${i}" aria-pressed="${i === day}" aria-label="${weekday(d)} ${nice(d)}"><span>${i ? weekday(d) : 'Today'}</span><b>${+d.slice(8)}</b></button>`;
  }).join('');

  /* Fold-out. `key` is what `opened` remembers it by. */
  const fold = (key, cls, summary, body, open = false) =>
    `<details class="${cls}" data-key="${key}" ${opened.get(key) ?? open ? 'open' : ''}><summary>${summary}</summary><div class="more">${body}</div></details>`;

  const span = w => w ? `${w.from} to ${w.to}` : '';

  const star = s => { const on = prefs.spots.includes(s.id); return `<button type="button" class="star" data-save="${s.id}" aria-pressed="${on}" aria-label="Keep ${esc(s.name)} on Home">${on ? '★' : '☆'}</button>`; };
  const say = (cls, text) => `<p class="say"><i class="mark ${cls}" aria-hidden="true">${MARK[cls] || '–'}</i><span>${esc(text)}</span></p>`;
  const low = t => t.charAt(0).toLowerCase() + t.slice(1);

  /* A bar for each hour on the beach: taller and greener is better. Hours that are past stay empty. */
  function bars(v) {
    const at = new Map(v.shore.hours.map(x => [E.hourOf(x.h.time), x]));
    return `<div class="bars" aria-hidden="true">${Array.from({ length: SHORE_HOURS[1] - SHORE_HOURS[0] + 1 }, (_, i) => {
      const x = at.get(SHORE_HOURS[0] + i);
      return x ? `<i class="${x.unsafe ? 'no' : E.shoreBand(x.score).cls}" style="height:${Math.round(E.clamp(x.score ?? 1, 1, 10) * 10)}%"></i>` : '<i class="blank"></i>';
    }).join('')}</div>`;
  }

  /* One spot in a list. Home adds the fish, and the arrows while reordering. */
  function spotRow(spot, { home = false, first, last } = {}) {
    const v = look(spot, date()), { shore: s, kayak: k } = v || {};
    const beach = v && (s.unsafe || s.status === 'over' ? s.title : `Beach ${s.status === 'unknown' ? "can't say" : low(s.title)}`);
    const boat = v && spot.launch && { go: `Kayak can launch, ${span(k.window)}`, care: `Kayak with care, ${span(k.window)}`, no: 'No kayak launch', unknown: "Kayak, can't say", over: 'Kayak, too late today' }[k.status];
    const top = home && v && v.fish.find(x => !x.closed && !noBoat(x, k) && x.score >= 5);
    const mine = home && v ? v.fish.filter(x => (spot.target || []).includes(x.fish.id) && x !== top) : [];
    const fishLine = x => `${short(x.fish)}: ${low(chance(x, k).label)}`;
    return `<article class="row">${star(spot)}<div class="main"><h3><a href="#/spot/${spot.id}">${esc(spot.name)}</a></h3>
        ${v ? `${say(s.status, beach)}${boat ? say(k.status, boat) : ''}${top ? `<p class="bite">Best bet: ${esc(short(top.fish))}</p>` : ''}${mine.map(x => `<p class="bite">${esc(fishLine(x))}</p>`).join('')}`
          : `<p class="muted">${problem ? 'No forecast yet' : 'Getting the forecast…'}</p>`}</div>
      ${home && reorder ? `<div class="move"><button type="button" data-move="-1" data-id="${spot.id}" aria-label="Move ${esc(spot.name)} up" ${first ? 'disabled' : ''}>▲</button><button type="button" data-move="1" data-id="${spot.id}" aria-label="Move ${esc(spot.name)} down" ${last ? 'disabled' : ''}>▼</button></div>`
        : v ? `<div class="side">${bars(v)}<b>${s.window && !s.unsafe ? `${s.window.from}–${s.window.to}` : ''}</b></div>` : ''}</article>`;
  }
  const BARS = `<p class="small">Bars show the beach from ${String(SHORE_HOURS[0]).padStart(2, '0')}:00 to ${SHORE_HOURS[1]}:00. Taller is better.</p>`;

  /* The tide through the day. Drag along it to read any hour. */
  let charts = [];
  function tideChart(v, now) {
    const pts = v.all.filter(p => E.ok(p.tide)), up = v.f.tideUp;
    if (pts.length < 4 || up == null) return '<p>No tide reading for this day.</p>';
    const W = 360, H = 214, L = 42, R = 8, T = 24, B = 24, LABEL = 40;   // LABEL: room for a time and a height above a high and below a low
    const vs = pts.map(p => p.tide), lo = Math.min(...vs), hi = Math.max(...vs), metres = h => `${Math.max(0, h + up).toFixed(1)} m`;
    const t0 = E.mins(pts[0].time), t1 = E.mins(pts[pts.length - 1].time);
    const x = t => L + (t - t0) / (t1 - t0) * (W - L - R), y = h => T + LABEL + (hi - h) / ((hi - lo) || 1) * (H - T - B - 2 * LABEL);
    charts.push({ pts, x, y, read: p => `${p.time.slice(11, 16)}: ${metres(p.tide)}`, v: p => p.tide });
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(E.mins(p.time)).toFixed(1)} ${y(p.tide).toFixed(1)}`).join('');
    const nowX = day === 0 ? x(E.mins(now)) : null, grid = [0, 0.5, 1, 1.5, 2, 2.5].filter(g => y(g - up) >= T && y(g - up) <= H - B);
    const seen = v.turns.filter(m => x(m.mins) >= L && x(m.mins) <= W - R);
    return `<figure class="chart" data-chart="${charts.length - 1}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${seen.map(t => `${t.type} tide ${t.time.slice(11)}, ${metres(t.v)}`).join('; ')}">
        <path class="water" d="${path}L${W - R} ${H - B}L${L} ${H - B}Z"/>
        ${grid.map(g => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(g - up)}" y2="${y(g - up)}"/><text x="${L - 5}" y="${y(g - up) + 4}" text-anchor="end">${g.toFixed(1)} m</text>`).join('')}
        ${nowX != null ? `<line class="now" x1="${nowX}" x2="${nowX}" y1="${T - 8}" y2="${H - B}"/><text x="${E.clamp(nowX, L + 8, W - 16)}" y="${T - 13}" text-anchor="middle">Now</text>` : ''}
        <path class="curve" d="${path}"/>
        ${seen.map(m => { const px = x(m.mins), py = y(E.clamp(m.v, lo, hi)), tx = E.clamp(px, L + 20, W - 24), ty = m.type === 'High' ? py - 26 : py + 20; return `<circle class="dot" cx="${px}" cy="${py}" r="4"/><text class="strong halo" x="${tx}" y="${ty}" text-anchor="middle">${metres(m.v)}<tspan x="${tx}" dy="16">${m.time.slice(11, 16)}</tspan></text>`; }).join('')}
        <g class="cursor" hidden><line y1="${T}" y2="${H - B}"/><circle r="5"/></g>
        ${pts.filter(p => +p.time.slice(11, 13) % 6 === 0).map(p => `<text x="${E.clamp(x(E.mins(p.time)), 18, W - 18)}" y="${H - 6}" text-anchor="middle">${p.time.slice(11, 16)}</text>`).join('')}
      </svg><figcaption></figcaption></figure>`;
  }
  /* Pressure from two days before to a day after. What is still to come is dashed. */
  function pressureChart(hours, i, cycle, isNow) {
    const pts = hours.slice(Math.max(0, i - 48), i + 25).filter(h => E.ok(h.press));
    const W = 360, H = 190, L = 34, R = 8, T = 26, B = 26, at = hours[i];
    const vs = pts.map(p => p.press), mid = (Math.min(...vs) + Math.max(...vs)) / 2;
    const half = Math.max(5, (Math.max(...vs) - Math.min(...vs)) / 2 + 1.5), lo = mid - half * 1.35, hi = mid + half;   // never so tight that a small wobble looks like a front
    const t0 = E.mins(pts[0].time), t1 = E.mins(pts[pts.length - 1].time);
    const x = t => L + (E.mins(t) - t0) / (t1 - t0) * (W - L - R), y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    charts.push({ pts, x: t => L + (t - t0) / (t1 - t0) * (W - L - R), y, v: p => p.press, read: p => `${weekday(p.time.slice(0, 10))} ${p.time.slice(11, 16)}: ${p.press.toFixed(0)} hPa` });
    const path = list => list.map((p, k) => `${k ? 'L' : 'M'}${x(p.time).toFixed(1)} ${y(p.press).toFixed(1)}`).join('');
    const step = hi - lo > 22 ? 10 : 5, grid = []; for (let g = Math.ceil(lo / step) * step; g <= hi; g += step) grid.push(g);
    const days = [...new Set(pts.map(p => p.time.slice(0, 10)))].map(d => { const own = pts.filter(p => p.time.startsWith(d)); return { d, a: x(own[0].time), b: x(own[own.length - 1].time), full: own[0].time.endsWith('T00:00') }; });
    const nx = x(at.time);
    return `<figure class="chart" data-chart="${charts.length - 1}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Pressure from ${Math.min(...vs).toFixed(0)} to ${Math.max(...vs).toFixed(0)} hPa. ${cycle.turns.filter(t => t.time >= pts[0].time && t.time <= pts[pts.length - 1].time).map(t => `${t.type} of ${t.v.toFixed(0)} ${when(t.time)}`).join(', ')}">
        ${grid.map(g => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(g)}" y2="${y(g)}"/><text x="${L - 5}" y="${y(g) + 4}" text-anchor="end">${g}</text>`).join('')}
        ${days.map(o => `${o.full && o.a > L ? `<line class="grid" x1="${o.a}" x2="${o.a}" y1="${T}" y2="${H - B}"/>` : ''}${o.b - o.a > 34 ? `<text x="${(o.a + o.b) / 2}" y="${H - 7}" text-anchor="middle">${weekday(o.d)}</text>` : ''}`).join('')}
        <line class="now" x1="${nx}" x2="${nx}" y1="${T - 6}" y2="${H - B}"/><text class="strong" x="${nx}" y="${T - 11}" text-anchor="middle">${isNow ? 'Now' : `${weekday(at.time.slice(0, 10))} ${at.time.slice(11, 16)}`}</text>
        <path class="curve" d="${path(pts.filter(p => p.time <= at.time))}"/><path class="curve ahead" d="${path(pts.filter(p => p.time >= at.time))}"/>
        ${cycle.turns.filter(t => t.time >= pts[0].time && t.time <= pts[pts.length - 1].time).map(t => { const px = x(t.time), py = y(t.v); return `<circle class="turn" cx="${px}" cy="${py}" r="4"/>${Math.abs(px - nx) < 34 && t.type === 'High' && py < T + 14 ? '' : `<text class="strong" x="${E.clamp(px, L + 18, W - 24)}" y="${py + (t.type === 'High' ? -9 : 19)}" text-anchor="middle">${t.type}</text>`}`; }).join('')}
        <circle class="dot" cx="${nx}" cy="${y(at.press)}" r="6"/>
        <g class="cursor" hidden><line y1="${T}" y2="${H - B}"/><circle r="5"/></g>
      </svg><figcaption></figcaption></figure>`;
  }

  /* "Thursday afternoon", as near as a pressure turn can be called */
  const when = t => { const h = E.hourOf(t), d = t.slice(0, 10), today = nowSA().slice(0, 10), part = h < 5 ? 'early' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
    const name = d === today ? 'today' : d === addDays(today, 1) ? 'tomorrow' : d === addDays(today, -1) ? 'yesterday' : `on ${weekday(d)}`;
    return part === 'early' ? `early ${name}` : d === today ? part === 'evening' ? 'this evening' : `this ${part}` : `${name} ${part}`; };

  function pressureBox(v, isNow) {
    const hs = v.f.hours, want = isNow ? `${nowSA().slice(0, 13)}:00` : `${v.d}T${v.shore.window ? v.shore.window.from : '12:00'}`, i = hs.findIndex(h => h.time === want);
    const c = i < 0 ? null : E.pressureCycle(hs, i);
    if (!c) return '<section><h3>Pressure</h3><p>Part of the forecast is missing.</p></section>';
    const TITLE = { high: 'At a high', low: 'At a low', rising: 'Rising', falling: 'Falling', steady: 'Steady' };
    const moving = c.phase === 'rising' || c.phase === 'falling', moved = c.prev ? Math.round(Math.abs(c.now - c.prev.v)) : 0;
    const back = moving && c.prev && moved ? `${c.phase === 'rising' ? 'Up' : 'Down'} ${moved} hPa since the ${c.prev.type.toLowerCase()} ${when(c.prev.time)}.` : '';
    // at a turn, the one to look forward to is the next of the other kind
    const next = moving ? c.next : c.turns.find(t => t.time > want && t.type.toLowerCase() !== c.phase);
    const ahead = next ? `The next ${next.type.toLowerCase()} is due ${when(next.time)}, about ${next.v.toFixed(0)} hPa.` : c.phase === 'steady' ? 'No high or low passing.' : '';
    return `<section><h3>Pressure</h3><p class="verdict"><strong>${TITLE[c.phase]}</strong><span>${c.now.toFixed(0)} hPa</span></p>
      <p>${[back, ahead].filter(Boolean).join(' ')}</p>${pressureChart(hs, i, c, isNow)}
      <p class="small">Pressure counts for little in the ratings. The wind and sea that come with it matter more.</p></section>`;
  }

  function wireCharts(root) {
    root.querySelectorAll('.chart').forEach(el => {
      const c = charts[+el.dataset.chart], svg = el.querySelector('svg'), cur = el.querySelector('.cursor'), out = el.querySelector('figcaption');
      const rest = out.textContent = 'Drag along the curve to read any hour';
      const move = e => {
        const box = svg.getBoundingClientRect(), px = (e.clientX - box.left) / box.width * 360;
        const p = c.pts.reduce((a, b) => Math.abs(c.x(E.mins(b.time)) - px) < Math.abs(c.x(E.mins(a.time)) - px) ? b : a), X = c.x(E.mins(p.time));
        cur.removeAttribute('hidden');
        cur.querySelector('line').setAttribute('x1', X); cur.querySelector('line').setAttribute('x2', X);
        cur.querySelector('circle').setAttribute('cx', X); cur.querySelector('circle').setAttribute('cy', c.y(c.v(p)));
        out.textContent = c.read(p);
      };
      svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move);
      svg.addEventListener('pointerleave', () => { cur.setAttribute('hidden', ''); out.textContent = rest; });
    });
  }

  /* Beach and kayak against the same clock. Hours that are past, or dark for the kayak, stay blank. */
  function clock(v) {
    const span = Array.from({ length: SHORE_HOURS[1] - SHORE_HOURS[0] + 1 }, (_, i) => String(SHORE_HOURS[0] + i).padStart(2, '0'));
    const row = (name, list, judge) => {
      const at = new Map(list.map(x => [x.h.time.slice(11, 13), judge(x)]));
      return `<p class="who">${name}</p><div class="strip" role="img" aria-label="${name} by the hour: ${esc([...at].map(([t, [, word]]) => `${t}:00 ${word}`).join(', '))}">${span.map(t => at.has(t) ? `<i class="${at.get(t)[0]}">${MARK[at.get(t)[0]]}</i>` : '<i class="blank"></i>').join('')}</div>`;
    };
    const beach = x => { const b = E.shoreBand(x.score); return x.unsafe ? ['no', 'unsafe'] : [b.cls, b.label.toLowerCase()]; };
    const boat = x => [['go', 'fine'], ['care', 'take care'], ['no', 'no']][x.level] || ['unknown', 'no reading'];
    if (!v.shore.hours.length) return '';
    return `<section class="clock"><h3>Through the day</h3>${row('Beach', v.shore.hours, beach)}${v.spot.launch && v.kayak.hours.length ? row('Kayak', v.kayak.hours, boat) : ''}
      <div class="axis" aria-hidden="true">${span.map(t => `<span>${+t % 3 === 0 ? t : ''}</span>`).join('')}</div>
      <p class="small">✓ good, ! fair or take care, – slow, ✕ poor or unsafe</p></section>`;
  }

  const season = (f, region, month) => `<div class="cal" role="img" aria-label="Season: ${MONTHS.map((m, i) => `${m} ${['none', 'slow', 'fair', 'peak'][+f.season[region][i]]}`).join(', ')}">${MONTHS.map((m, i) =>
    `<span class="s${f.season[region][i]}${i + 1 === month ? ' this' : ''}"><i></i>${m[0]}</span>`).join('')}</div>`;

  function rules(f, spot) {
    const west = f.west && spot && spot.lon < 20.0 ? f.west : f;
    const bits = [];
    if (f.release) bits.push('Catch and release');
    else {
      bits.push(west.size ? `Minimum ${west.size} cm` : 'No minimum size', `${west.bag} a day`);
      if (!spot && f.limitNote) bits.push(f.limitNote);
    }
    (f.closed || []).length && bits.push(f.id === 'galjoen' ? 'Closed 15 October to end of February' : f.closed.map(c => `Closed ${c[1]} ${MONTHS[c[0] - 1]} to ${c[3]} ${MONTHS[c[2] - 1]}`).join(', '));
    return bits.join('. ');
  }

  function fishRow(x, v) {
    const f = x.fish, b = chance(x, v.kayak), byBoat = f.from === 'kayak', k = v.kayak;
    const good = x.hits.filter(h => h.add > 0).map(h => h.why), bad = x.hits.filter(h => h.add < 0).map(h => h.why);
    const mix = cap(x.plus.join(' and ')), but = x.minus[0];
    const text = [...good, ...bad, mix ? `${mix}${but ? `, but ${but}` : ''}.` : but ? `${cap(but)}.` : ''].filter(Boolean);
    const from = byBoat ? 'From the kayak' : f.from === 'both' && v.spot.launch ? 'Beach or kayak' : 'From the beach';
    // a kayak fish is only worth a time you can be out there
    const time = x.time && (!byBoat || (k.window && x.time >= k.window.from && x.time <= k.window.to)) ? `, best about ${x.time}` : '';
    const sub = x.closed ? 'Closed season. Any you hook must go back' : noBoat(x, k) ? k.status === 'unknown' ? 'Kayak only, and the launch forecast is missing' : 'Kayak only, and no launch this day' : from + time;
    return fold(`${v.spot.id}-${f.id}`, 'fish', `<span class="fname">${esc(f.name)}</span>${badge(b.cls, b.label)}<span class="fsub">${sub}</span>`,
      `${text.map(t => `<p>${esc(t)}</p>`).join('')}
        ${season(f, v.spot.region, +v.d.slice(5, 7))}<p class="small">${SEASON_WORDS[+f.season[v.spot.region][+v.d.slice(5, 7) - 1]]}. Tall bars are the best months.</p>
        <p>${esc(f.tip)}</p><p><b>Bait:</b> ${esc(f.bait)}</p><p><b>Rules:</b> ${esc(rules(f, v.spot))}</p>`);
  }

  /* ------------------------------------------------------------------ screens */
  const EARLY = 'This far ahead is an early guess. Look again the day before.';
  const early = () => day >= 4 ? `<p>${EARLY}</p>` : '';

  /* Shown in place of a forecast that would not load. */
  function trouble(spots) {
    if (!problem || spots.every(s => Data.stored(s.id))) return '';
    const limit = /limit/i.test(problem.message);
    return `<section><h3>${limit ? 'The free forecast service has had enough requests for now' : "Couldn't get the forecast"}</h3><p>${limit ? 'It lets you in again later, at the latest tomorrow.' : 'Check your signal and try again.'}</p><button type="button" class="btn" data-retry>Try again</button></section>`;
  }

  function home() {
    if (!prefs.spots.length) return `<header class="field"><h2>Your Home is ready</h2><p>Star the places you fish in All Spots and they will live here.</p>
      <a class="btn" href="#/spots">Browse all spots</a></header>`;
    const spots = prefs.spots.map(id => byId[id]);
    const views = spots.map(s => look(s, date())).filter(Boolean);
    const boat = views.filter(v => v.kayak.status === 'go').sort((a, b) => b.kayak.hours.length - a.kayak.hours.length)[0];
    const sand = views.filter(v => v.shore.score != null && !v.shore.unsafe).sort((a, b) => b.shore.score - a.shore.score)[0];
    const good = sand && sand.shore.score >= 5.5, one = views.length === 1;
    const lead = boat ? `You can launch at ${boat.spot.name}, ${span(boat.kayak.window)}.`
      : good ? one ? `${sand.shore.title} fishing off ${sand.spot.name}.` : `${sand.spot.name} looks best, from the beach.` : 'Not much of a fishing day.';
    const second = good ? boat ? `From the beach, ${one ? '' : `${sand.spot.name} `}${one ? 'fish' : 'looks best'} ${span(sand.shore.window)}.` : `Go for ${span(sand.shore.window)}.` : '';
    return `${views.length ? `<header class="field"><h2>${esc(lead)}</h2>${second ? `<p>${esc(second)}</p>` : ''}${early()}</header>` : ''}${trouble(spots)}
      <div class="head"><h2>Your spots</h2>${spots.length > 1 ? `<button type="button" class="tool" data-reorder>${reorder ? 'Done' : 'Reorder'}</button>` : ''}</div>
      <div class="rows">${spots.map((s, i) => spotRow(s, { home: true, first: !i, last: i === spots.length - 1 })).join('')}</div>${BARS}`;
  }

  function spotPage(spot) {
    const v = look(spot, date()), saved = prefs.spots.includes(spot.id);
    const head = `<header class="field"><a class="back" href="${from}">Back</a><div class="title"><h2>${esc(spot.name)}</h2>
      <button type="button" class="btn" data-save="${spot.id}" aria-pressed="${saved}">${saved ? '★ On Home' : '☆ Add to Home'}</button></div>
      <p>${esc(spot.note)}</p>${early()}</header>`;
    if (!v) return `${head}${trouble([spot]) || '<p class="wait">Getting the forecast…</p>'}`;
    const { kayak: k, shore: s } = v, now = nowSA();
    const at = s.window ? `${v.d}T${s.window.from}` : `${v.d}T12:00`, i = v.f.hours.findIndex(h => h.time === at), h = v.f.hours[i];
    const lead = i >= 0 ? E.leadUp(spot, v.f.hours, i) : null, moon = E.moon(v.d);

    const shoreBox = `<section><h3>From the beach</h3>
      <p class="verdict">${badge(s.status, s.title)}${s.window && !s.unsafe ? `<strong>${span(s.window)}</strong>` : ''}</p>
      ${s.unsafe ? `<p>${esc(s.unsafe)}</p>` : s.why ? `<p>${esc(cap(s.why.join(', ')))}.</p>` : `<p>${shoreLine(s)}.</p>`}
      ${s.sets && !s.unsafe ? '<p><b>Big sets.</b> Expect long lulls and then much bigger waves. Keep off low ledges and never turn your back on the sea.</p>' : ''}
      ${s.stormy && !s.unsafe ? '<p><b>Thunderstorms possible.</b> Put the rod down and leave if you hear thunder.</p>' : ''}</section>`;

    const kayakBox = spot.launch ? `<section><h3>Kayak</h3>
      <p class="verdict">${badge(k.status, k.title)}${k.window ? `<strong>${span(k.window)}</strong>` : ''}</p>
      ${k.status === 'go' ? `<p>Surf breaking at up to ${k.surf.toFixed(1)} m, and calm enough to come back in through. Be off the water by ${k.window.to}.</p>`
        : k.status === 'care' ? `<p>Watch out for ${esc(reasons(k, 3).join(', '))}. Be off the water by ${k.window.to}.</p>`
        : `<p>${esc(kayakWhy(k, 2))}.</p>`}
      ${k.window ? `<p class="small">Allows for ${E.TRIP} hours out. Watch the sets for 15 minutes first, wear a life jacket and tell someone when you will be back.</p>` : ''}</section>` : '';

    const fishBox = `<section><h3>What may bite</h3><p class="small">Most likely first</p>${v.fish.length ? v.fish.map(x => fishRow(x, v)).join('') : '<p>Nothing to go on for this day.</p>'}</section>`;

    let before = '';
    if (lead && h) {
      const row = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`, sst = lead.sstChange;
      const w = lead.mainWind;
      before = fold('before', 'fold', 'The days before', `<p class="muted">The three days up to ${s.window ? s.window.from : '12:00'} ${dayName(v.d) === 'Today' ? 'today' : `on ${weekday(v.d)} ${nice(v.d)}`}.</p><dl>
        ${row('Wind', !lead.known ? 'Not enough readings' : w ? `Mostly ${E.WIND_NAMES[w.sector]}, ${w.hours} hours of it` : 'Light, nothing much')}
        ${row('Sea', lead.seaMax ? `Up to ${lead.seaMax.toFixed(1)} m${lead.seaDropping ? ' and settling now' : ''}` : 'No reading')}
        ${row('Water', E.ok(h.sst) ? `${h.sst.toFixed(0)}°C${sst == null ? '' : Math.abs(sst) < 0.5 ? ', steady' : `, ${sst > 0 ? 'up' : 'down'} ${Math.abs(sst).toFixed(1)}°C in two days`}` : 'No reading')}
        ${row('Rain', `${lead.rain72.toFixed(0)} mm`)}
        ${row('Colour', `${E.COLOURS[lead.colour]} (a guess from the rain, wind and swell)`)}
      </dl>`);
    }

    const cell = (x, d = 0) => E.ok(x) ? x.toFixed(d) : '?';
    const arrow = { in: '↑', out: '↓', high: 'High', low: 'Low' };
    const table = fold('table', 'fold', 'Hour by hour', `<div class="scroll"><table><thead><tr><th>Time</th><th>Wind<small>km/h</small></th><th>Gust<small>km/h</small></th><th>Swell<small>m, s</small></th><th>Surf<small>m</small></th><th>Tide</th><th>Rain<small>mm</small></th></tr></thead><tbody>
      ${v.all.filter(x => { const t = E.hourOf(x.time); return t >= SHORE_HOURS[0] && t <= SHORE_HOURS[1]; }).map(x => `<tr${x.time.slice(0, 13) === now.slice(0, 13) ? ' class="nowrow"' : ''}><th>${x.time.slice(11, 16)}</th>
        <td>${E.ok(x.windDir) ? E.compass(x.windDir) : ''} ${cell(x.windSpd)}</td><td>${cell(x.gust)}</td><td>${cell(x.swellH, 1)}, ${cell(x.swellPer)}</td><td>${cell(E.breaker(spot, x), 1)}</td><td>${arrow[x.tideMove] || '?'}</td><td>${cell(x.rain, 1)}</td></tr>`).join('')}
      </tbody></table></div><p class="small">Swell is out at sea. Surf is our estimate of the breaking height on this beach.</p>`);

    const tide = `<section><h3>Tide</h3>${tideChart(v, now)}
      <p>${moon.name}${moon.spring ? ', spring tides' : ''}.${v.sun ? ` Sun up ${v.sun.rise.slice(11, 16)}, down ${v.sun.set.slice(11, 16)}.` : ''}</p>
      <p class="small">Heights are measured like a printed tide table, but worked out by computer. Check the table before you rely on them for ledges or gullies.</p></section>`;

    return `${head}${shoreBox}${kayakBox}${clock(v)}<div id="swell"></div><div id="bed"></div>${fishBox}${pressureBox(v, day === 0)}${tide}<div class="folds">${before}${table}</div>`;
  }

  /* The spots the search and coast pick out. The search looks through every coast. */
  const listed = () => {
    const q = search.trim().toLowerCase();
    return SPOTS.filter(s => q ? s.name.toLowerCase().includes(q) : !REGIONS[prefs.region] || s.region === prefs.region);
  };
  const spotList = () => {
    const spots = listed();
    if (!spots.length) return '<section><h3>No spots found</h3><p>Try a different name.</p></section>';
    return trouble(spots) + BARS + Object.entries(REGIONS).map(([k, r]) => {
      const here = spots.filter(s => s.region === k);
      return here.length ? `<div class="head"><h2>${esc(r.name)}</h2></div><div class="rows">${here.map(s => spotRow(s)).join('')}</div>` : '';
    }).join('');
  };
  const coasts = (chosen, all) => `<select id="region">${all ? '<option value="">All coasts</option>' : ''}${Object.entries(REGIONS).map(([k, r]) => `<option value="${k}" ${chosen === k ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>`;
  const spotsPage = () => `<header class="field filters"><label class="pick">Search <input id="search" type="search" value="${esc(search)}" placeholder="Find a spot" autocomplete="off"></label><label class="pick">Coast ${coasts(prefs.region, true)}</label></header><div id="list">${spotList()}</div>`;

  function fishPage() {
    const region = REGIONS[prefs.region] ? prefs.region : byId[prefs.spots[0]]?.region || 'kznS', month = +nowSA().slice(5, 7), today = nowSA().slice(0, 10);
    const list = SPECIES.filter(f => +f.season[region].replace(/0/g, '')).sort((a, b) => f3(b) - f3(a));
    function f3(f) { return +f.season[region][month - 1] - (E.inClosed(f, today) ? 5 : 0); }
    return `<header class="field"><h2>Fish by season</h2><label class="pick">Coast ${coasts(region)}</label></header>
      <p class="intro">Tall bars are the best months. ${MONTHS[month - 1]} is outlined. Tap a fish for bait, signs and rules.</p>
      <div class="rows">${list.map(f => { const tips = f.lead.filter(r => r.add > 0 && (!r.regions || r.regions.includes(region))); return fold(`guide-${f.id}`, 'guide',
        `<span class="fname">${esc(f.name)}</span>${E.inClosed(f, today) ? badge('no', 'Closed season') : ''}${season(f, region, month)}`,
        `<p>${f.from === 'kayak' ? 'From the kayak. ' : f.from === 'both' ? 'From the beach or kayak. ' : ''}${esc(f.tip)}</p><p><b>Bait:</b> ${esc(f.bait)}</p>
        <p><b>Likes:</b> ${f.likes.temp[1]} to ${f.likes.temp[2]}°C water, ${f.likes.sea[0] ? `${f.likes.sea[0]} to ${f.likes.sea[1]} m of sea` : `a sea under ${f.likes.sea[1]} m`} and ${['clear', 'slightly coloured', 'dirty', 'brown'][f.likes.colour]} water</p>
        ${tips.length ? `<p><b>Good signs:</b> ${esc(tips.map(r => r.why).join(' '))}</p>` : ''}
        <p><b>Rules:</b> ${esc(rules(f))}</p>`); }).join('')}</div>
      <p class="intro small">You need a recreational permit, and no more than 10 fish a day in total. Limits here come from the SAAMBR and ORI list, which can change, and marine protected areas have their own rules. Check with the fisheries department (DFFE) before you keep a fish.</p>`;
  }

  /* ------------------------------------------------------------------ running */
  const route = () => { const [a, b] = location.hash.replace(/^#\/?/, '').split('/'); return a === 'spot' && byId[b] ? { page: 'spot', spot: byId[b] } : { page: ['spots', 'fish'].includes(a) ? a : 'home' }; };

  /* The map is slow to start, so it is moved into each redraw of its page and not made again. */
  let swell = null;
  function swellMap(spot) {
    const slot = $('#swell');
    if (!slot) { if (!spot) swell = null; return; }
    if (swell?.id !== spot.id) swell = SwellBox.create(spot);
    slot.replaceWith(swell.el);
    const v = look(spot, date()), window = v.shore.window;
    swell.show(v.all.filter(h => { const t = E.hourOf(h.time); return t >= SHORE_HOURS[0] && t <= SHORE_HOURS[1]; }), day === 0 ? `${nowSA().slice(0, 13)}:00` : `${v.d}T${window ? window.from : '12:00'}`);
  }

  let bed = null;
  function bedMap(spot) {
    const slot = $('#bed');
    if (!slot) { if (!spot) bed = null; return; }
    if (bed?.id !== spot.id) bed = BedBox.create(spot);
    slot.replaceWith(bed.el);
    bed.show();
  }

  function draw() {
    const r = route(), view = $('#view'), list = r.page === 'spots' && $('#list');
    if (r.page !== 'spot') from = r.page === 'home' ? '#/' : `#/${r.page}`;
    charts = [];
    if (list) list.innerHTML = spotList();   // leaves the search box, and the typing in it, alone
    else view.innerHTML = r.page === 'spot' ? spotPage(r.spot) : { home, spots: spotsPage, fish: fishPage }[r.page]();
    $('#days').hidden = r.page === 'fish' || (r.page === 'home' && !prefs.spots.length);
    $('#days').innerHTML = dayTabs();
    document.querySelectorAll('[data-tab]').forEach(a => { if (`#/${a.dataset.tab}` === (r.page === 'spot' ? from : `#/${r.page === 'home' ? '' : r.page}`)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    wireCharts(view);
    swellMap(r.spot);
    bedMap(r.spot);
    const shown = wanted().map(s => s.id);
    const ages = shown.map(id => Data.stored(id)?.at).filter(Boolean), old = ages.length ? Date.now() - Math.min(...ages) : 0;
    const when = ages.length ? new Date(Math.min(...ages) + 2 * 3600e3).toISOString() : '';
    const stamp = when && `${dayName(when.slice(0, 10)).toLowerCase().replace('today', 'today at')} ${when.slice(11, 16)}`;
    $('#refresh').hidden = !shown.length;
    $('#banner').innerHTML = !shown.length ? '' : problem && ages.length < shown.length ? '' : problem || old > 6 * 3600e3 ? `<p class="warn">Can't get a new forecast right now. This one is from ${stamp}.</p>` : ages.length ? `<p>Updated ${stamp.replace('today at ', '')}</p>` : '';
  }

  const wanted = () => { const r = route(); return r.page === 'spot' ? [r.spot] : r.page === 'home' ? prefs.spots.map(id => byId[id]) : r.page === 'spots' ? listed() : []; };
  let turn = 0;
  async function load(force = false) {
    const spots = wanted(), mine = ++turn;
    problem = null; draw();
    // one coast at a time, so a long list fills in from the top
    const groups = route().page === 'spots' ? Object.keys(REGIONS).map(k => spots.filter(s => s.region === k)).filter(g => g.length) : spots.length ? [spots] : [];
    for (const g of groups) {
      let failed = null;
      try { failed = (await Data.ensure(g, { force })).error; } catch (e) { failed = e; }
      g.forEach(s => { if (prefs.spots.includes(s.id) || route().spot === s) Data.keep(s.id); });
      if (mine !== turn) return;   // moved on to another page
      problem = failed; draw();
      if (failed) return;
    }
  }

  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'refresh' || 'retry' in t.dataset) load(true);
    else if (t.dataset.day) { day = +t.dataset.day; const y = scrollY; draw(); scrollTo(0, y); }
    else if (t.dataset.save) {
      const id = t.dataset.save; toggle(id); Data.keep(id);
      if (route().page === 'spots') t.outerHTML = star(byId[id]); else draw();
      document.querySelector(`[data-save="${id}"]`)?.focus({ preventScroll: true });
    }
    else if ('reorder' in t.dataset) { reorder = !reorder; draw(); }
    else if (t.dataset.move) {
      const a = prefs.spots, i = a.indexOf(t.dataset.id), j = i + +t.dataset.move;
      [a[i], a[j]] = [a[j], a[i]]; save(); draw();
    }
  });
  const toggle = id => { prefs.spots = prefs.spots.includes(id) ? prefs.spots.filter(x => x !== id) : [...prefs.spots, id]; save(); };
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'region') { prefs.region = t.value; search = ''; if ($('#search')) $('#search').value = ''; save(); load(); }
  });
  let typing;
  document.addEventListener('input', e => {
    if (e.target.id !== 'search') return;
    search = e.target.value; draw();
    clearTimeout(typing); typing = setTimeout(load, 600);
  });
  // toggle does not bubble, so listen on the way down
  document.addEventListener('toggle', e => { const k = e.target.dataset?.key; if (k) opened.set(k, e.target.open); }, true);
  window.addEventListener('hashchange', () => { reorder = false; scrollTo(0, 0); load(); });
  // reopened from the Home Screen hours later: bring it up to date
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  load();

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
