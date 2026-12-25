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
  const prefs = Object.assign({ spots: [], level: 'cautious', trip: 4, region: 'all' }, (() => {
    try { return JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch (e) { return {}; }
  })());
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
    let kayak = E.kayakDay(spot, light, prefs);
    // an old forecast is fine for planning a beach session, but not for going out through the surf
    if (Date.now() - f.at > STALE_MS && spot.launch) kayak = { status: 'unknown', title: "Can't say", old: true, reasons: [], hours: [] };
    const fish = E.fishDay(spot, shoreHours, f.hours, sun, SPECIES);
    return { spot, f, d, sun, all, shore, kayak, fish, turns: f.turns.filter(t => t.time.startsWith(d)) };
  }

  const kayakLine = k => k.status === 'none' ? 'Fish this one from the beach'
    : k.window ? `${k.window.from} to ${k.window.to}` + (k.status === 'care' && k.reasons[0] ? `: ${k.reasons[0].text}` : '')
    : k.old ? 'The forecast is more than a day old. Refresh it first'
    : k.status === 'unknown' ? 'Part of the forecast is missing'
    : k.reasons[0] ? cap(k.reasons.slice(0, 2).map(r => r.text).join(', and ')) : 'Try tomorrow';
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
    return `<button type="button" data-day="${i}" aria-pressed="${i === day}"><b>${dayName(d)}</b><span>${nice(d)}</span></button>`;
  }).join('')}</div>`;

  function card(v) {
    const mine = targets(v), fish = catchable(v).filter(x => !mine.some(m => m.fish === x.fish)).slice(0, 3).map(x => short(x.fish));
    return `<a class="card" href="#/spot/${v.spot.id}">
      <h3>${esc(v.spot.name)}</h3>
      <div class="line"><span class="who">Beach</span>${badge(v.shore.status, v.shore.title)}<span class="say">${esc(shoreLine(v.shore))}</span></div>
      ${v.spot.launch ? `<div class="line"><span class="who">Kayak</span>${badge(v.kayak.status, v.kayak.title)}<span class="say">${esc(kayakLine(v.kayak))}</span></div>` : ''}
      ${mine.map(x => `<div class="line"><span class="who">${esc(short(x.fish))}</span>${badge(chance(x).cls, chance(x).label)}<span class="say">${x.closed ? 'Any you hook must go back' : `${SEASON_WORDS[x.season]}${x.time ? `, best about ${x.time}` : ''}`}</span></div>`).join('')}
      <p class="try">${fish.length ? `${mine.length ? 'Also try for' : 'Try for'} ${esc(fish.join(', '))}` : mine.length ? 'Nothing else stands out' : 'Nothing stands out for the fish'}</p>
    </a>`;
  }

  /* A line chart of one measure. Drag along it to read any hour. */
  let charts = [];
  function chart(points, { label, unit, digits = 1, marks = [], split = null, tick }) {
    const pts = points.filter(p => E.ok(p.v));
    if (pts.length < 4) return '<p class="muted">No readings for this.</p>';
    const W = 360, H = 164, L = 8, R = 8, T = 26, B = 24;
    const vs = pts.map(p => p.v), lo = Math.min(...vs), hi = Math.max(...vs), pad = ((hi - lo) || 1) * (marks.length ? 0.22 : 0.12);
    const t0 = E.mins(pts[0].time), t1 = E.mins(pts[pts.length - 1].time);
    const x = t => L + (t - t0) / (t1 - t0) * (W - L - R), y = v => T + (1 - (v - lo + pad) / (hi - lo + 2 * pad)) * (H - T - B);
    const id = charts.push({ pts, x, y, unit, digits, label }) - 1;
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(E.mins(p.time)).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
    const ticks = pts.filter(p => tick(p.time)).map(p => `<text x="${E.clamp(x(E.mins(p.time)), 18, W - 18)}" y="${H - 6}" text-anchor="middle">${p.time.endsWith('T00:00') && t1 - t0 > 1500 ? weekday(p.time.slice(0, 10)) : p.time.slice(11, 16)}</text>`).join('');
    const nowX = split && split >= pts[0].time && split <= pts[pts.length - 1].time ? x(E.mins(split)) : null;
    return `<figure class="chart" data-chart="${id}">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}, from ${lo.toFixed(digits)} to ${hi.toFixed(digits)} ${unit}">
        <line class="base" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>
        ${nowX != null ? `<line class="now" x1="${nowX}" x2="${nowX}" y1="${T - 8}" y2="${H - B}"/><text x="${E.clamp(nowX, 16, W - 16)}" y="${T - 13}" text-anchor="middle">Now</text>` : ''}
        <path class="curve" d="${path}"/>
        ${marks.map(m => { const px = x(m.mins); return px < L || px > W - R ? '' : `<circle class="dot" cx="${px}" cy="${y(E.clamp(m.v, lo, hi))}" r="4"/><text class="strong" x="${E.clamp(px, 24, W - 24)}" y="${y(E.clamp(m.v, lo, hi)) + (m.type === 'High' ? -9 : 19)}" text-anchor="middle">${m.time.slice(11, 16)}</text>`; }).join('')}
        <g class="cursor" hidden><line y1="${T}" y2="${H - B}"/><circle r="5"/></g>${ticks}
      </svg><figcaption>${esc(label)}</figcaption></figure>`;
  }
  function wireCharts(root) {
    root.querySelectorAll('[data-chart]').forEach(el => {
      const c = charts[+el.dataset.chart], svg = el.querySelector('svg'), cur = el.querySelector('.cursor'), out = el.querySelector('figcaption');
      const move = e => {
        const box = svg.getBoundingClientRect(), px = (e.clientX - box.left) / box.width * 360;
        const p = c.pts.reduce((a, b) => Math.abs(c.x(E.mins(b.time)) - px) < Math.abs(c.x(E.mins(a.time)) - px) ? b : a), X = c.x(E.mins(p.time));
        cur.removeAttribute('hidden');
        cur.querySelector('line').setAttribute('x1', X); cur.querySelector('line').setAttribute('x2', X);
        cur.querySelector('circle').setAttribute('cx', X); cur.querySelector('circle').setAttribute('cy', c.y(p.v));
        out.textContent = `${weekday(p.time.slice(0, 10))} ${p.time.slice(11, 16)}: ${p.v.toFixed(c.digits)} ${c.unit}`;
      };
      svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move);
      svg.addEventListener('pointerleave', () => { cur.setAttribute('hidden', ''); out.textContent = c.label; });
    });
  }

  const strip = (items, legend) => `<div class="strip">${items.map(([time, cls, title]) =>
    `<span class="${cls}" title="${esc(title)}"><i aria-hidden="true">${MARK[cls]}</i><b>${time.slice(11, 13)}</b><em class="sr">${esc(title)}</em></span>`).join('')}</div><p class="muted small">${legend}</p>`;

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
    const f = x.fish, b = chance(x);
    const good = [...x.hits.filter(h => h.add > 0).map(h => h.why)], bad = x.hits.filter(h => h.add < 0).map(h => h.why);
    const mix = cap([...x.plus].join(' and ')), but = x.minus[0];
    const text = [...good, ...bad, mix ? `${mix}${but ? `, but ${but}` : ''}.` : but ? `${cap(but)}.` : ''].filter(Boolean);
    const from = f.from === 'kayak' ? 'From the kayak' : f.from === 'both' && v.spot.launch ? 'Beach or kayak' : 'From the beach';
    const noGo = f.from === 'kayak' && !['go', 'care'].includes(v.kayak.status);
    return `<details class="fish"><summary><span class="fname">${esc(f.name)}</span>${badge(b.cls, b.label)}
        <span class="fsub">${x.closed ? 'Any you hook must go back' : `${from}${x.time ? `, best about ${x.time}` : ''}`}${noGo && !x.closed ? '. No launch this day' : ''}</span></summary>
      <div class="more">${text.map(t => `<p>${esc(t)}</p>`).join('')}
        ${season(f, v.spot.region, +v.d.slice(5, 7))}
        <p><b>Bait:</b> ${esc(f.bait)}. ${esc(f.tip)}</p><p><b>Rules:</b> ${esc(rules(f, v.spot))}.</p></div></details>`;
  }

  /* ------------------------------------------------------------------ screens */
  function home() {
    if (!prefs.spots.length) return `<section class="hello"><h2>Where do you fish?</h2>
      <p>Pick your stretch of coast, then tick the spots you use. They will be here each time you open the app.</p>
      <div class="choices">${Object.entries(REGIONS).map(([k, r]) => `<button type="button" class="btn wide" data-region="${k}">${esc(r.name)}</button>`).join('')}</div></section>`;
    const views = prefs.spots.map(id => look(byId[id], date())).filter(Boolean);
    if (!views.length) return '<p class="wait">Getting the forecast…</p>';
    const boat = views.filter(v => v.kayak.status === 'go').sort((a, b) => b.kayak.hours.length - a.kayak.hours.length)[0];
    const sand = views.filter(v => v.shore.score != null && !v.shore.unsafe).sort((a, b) => b.shore.score - a.shore.score)[0];
    const lead = boat ? `You can launch at ${boat.spot.name}, ${boat.kayak.window.from} to ${boat.kayak.window.to}.`
      : sand && sand.shore.score >= 5.5 ? `${sand.spot.name} looks best, from the beach.` : 'Not much of a fishing day.';
    const second = boat && sand && sand.shore.score >= 5.5 ? `From the beach, ${sand.spot.name} looks best at ${sand.shore.window.from} to ${sand.shore.window.to}.`
      : !boat && sand && sand.shore.score >= 5.5 ? `Go for ${sand.shore.window.from} to ${sand.shore.window.to}.` : '';
    return `${dayTabs()}<section class="lead"><h2>${esc(lead)}</h2>${second ? `<p>${esc(second)}</p>` : ''}${day >= 4 ? '<p class="muted">This far ahead is an early guess. Look again the day before.</p>' : ''}</section>
      <div class="cards">${views.map(card).join('')}</div>`;
  }

  function spotPage(spot) {
    const v = look(spot, date()), saved = prefs.spots.includes(spot.id);
    const head = `<a class="back" href="#/">Back</a><div class="title"><h2>${esc(spot.name)}</h2>
      <button type="button" class="btn" data-save="${spot.id}" aria-pressed="${saved}">${saved ? 'Saved' : 'Save spot'}</button></div>
      <p class="muted">${esc(spot.note)}</p>${dayTabs()}`;
    if (!v) return `${head}<p class="wait">Getting the forecast…</p>`;
    const { kayak: k, shore: s } = v, now = nowSA();
    const at = s.window ? `${v.d}T${s.window.from}` : `${v.d}T12:00`, i = v.f.hours.findIndex(h => h.time === at), h = v.f.hours[i];
    const lead = i >= 0 ? E.leadUp(spot, v.f.hours, i) : null, moon = E.moon(v.d);

    const kayakBox = spot.launch ? `<section class="panel ${k.status}"><h3>Kayak</h3>
      <p class="verdict">${badge(k.status, k.title)}${k.window ? `<strong>${k.window.from} to ${k.window.to}</strong>` : ''}</p>
      ${k.status === 'go' ? `<p>Surf breaking at up to ${k.surf.toFixed(1)} m, and calm enough to come back in through. Be off the water by ${k.window.to}.</p>`
        : k.status === 'care' ? `<p>Watch out for ${esc(k.reasons.slice(0, 3).map(r => r.text).join(', '))}. Be off the water by ${k.window.to}.</p>`
        : `<p>${esc(kayakLine(k))}.</p>`}
      ${k.hours.length ? strip(k.hours.map(x => { const c = x.level == null ? 'unknown' : ['go', 'care', 'no'][x.level]; return [x.h.time, c, x.reasons.length ? cap(x.reasons.map(r => r.text).join(', ')) : c === 'go' ? 'Fine to be out' : 'No reading']; }),
        `Each hour of daylight: ✓ fine, ! take care, ✕ no. Judged for ${E.LIMITS[prefs.level].label.toLowerCase()} paddling and a ${prefs.trip} hour trip.`) : ''}
      <p class="small">This is a guide, not a promise. Watch the sets for 15 minutes before you launch. Wear a life jacket and tell someone when you will be back.</p></section>` : '';

    const shoreBox = `<section class="panel ${s.status}"><h3>From the beach</h3>
      <p class="verdict">${badge(s.status, s.title)}${s.window && !s.unsafe ? `<strong>Best ${s.window.from} to ${s.window.to}</strong>` : ''}</p>
      ${s.unsafe ? `<p>${esc(s.unsafe)}</p>` : s.why ? `<p>${esc(cap(s.why.join(', ')))}.</p>` : ''}
      ${s.sets && !s.unsafe ? '<p><b>Big sets.</b> Expect long lulls and then much bigger waves. Keep off low ledges and never turn your back on the sea.</p>' : ''}
      ${s.stormy && !s.unsafe ? '<p><b>Thunderstorms possible.</b> Put the rod down and leave if you hear thunder.</p>' : ''}
      ${s.hours.length ? strip(s.hours.map(x => { const b = E.shoreBand(x.score); return [x.h.time, x.unsafe ? 'no' : b.cls, x.unsafe || b.label]; }), '✓ good, ! fair, – slow, ✕ poor or unsafe.') : ''}</section>`;

    const mine = targets(v), rest = v.fish.filter(x => !mine.some(m => m.fish === x.fish)), open = rest.filter(x => !x.closed), shut = rest.filter(x => x.closed);
    const fishBox = `${mine.map(x => `<section class="panel"><h3>${esc(short(x.fish))} here</h3><p>${SEASON_WORDS[x.season]}. The bars show the good months.</p>${fishRow(x, v).replace('<details', '<details open')}</section>`).join('')}<section><h3>${mine.length ? 'What else may bite' : 'What may bite'}</h3>${open.length ? open.slice(0, 6).map(x => fishRow(x, v)).join('') : '<p class="muted">Nothing to go on for this day.</p>'}
      ${shut.map(x => fishRow(x, v)).join('')}</section>`;

    let before = '';
    if (lead && h) {
      const row = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`, sst = lead.sstChange;
      const w = lead.mainWind;
      before = `<section><h3>The days before</h3><p class="muted">The three days up to ${s.window ? s.window.from : '12:00'} ${dayName(v.d) === 'Today' ? 'today' : `on ${weekday(v.d)} ${nice(v.d)}`}.</p><dl>
        ${row('Wind', !lead.known ? 'Not enough readings' : w ? `Mostly ${E.WIND_NAMES[w.sector]}, ${w.hours} hours of it` : 'Light, nothing much')}
        ${row('Sea', lead.seaMax ? `Up to ${lead.seaMax.toFixed(1)} m${lead.seaDropping ? ' and settling now' : ''}` : 'No reading')}
        ${row('Water', E.ok(h.sst) ? `${h.sst.toFixed(0)}°C${sst == null ? '' : Math.abs(sst) < 0.5 ? ', steady' : `, ${sst > 0 ? 'up' : 'down'} ${Math.abs(sst).toFixed(1)}°C in two days`}` : 'No reading')}
        ${row('Rain', `${lead.rain72.toFixed(0)} mm`)}
        ${row('Colour', `${E.COLOURS[lead.colour]} (a guess from the rain, wind and swell)`)}
        ${row('Barometer', E.ok(h.press) ? `${h.press.toFixed(0)} hPa${lead.press24 == null ? '' : Math.abs(lead.press24) < 2 ? ', steady' : lead.press24 < 0 ? ', falling' : ', rising'}` : 'No reading')}
      </dl>${chart(v.f.hours.filter(x => x.time >= addDays(v.d, -3) && x.time < addDays(v.d, 2)).map(x => ({ time: x.time, v: x.press })), { label: 'Barometer, three days before to the day after', unit: 'hPa', digits: 0, split: now, tick: t => t.endsWith('T00:00') })}
      <p class="small">The barometer counts for little in the score. The wind and sea that come with it matter more.</p></section>`;
    }

    const cell = (x, d = 0) => E.ok(x) ? x.toFixed(d) : '?';
    const arrow = { in: '↑', out: '↓', high: 'High', low: 'Low' };
    const table = `<section><h3>Hour by hour</h3><div class="scroll"><table><thead><tr><th>Time</th><th>Wind<small>km/h</small></th><th>Gust<small>km/h</small></th><th>Swell<small>m, s</small></th><th>Surf<small>m</small></th><th>Tide</th><th>Rain<small>mm</small></th></tr></thead><tbody>
      ${v.all.filter(x => { const t = E.hourOf(x.time); return t >= SHORE_HOURS[0] && t <= SHORE_HOURS[1]; }).map(x => `<tr${x.time.slice(0, 13) === now.slice(0, 13) ? ' class="nowrow"' : ''}><th>${x.time.slice(11, 16)}</th>
        <td>${E.ok(x.windDir) ? E.compass(x.windDir) : ''} ${cell(x.windSpd)}</td><td>${cell(x.gust)}</td><td>${cell(x.swellH, 1)}, ${cell(x.swellPer)}</td><td>${cell(E.breaker(spot, x), 1)}</td><td>${arrow[x.tideMove] || '?'}</td><td>${cell(x.rain, 1)}</td></tr>`).join('')}
      </tbody></table></div><p class="small">Swell is out at sea. Surf is our estimate of the breaking height on this beach.</p></section>`;

    const tide = `<section><h3>Tide, moon and sun</h3><p>${v.turns.map(t => `${t.type} ${t.time.slice(11)}`).join(', ') || 'No tide reading'}. ${moon.name}${moon.spring ? ', spring tides' : ''}.${v.sun ? ` Sun up ${v.sun.rise.slice(11, 16)}, down ${v.sun.set.slice(11, 16)}.` : ''}</p>
      ${chart(v.all.map(x => ({ time: x.time, v: x.tide })), { label: 'Tide through the day', unit: 'm', marks: v.turns, split: day === 0 ? now : null, tick: t => +t.slice(11, 13) % 6 === 0 })}
      <p class="small">These come from a computer model. Check a tide table before you rely on them for ledges or gullies.</p></section>`;

    return `${head}${kayakBox}${shoreBox}${fishBox}${before}${tide}${table}
      <section class="sos"><h3>In trouble at sea</h3><p>Sea Rescue (NSRI) <a href="tel:0870949774">087 094 9774</a><br>Any emergency <a href="tel:112">112</a></p></section>`;
  }

  function spotsPage() {
    const rs = Object.entries(REGIONS).filter(([k]) => prefs.region === 'all' || prefs.region === k);
    return `<h2>Spots</h2><p class="muted">Tick a spot to keep it on the Forecast page. Tap its name for the forecast.</p>
      <label class="pick">Coast <select id="region"><option value="all">All of them</option>${Object.entries(REGIONS).map(([k, r]) => `<option value="${k}" ${prefs.region === k ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
      ${rs.map(([k, r]) => `<section><h3>${esc(r.name)}</h3><ul class="list">${SPOTS.filter(s => s.region === k).map(s => `<li>
        <input type="checkbox" id="c-${s.id}" data-tick="${s.id}" ${prefs.spots.includes(s.id) ? 'checked' : ''}><label class="tick" for="c-${s.id}"><span class="sr">Keep ${esc(s.name)} on the Forecast page</span></label>
        <a href="#/spot/${s.id}"><b>${esc(s.name)}</b><span>${s.launch ? 'Beach and kayak' : 'Beach'}</span></a></li>`).join('')}</ul></section>`).join('')}`;
  }

  function fishPage() {
    const region = REGIONS[prefs.region] ? prefs.region : byId[prefs.spots[0]]?.region || 'kznS', month = +nowSA().slice(5, 7), today = nowSA().slice(0, 10);
    const list = SPECIES.filter(f => +f.season[region].replace(/0/g, '')).sort((a, b) => f3(b) - f3(a));
    function f3(f) { return +f.season[region][month - 1] - (E.inClosed(f, today) ? 5 : 0); }
    return `<h2>Fish by season</h2><label class="pick">Coast <select id="region">${Object.entries(REGIONS).map(([k, r]) => `<option value="${k}" ${region === k ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
      <p class="muted">Tallest bars are the best months. This month is outlined.</p>
      ${list.map(f => { const tips = f.lead.filter(r => r.add > 0 && (!r.regions || r.regions.includes(region))); return `<article class="guide"><h3>${esc(f.name)}</h3>${E.inClosed(f, today) ? badge('no', 'Closed season') : ''}${season(f, region, month)}
        <p>${f.from === 'kayak' ? 'From the kayak. ' : f.from === 'both' ? 'From the beach or kayak. ' : ''}${esc(f.tip)} Bait: ${esc(f.bait)}.</p>
        <p>Likes ${f.likes.temp[1]} to ${f.likes.temp[2]}°C water, ${f.likes.sea[0] ? `${f.likes.sea[0]} to ${f.likes.sea[1]} m of sea` : `a sea under ${f.likes.sea[1]} m`} and ${['clear', 'slightly coloured', 'dirty', 'brown'][f.likes.colour]} water.</p>
        ${tips.length ? `<p><b>Good signs in the days before:</b> ${esc(tips.map(r => r.why).join(' '))}</p>` : ''}
        <p><b>Rules:</b> ${esc(rules(f))}.</p></article>`; }).join('')}
      <p class="small">You need a recreational permit, and no more than 10 fish a day in total. Limits here come from the SAAMBR and ORI list, which can change, and marine protected areas have their own rules. Check with the fisheries department (DFFE) before you keep a fish.</p>`;
  }

  function settingsPage() {
    const opt = (k, val, title, text) => `<label class="opt"><input type="radio" name="${k}" value="${val}" ${String(prefs[k]) === String(val) ? 'checked' : ''}><span><b>${title}</b>${text}</span></label>`;
    const L = E.LIMITS, say = l => `Surf up to ${l.surf[0]} m is fine, over ${l.surf[1]} m is a no. Wind over ${l.wind[1]} km/h is a no.`;
    return `<h2>Settings</h2><section><h3>Kayak through the surf</h3>${opt('level', 'cautious', 'Cautious', say(L.cautious))}${opt('level', 'experienced', 'Experienced', say(L.experienced))}</section>
      <section><h3>Usual time on the water</h3>${[2, 3, 4, 5, 6].map(n => opt('trip', n, `${n} hours`, '')).join('')}<p class="small">The app only says you can launch if the whole trip looks safe, including coming back in.</p></section>
      <section><h3>About the forecast</h3><p>Wind, rain, pressure, swell, tide and water temperature come from Open-Meteo, a free service that combines national weather models. The ratings are this app's own, built from fishing guides, angling reports and paddling safety advice.</p>
      <p>The computer sees the open sea, not the sandbank in front of you. Your own eyes on the beach always win.</p></section>`;
  }

  /* ------------------------------------------------------------------ running */
  const route = () => { const [a, b] = location.hash.replace(/^#\/?/, '').split('/'); return a === 'spot' && byId[b] ? { page: 'spot', spot: byId[b] } : { page: ['spots', 'fish', 'settings'].includes(a) ? a : 'home' }; };
  let problem = null;

  function draw() {
    const r = route(), view = $('#view');
    charts = [];
    view.innerHTML = r.page === 'spot' ? spotPage(r.spot) : { home, spots: spotsPage, fish: fishPage, settings: settingsPage }[r.page]();
    document.querySelectorAll('[data-tab]').forEach(a => { if (a.dataset.tab === (r.page === 'spot' ? 'home' : r.page)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    view.querySelector('.days [aria-pressed="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    wireCharts(view);
    const shown = r.page === 'spot' ? [r.spot.id] : r.page === 'home' ? prefs.spots : [];
    const ages = shown.map(id => Data.stored(id)?.at).filter(Boolean), old = ages.length ? Date.now() - Math.min(...ages) : 0;
    const when = ages.length ? new Date(Math.min(...ages) + 2 * 3600e3).toISOString() : '';
    const stamp = when && `${dayName(when.slice(0, 10)).toLowerCase().replace('today', 'today at')} ${when.slice(11, 16)}`;
    $('#banner').innerHTML = !shown.length ? '' : problem && !ages.length ? '' : problem || old > 6 * 3600e3 ? `<p class="warn">Can't get a new forecast right now. This one is from ${stamp}.</p>` : ages.length ? `<p class="fresh">Forecast from ${stamp}</p>` : '';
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
    else if (t.dataset.region) { prefs.region = t.dataset.region; save(); location.hash = '#/spots'; }
    else if (t.dataset.save) { toggle(t.dataset.save); draw(); }
  });
  const toggle = id => { prefs.spots = prefs.spots.includes(id) ? prefs.spots.filter(x => x !== id) : [...prefs.spots, id]; save(); };
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'region') { prefs.region = t.value; save(); draw(); }
    else if (t.dataset.tick) toggle(t.dataset.tick);
    else if (t.name === 'level' || t.name === 'trip') { prefs[t.name] = t.name === 'trip' ? +t.value : t.value; save(); }
  });
  window.addEventListener('hashchange', () => { scrollTo(0, 0); load(); });
  // reopened from the Home Screen hours later: bring it up to date
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  load();

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
