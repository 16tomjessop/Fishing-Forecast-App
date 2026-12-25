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
  let day = 0;
  const opened = new Map();   // which fold-outs are open, so a redraw leaves them alone
  const date = () => addDays(nowSA().slice(0, 10), day);

  /* --------------------------------------------------- one spot on one day */
  const STALE_MS = 24 * 3600e3;
  function look(spot, d) {
    const f = Data.stored(spot.id);
    if (!f) return null;
    if (!f.tagged) { f.turns = E.tagTides(f.hours); Object.defineProperty(f, 'tagged', { value: true }); }
    const now = nowSA(), sun = f.sun[d];
    const all = f.hours.filter(h => h.time.startsWith(d));
    const left = all.filter(h => h.time.slice(0, 13) >= now.slice(0, 13));
    const shoreHours = left.filter(h => { const x = E.hourOf(h.time); return x >= SHORE_HOURS[0] && x <= SHORE_HOURS[1]; });
    const light = sun ? left.filter(h => h.time >= sun.rise.slice(0, 16) && h.time <= sun.set.slice(0, 16)) : [];
    const shore = E.shoreDay(spot, shoreHours, f.hours, sun);
    let kayak = E.kayakDay(spot, light);
    // an old forecast is fine for planning a beach session, but not for going out through the surf
    if (Date.now() - f.at > STALE_MS && spot.launch) kayak = { status: 'unknown', title: "Can't say", old: true, reasons: [], hours: [] };
    const fish = E.fishDay(spot, shoreHours, f.hours, sun, SPECIES);
    return { spot, f, d, sun, all, shore, kayak, fish, turns: f.turns.filter(t => t.time.startsWith(d)) };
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
  /* The fish a spot is mainly fished for, shown whatever the chances, out of season included. */
  const targets = v => (v.spot.target || []).map(id => v.fish.find(x => x.fish.id === id) || (f => ({
    fish: f, score: 0, season: 0, time: null, hits: [], plus: [], minus: [], closed: E.inClosed(f, v.d) }))(SPECIES.find(f => f.id === id)));
  const chance = x => x.closed ? { label: 'Closed season', cls: 'no' } : E.fishBand(x.score);
  const short = f => f.name.replace(/ \(.*/, '');
  const SEASON_WORDS = ['Not the season', 'Slow time of year', 'Fair time of year', 'Peak season'];
  const catchable = v => v.fish.filter(x => !x.closed && x.score >= 6.3 && (x.fish.from !== 'kayak' || ['go', 'care'].includes(v.kayak.status)));

  /* ------------------------------------------------------------------- pieces */
  const dayTabs = () => `<div class="days" role="group" aria-label="Day">${Array.from({ length: DAYS_SHOWN }, (_, i) => {
    const d = addDays(nowSA().slice(0, 10), i);
    return `<button type="button" data-day="${i}" aria-pressed="${i === day}" aria-label="${weekday(d)} ${nice(d)}"><span>${i ? weekday(d) : 'Today'}</span><b>${+d.slice(8)}</b></button>`;
  }).join('')}</div>`;

  /* Fold-out. `key` is what `opened` remembers it by. */
  const fold = (key, cls, summary, body, open = false) =>
    `<details class="${cls}" data-key="${key}" ${opened.get(key) ?? open ? 'open' : ''}><summary>${summary}</summary><div class="more">${body}</div></details>`;

  const line = (who, cls, title, time, say = '') => `<div class="line"><span class="who">${esc(who)}</span><span class="call">${badge(cls, title)}${time ? `<b>${esc(time)}</b>` : ''}</span>${say ? `<span class="say">${esc(say)}</span>` : ''}</div>`;
  const span = w => w ? `${w.from} to ${w.to}` : '';

  function spotRow(v) {
    const { shore: s, kayak: k } = v, mine = targets(v), fish = catchable(v).filter(x => !mine.some(m => m.fish === x.fish)).slice(0, 3).map(x => short(x.fish));
    return `<a class="row" href="#/spot/${v.spot.id}"><h3>${esc(v.spot.name)}</h3>
      ${line('Beach', s.status, s.title, s.unsafe ? '' : span(s.window), s.unsafe || (s.window ? '' : shoreLine(s)))}
      ${v.spot.launch ? line('Kayak', k.status, k.title, span(k.window), k.status === 'go' ? '' : kayakWhy(k)) : ''}
      ${mine.map(x => line(short(x.fish), chance(x).cls, chance(x).label, x.closed || !x.time ? '' : `about ${x.time}`, x.closed ? 'Any you hook must go back' : '')).join('')}
      ${fish.length ? `<p class="try">${mine.length ? 'Also try for' : 'Try for'} ${esc(fish.join(', '))}</p>` : ''}</a>`;
  }

  /* The tide through the day. Drag along it to read any hour. */
  let tidePts = null;
  function tideChart(v, now) {
    const pts = v.all.filter(p => E.ok(p.tide));
    if (pts.length < 4) return '<p>No tide reading for this day.</p>';
    const W = 360, H = 158, L = 8, R = 8, T = 24, B = 24;
    const vs = pts.map(p => p.tide), lo = Math.min(...vs), hi = Math.max(...vs), pad = ((hi - lo) || 1) * 0.22;
    const t0 = E.mins(pts[0].time), t1 = E.mins(pts[pts.length - 1].time);
    const x = t => L + (t - t0) / (t1 - t0) * (W - L - R), y = h => T + (1 - (h - lo + pad) / (hi - lo + 2 * pad)) * (H - T - B);
    tidePts = { pts, x, y };
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(E.mins(p.time)).toFixed(1)} ${y(p.tide).toFixed(1)}`).join('');
    const nowX = day === 0 ? x(E.mins(now)) : null;
    return `<figure class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${v.turns.map(t => `${t.type} tide ${t.time.slice(11)}`).join(', ')}">
        <path class="water" d="${path}L${W - R} ${H - B}L${L} ${H - B}Z"/>
        ${nowX != null ? `<line class="now" x1="${nowX}" x2="${nowX}" y1="${T - 8}" y2="${H - B}"/><text x="${E.clamp(nowX, 16, W - 16)}" y="${T - 13}" text-anchor="middle">Now</text>` : ''}
        <path class="curve" d="${path}"/>
        ${v.turns.map(m => { const px = x(m.mins), py = y(E.clamp(m.v, lo, hi)); return px < L || px > W - R ? '' : `<circle class="dot" cx="${px}" cy="${py}" r="4"/><text class="strong" x="${E.clamp(px, 24, W - 24)}" y="${py + (m.type === 'High' ? -9 : 19)}" text-anchor="middle">${m.time.slice(11, 16)}</text>`; }).join('')}
        <g class="cursor" hidden><line y1="${T}" y2="${H - B}"/><circle r="5"/></g>
        ${pts.filter(p => +p.time.slice(11, 13) % 6 === 0).map(p => `<text x="${E.clamp(x(E.mins(p.time)), 18, W - 18)}" y="${H - 6}" text-anchor="middle">${p.time.slice(11, 16)}</text>`).join('')}
      </svg><figcaption></figcaption></figure>`;
  }
  function wireChart(root) {
    const el = root.querySelector('.chart'); if (!el) return;
    const c = tidePts, svg = el.querySelector('svg'), cur = el.querySelector('.cursor'), out = el.querySelector('figcaption');
    const rest = out.textContent = 'Drag along the curve to read any hour';
    const move = e => {
      const box = svg.getBoundingClientRect(), px = (e.clientX - box.left) / box.width * 360;
      const p = c.pts.reduce((a, b) => Math.abs(c.x(E.mins(b.time)) - px) < Math.abs(c.x(E.mins(a.time)) - px) ? b : a), X = c.x(E.mins(p.time));
      cur.removeAttribute('hidden');
      cur.querySelector('line').setAttribute('x1', X); cur.querySelector('line').setAttribute('x2', X);
      cur.querySelector('circle').setAttribute('cx', X); cur.querySelector('circle').setAttribute('cy', c.y(p.tide));
      out.textContent = `${p.time.slice(11, 16)}: ${p.tide.toFixed(1)} m`;
    };
    svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move);
    svg.addEventListener('pointerleave', () => { cur.setAttribute('hidden', ''); out.textContent = rest; });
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

  function fishRow(x, v, open = false) {
    const f = x.fish, b = chance(x), byBoat = f.from === 'kayak', k = v.kayak;
    const good = x.hits.filter(h => h.add > 0).map(h => h.why), bad = x.hits.filter(h => h.add < 0).map(h => h.why);
    const mix = cap(x.plus.join(' and ')), but = x.minus[0];
    const text = [...good, ...bad, mix ? `${mix}${but ? `, but ${but}` : ''}.` : but ? `${cap(but)}.` : ''].filter(Boolean);
    const from = byBoat ? 'From the kayak' : f.from === 'both' && v.spot.launch ? 'Beach or kayak' : 'From the beach';
    // a kayak fish is only worth a time you can be out there
    const time = x.time && (!byBoat || (k.window && x.time >= k.window.from && x.time <= k.window.to)) ? `, best about ${x.time}` : '';
    const sub = x.closed ? 'Closed season. Any you hook must go back' : byBoat && !['go', 'care'].includes(k.status) ? 'Kayak only, and no launch this day' : from + time;
    return fold(`${v.spot.id}-${f.id}`, 'fish', `<span class="fname">${esc(f.name)}</span>${badge(b.cls, b.label)}<span class="fsub">${sub}</span>`,
      `${text.map(t => `<p>${esc(t)}</p>`).join('')}
        ${season(f, v.spot.region, +v.d.slice(5, 7))}<p class="small">${SEASON_WORDS[+f.season[v.spot.region][+v.d.slice(5, 7) - 1]]}. Tall bars are the best months.</p>
        <p>${esc(f.tip)}</p><p><b>Bait:</b> ${esc(f.bait)}</p><p><b>Rules:</b> ${esc(rules(f, v.spot))}</p>`, open);
  }

  /* ------------------------------------------------------------------ screens */
  const EARLY = 'This far ahead is an early guess. Look again the day before.';
  let picking = false;   // first visit: stay on the list until the button is pressed

  function home() {
    if (!prefs.spots.length || picking) return `<header class="field"><h2>Where do you fish?</h2><p>Tick the spots you use. They will be here each time you open the app.</p></header>
      ${spotList()}<div class="done"><button type="button" class="btn" data-done ${prefs.spots.length ? '' : 'disabled'}>See the forecast</button></div>`;
    const views = prefs.spots.map(id => look(byId[id], date())).filter(Boolean);
    if (!views.length) return '<p class="wait">Getting the forecast…</p>';
    const boat = views.filter(v => v.kayak.status === 'go').sort((a, b) => b.kayak.hours.length - a.kayak.hours.length)[0];
    const sand = views.filter(v => v.shore.score != null && !v.shore.unsafe).sort((a, b) => b.shore.score - a.shore.score)[0];
    const good = sand && sand.shore.score >= 5.5, one = views.length === 1;
    const lead = boat ? `You can launch at ${boat.spot.name}, ${span(boat.kayak.window)}.`
      : good ? one ? `${sand.shore.title} fishing off ${sand.spot.name}.` : `${sand.spot.name} looks best, from the beach.` : 'Not much of a fishing day.';
    const second = good ? boat ? `From the beach, ${one ? '' : `${sand.spot.name} `}${one ? 'fish' : 'looks best'} ${span(sand.shore.window)}.` : `Go for ${span(sand.shore.window)}.` : '';
    return `<header class="field"><h2>${esc(lead)}</h2>${second ? `<p>${esc(second)}</p>` : ''}${day >= 4 ? `<p>${EARLY}</p>` : ''}${dayTabs()}</header>
      <div class="rows">${views.map(spotRow).join('')}</div>`;
  }

  function spotPage(spot) {
    const v = look(spot, date()), saved = prefs.spots.includes(spot.id);
    const head = `<header class="field"><a class="back" href="#/">Back</a><div class="title"><h2>${esc(spot.name)}</h2>
      <button type="button" class="btn" data-save="${spot.id}" aria-pressed="${saved}">${saved ? 'Saved' : 'Save spot'}</button></div>
      <p>${esc(spot.note)}</p>${day >= 4 ? `<p>${EARLY}</p>` : ''}${dayTabs()}</header>`;
    if (!v) return `${head}<p class="wait">Getting the forecast…</p>`;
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

    const mine = targets(v), rest = v.fish.filter(x => !mine.some(m => m.fish === x.fish)), open = rest.filter(x => !x.closed), more = [...open.slice(3), ...rest.filter(x => x.closed)];
    const fishBox = `<section><h3>What may bite</h3>${mine.map(x => fishRow(x, v, true)).join('')}${open.slice(0, 3).map(x => fishRow(x, v)).join('')}
      ${more.length ? fold(`${spot.id}-rest`, 'fish', `<span class="fname">${more.length} more fish</span>`, more.map(x => fishRow(x, v)).join('')) : ''}</section>`;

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
        ${row('Barometer', E.ok(h.press) ? `${h.press.toFixed(0)} hPa${lead.press24 == null ? '' : Math.abs(lead.press24) < 2 ? ', steady' : lead.press24 < 0 ? ', falling' : ', rising'}` : 'No reading')}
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
      <p class="small">Worked out by computer. Check a tide table before you rely on it for ledges or gullies.</p></section>`;

    return `${head}${shoreBox}${kayakBox}${clock(v)}${fishBox}${tide}<div class="folds">${before}${table}</div>`;
  }

  /* One fold per coast. The ones holding your spots start open. */
  const spotList = () => `<div class="folds">${Object.entries(REGIONS).map(([k, r]) => {
    const all = SPOTS.filter(s => s.region === k), kept = all.filter(s => prefs.spots.includes(s.id)).length;
    return fold(`coast-${k}`, 'fold', esc(r.name), `<ul class="list">${all.map(s => `<li>
        <input type="checkbox" id="c-${s.id}" data-tick="${s.id}" ${prefs.spots.includes(s.id) ? 'checked' : ''}><label class="tick" for="c-${s.id}"><span class="sr">Keep ${esc(s.name)} on the Forecast page</span></label>
        <a href="#/spot/${s.id}"><b>${esc(s.name)}</b><span>${s.launch ? 'Beach and kayak' : 'Beach'}</span></a></li>`).join('')}</ul>`, kept > 0);
  }).join('')}</div>`;
  const spotsPage = () => `<header class="field"><h2>Spots</h2><p>Tick a spot to keep it on the Forecast page. Tap its name to see its forecast.</p></header>${spotList()}`;

  function fishPage() {
    const region = REGIONS[prefs.region] ? prefs.region : byId[prefs.spots[0]]?.region || 'kznS', month = +nowSA().slice(5, 7), today = nowSA().slice(0, 10);
    const list = SPECIES.filter(f => +f.season[region].replace(/0/g, '')).sort((a, b) => f3(b) - f3(a));
    function f3(f) { return +f.season[region][month - 1] - (E.inClosed(f, today) ? 5 : 0); }
    return `<header class="field"><h2>Fish by season</h2><label class="pick">Coast <select id="region">${Object.entries(REGIONS).map(([k, r]) => `<option value="${k}" ${region === k ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label></header>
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
  let problem = null;

  function draw() {
    const r = route(), view = $('#view');
    view.innerHTML = r.page === 'spot' ? spotPage(r.spot) : { home, spots: spotsPage, fish: fishPage }[r.page]();
    document.querySelectorAll('[data-tab]').forEach(a => { if (a.dataset.tab === (r.page === 'spot' ? 'home' : r.page)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    wireChart(view);
    const shown = r.page === 'spot' ? [r.spot.id] : r.page === 'home' ? prefs.spots : [];
    const ages = shown.map(id => Data.stored(id)?.at).filter(Boolean), old = ages.length ? Date.now() - Math.min(...ages) : 0;
    const when = ages.length ? new Date(Math.min(...ages) + 2 * 3600e3).toISOString() : '';
    const stamp = when && `${dayName(when.slice(0, 10)).toLowerCase().replace('today', 'today at')} ${when.slice(11, 16)}`;
    $('#refresh').hidden = !shown.length;
    $('#banner').innerHTML = !shown.length ? '' : problem && !ages.length ? '' : problem || old > 6 * 3600e3 ? `<p class="warn">Can't get a new forecast right now. This one is from ${stamp}.</p>` : ages.length ? `<p>Updated ${stamp.replace('today at ', '')}</p>` : '';
  }

  async function load(force = false) {
    const r = route(), spots = r.page === 'spot' ? [r.spot] : r.page === 'home' ? prefs.spots.map(id => byId[id]) : [];
    problem = null; draw();
    if (!spots.length) return;
    try { problem = (await Data.ensure(spots, { force })).error; draw(); }
    catch (e) {
      problem = e; draw();
      const missing = spots.some(s => !Data.stored(s.id));
      if (missing) {
        const limit = /limit/i.test(e.message);
        $('#view').insertAdjacentHTML('beforeend', `<section class="hello"><h3>${limit ? 'The free forecast service has had enough requests for now' : "Couldn't get the forecast"}</h3><p>${limit ? 'It lets you in again later, at the latest tomorrow.' : 'Check your signal and try again.'}</p><button type="button" class="btn" data-retry>Try again</button></section>`);
        $('.wait')?.remove();
      }
    }
  }

  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'refresh' || 'retry' in t.dataset) load(true);
    else if (t.dataset.day) { day = +t.dataset.day; const y = scrollY; draw(); scrollTo(0, y); }
    else if ('done' in t.dataset) { picking = false; scrollTo(0, 0); load(); }
    else if (t.dataset.save) { toggle(t.dataset.save); draw(); }
  });
  const toggle = id => { prefs.spots = prefs.spots.includes(id) ? prefs.spots.filter(x => x !== id) : [...prefs.spots, id]; save(); };
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'region') { prefs.region = t.value; save(); draw(); }
    else if (t.dataset.tick) {
      if (route().page === 'home') picking = true;
      toggle(t.dataset.tick);
      const done = $('[data-done]'); if (done) done.disabled = !prefs.spots.length;
    }
  });
  // toggle does not bubble, so listen on the way down
  document.addEventListener('toggle', e => { const k = e.target.dataset?.key; if (k) opened.set(k, e.target.open); }, true);
  window.addEventListener('hashchange', () => { picking = false; scrollTo(0, 0); load(); });
  // reopened from the Home Screen hours later: bring it up to date
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  load();

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
