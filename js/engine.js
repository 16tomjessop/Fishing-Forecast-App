/* SCORING
   Pure functions: forecast hours in, plain verdicts out. No page code here, so it can be tested in Node.
   One hour is { time, windSpd, windDir, gust, rain, cloud, code, press, swellH, swellHMax, swellDir,
   swellPer, waveH, tide, sst }. Speeds are km/h, heights metres, times local 'YYYY-MM-DDTHH:MM'.
   A missing reading stays null. It must never turn into 0, or a gap in the data would look like a flat sea. */
(function (root) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const ok = v => typeof v === 'number' && Number.isFinite(v);
  const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
  const angleDiff = (a, b) => { const d = Math.abs(((a - b) % 360 + 360) % 360); return d > 180 ? 360 - d : d; };
  const compass = deg => ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
  /* 10 inside [lo, hi], falling to 0 at min and max */
  const plateau = (v, min, lo, hi, max) => v < lo ? clamp((v - min) / ((lo - min) || 1), 0, 1) * 10
    : v > hi ? clamp((max - v) / ((max - hi) || 1), 0, 1) * 10 : 10;
  const m1 = v => `${v.toFixed(1)} m`;
  const kmh = v => `${Math.round(v)} km/h`;
  const hourOf = t => +t.slice(11, 13);
  const mins = t => Date.parse(`${t}:00Z`) / 60000;

  /* ---------------------------------------------------------------- the sea */

  /* Open-sea waves trimmed for the way the beach faces and its shelter. */
  function beachWave(spot, h, swell = h.swellH) {
    if (!ok(swell) || !ok(h.waveH) || !ok(h.swellDir)) return null;
    const off = angleDiff(h.swellDir, spot.facing);
    const reach = off <= 45 ? 1 : off <= 90 ? 1 - (off - 45) / 45 * 0.25 : off <= 150 ? 0.75 - (off - 90) / 60 * 0.3 : 0.45;
    const chop = Math.sqrt(Math.max(0, h.waveH ** 2 - (h.swellH || 0) ** 2));
    return Math.sqrt((swell * reach) ** 2 + chop ** 2) * spot.shelter;
  }

  /* How high it breaks on the beach. Komar and Gaughan (1972): longer periods stand up taller. */
  function breaker(spot, h, swell) {
    const H = beachWave(spot, h, swell);
    if (H == null || !ok(h.swellPer) || h.swellPer <= 0) return null;
    return 0.39 * 9.81 ** 0.2 * (h.swellPer * H * H) ** 0.4;
  }

  /* ------------------------------------------------------------ kayak launch */

  /* Cautious on purpose. Each pair is [take care above this, a no above this]. */
  const LIMITS = { surf: [1.0, 1.5], sea: [1.5, 2.0], wind: [18, 25], gust: [30, 40], off: [13, 20] };
  const TRIP = 3;   // hours on the water, coming back in included
  const thunder = code => ok(code) && code >= 95;

  /* One hour on the kayak: level 0 go, 1 take care, 2 no, null when the data has a gap. */
  function kayakHour(spot, h) {
    const surf = breaker(spot, h);
    if (surf == null || !ok(h.windSpd) || !ok(h.windDir) || !ok(h.gust)) return { level: null, surf, reasons: [] };
    const reasons = [];
    const test = (key, v, [care, no], text) => { if (v > care) reasons.push({ key, level: v > no ? 2 : 1, text, v }); };

    test('surf', surf, LIMITS.surf, `surf breaking at about ${m1(surf)}`);
    test('sea', h.waveH * Math.max(spot.shelter, 0.6), LIMITS.sea, `${m1(h.waveH)} of sea behind the backline`);
    test('wind', h.windSpd, LIMITS.wind, `${kmh(h.windSpd)} of ${compass(h.windDir)} wind`);
    test('gust', h.gust, LIMITS.gust, `gusts of ${kmh(h.gust)}`);
    if (angleDiff(h.windDir, (spot.facing + 180) % 360) <= 60)
      test('off', h.windSpd, LIMITS.off, `an offshore wind of ${kmh(h.windSpd)} that would blow you out to sea`);
    if (h.swellPer < 6 && surf > LIMITS.surf[0] * 0.7) reasons.push({ key: 'period', level: 1, text: 'waves close together, with little gap to paddle out in' });
    if (h.swellPer >= 11 && surf > LIMITS.surf[0] * 0.7) reasons.push({ key: 'period', level: 1, text: 'long lulls that hide much bigger sets' });
    if (h.springHigh && surf > LIMITS.surf[0] * 0.7) reasons.push({ key: 'tide', level: 1, text: 'a heavy shorebreak near a big high tide' });
    if (thunder(h.code)) reasons.push({ key: 'storm', level: 2, text: 'thunderstorms' });
    else if (h.code === 45 || h.code === 48) reasons.push({ key: 'fog', level: 1, text: 'fog' });
    if (ok(h.rain) && h.rain >= 4) reasons.push({ key: 'rain', level: 1, text: 'heavy rain and poor visibility' });
    // the wave models disagree: judge by the highest one, and stop short of a plain "go"
    if (ok(h.swellHMax) && h.swellHMax > h.swellH * 1.25 && breaker(spot, h, h.swellHMax) > LIMITS.surf[0] && surf <= LIMITS.surf[0])
      reasons.push({ key: 'models', level: 1, text: 'forecasts that disagree about the swell' });

    reasons.sort((a, b) => b.level - a.level);
    return { level: reasons.length ? reasons[0].level : 0, surf, reasons };
  }

  /* The day on the kayak. The way back in matters as much as the launch, so a window only
     counts if every hour of the trip is fine and it is daylight throughout. */
  function kayakDay(spot, hours) {
    if (!spot.launch) return { status: 'none', title: 'Not a kayak launch', reasons: [], hours: [] };
    const each = hours.map(h => ({ h, ...kayakHour(spot, h) }));
    const runs = max => {
      const out = []; let run = [];
      const close = () => { if (run.length > TRIP) out.push(run); run = []; };
      each.forEach(x => {
        const joined = !run.length || mins(x.h.time) - mins(run[run.length - 1].h.time) === 60;
        if (x.level == null || x.level > max) close(); else { if (!joined) close(); run.push(x); }
      });
      close();
      return out.sort((a, b) => b.length - a.length)[0] || null;
    };
    const span = r => ({ from: r[0].h.time.slice(11, 16), to: r[r.length - 1].h.time.slice(11, 16) });
    const known = each.filter(x => x.level != null);
    const common = list => {
      const by = {};
      list.forEach(x => x.reasons.forEach(r => {
        const n = (by[r.key]?.n || 0) + 1, worse = !by[r.key] || r.level > by[r.key].level || (r.level === by[r.key].level && r.v > by[r.key].v);
        by[r.key] = { ...(worse ? r : by[r.key]), n };   // keep the wording from the worst hour
      }));
      return Object.values(by).sort((a, b) => b.level - a.level || b.n - a.n);
    };
    if (!each.length) return { status: 'over', title: 'No time left today', reasons: [], hours: each };
    if (known.length < Math.min(each.length, TRIP + 1) || !known.length)
      return { status: 'unknown', title: "Can't say", reasons: [], hours: each };
    const go = runs(0);
    if (go) return { status: 'go', title: 'You can launch', window: span(go), reasons: [], hours: each, surf: Math.max(...go.map(x => x.surf)) };
    const care = runs(1);
    if (care) return { status: 'care', title: 'Only with care', window: span(care), reasons: common(care), hours: each, surf: Math.max(...care.map(x => x.surf)) };
    const reasons = common(known);
    if (!reasons.some(r => r.level === 2)) return { status: 'over', title: `Less than ${TRIP} hours left`, reasons, hours: each };
    return { status: 'no', title: "Don't launch", reasons: reasons.filter(r => r.level === 2), hours: each, surf: Math.max(...known.map(x => x.surf)) };
  }

  /* ------------------------------------------------------ the days leading up */

  const SECTORS = { NE: [10, 90], SE: [90, 175], SW: [180, 285], NW: [285, 370] };
  const inSector = (dir, name) => { const [a, b] = SECTORS[name]; const d = ((dir % 360) + 360) % 360; return (d >= a && d < b) || (d + 360 >= a && d + 360 < b); };

  /* What the wind, sea, rain and water did in the days before hour i. */
  function leadUp(spot, hours, i) {
    const back = (from, to = 0) => hours.slice(Math.max(0, i - from), Math.max(0, i - to));
    const vals = (list, key) => list.map(h => h[key]).filter(ok);
    const h = hours[i], d3 = back(72), d2 = back(48);
    const l = { known: vals(d3, 'windSpd').length >= 48 };

    /* did it blow from this side for at least `n` hours, between `from` and `to` hours ago? */
    l.blew = (sector, n, from, to = 0, min = 18) =>
      back(from, to).filter(x => ok(x.windSpd) && ok(x.windDir) && x.windSpd >= min && inSector(x.windDir, sector)).length >= n;
    /* ...and on how many of the last three days did it blow for a good part of the day? */
    l.blewDays = (sector, days) => [[24, 0], [48, 24], [72, 48]].filter(([a, b]) => l.blew(sector, 5, a, b)).length >= days;
    l.rain72 = vals(d3, 'rain').reduce((s, x) => s + x, 0);

    const seas = d3.map(x => beachWave(spot, x)).filter(ok), now = beachWave(spot, h);
    l.seaMax = seas.length ? Math.max(...seas) : 0;
    l.seaDropping = ok(now) && l.seaMax >= 1.8 && now < l.seaMax * 0.8;

    const then = vals(back(54, 42), 'sst');
    l.sstChange = then.length && ok(h.sst) ? h.sst - mean(then) : null;
    const p3 = hours[i - 3]?.press, p24 = hours[i - 24]?.press;
    l.press3 = ok(p3) && ok(h.press) ? h.press - p3 : null;
    l.press24 = ok(p24) && ok(h.press) ? h.press - p24 : null;

    /* water colour, estimated from rain, chop and swell. 0 clear .. 3 brown */
    let c = 0;
    if (spot.ground.includes('river')) c += l.rain72 >= 40 ? 2 : l.rain72 >= 15 ? 1 : 0;
    else c += l.rain72 >= 50 ? 1 : 0;
    const onshore = d2.filter(x => ok(x.windSpd) && ok(x.windDir) && x.windSpd >= 25 && angleDiff(x.windDir, spot.facing) <= 75).length;
    if (onshore >= 8) c++;
    const seas2 = d2.map(x => beachWave(spot, x)).filter(ok);
    if (seas2.length && Math.max(...seas2) >= 2.2) c++;
    l.colour = clamp(c, 0, 3);

    const winds = d3.filter(x => ok(x.windSpd) && ok(x.windDir) && x.windSpd >= 18);
    const count = Object.keys(SECTORS).map(s => [s, winds.filter(x => inSector(x.windDir, s)).length]).sort((a, b) => b[1] - a[1]);
    l.mainWind = count[0][1] >= 6 ? { sector: count[0][0], hours: count[0][1] } : null;
    return l;
  }

  const COLOURS = ['Clear', 'A little colour', 'Dirty', 'Brown'];
  const WIND_NAMES = { NE: 'north-easter', SE: 'south-easter', SW: 'south-wester', NW: 'north-wester' };

  /* ------------------------------------------------------------- off the beach */

  function lightScore(h, sun, kind) {
    if (!sun?.rise || !sun?.set) return 6;
    const t = hourOf(h.time) + 0.5, r = hourOf(sun.rise) + +sun.rise.slice(14, 16) / 60, s = hourOf(sun.set) + +sun.set.slice(14, 16) / 60;
    const near = Math.min(Math.abs(t - r), Math.abs(t - s));
    if (near <= 1.5) return 10;
    if (t < r || t > s) return kind === 'night' ? 9 : 4;
    return near <= 3 ? 6 : 2.5 + (ok(h.cloud) ? h.cloud / 100 * 2.5 : 0);
  }

  const tideScore = h => h.tideMove == null ? 5 : h.tideMove === 'in' ? (h.tideFrac >= 0.3 ? 10 : 7.5) : h.tideMove === 'high' ? 8.5 : h.tideMove === 'low' ? 4 : (h.tideFrac >= 0.6 ? 6.5 : 4.5);

  /* One hour of standing on the beach or rocks: can you cast, is the water working, is it safe? */
  function shoreHour(spot, h, sun, lead) {
    const wave = beachWave(spot, h), surf = breaker(spot, h);
    if (wave == null || surf == null || !ok(h.windSpd) || !ok(h.windDir)) return { score: null, reasons: [], unsafe: null };
    const onshore = angleDiff(h.windDir, spot.facing) <= 70;
    const offshore = angleDiff(h.windDir, (spot.facing + 180) % 360) <= 60;
    const rocks = spot.ground[0] === 'rock';

    const wind = clamp(plateau(h.windSpd, -1, 0, onshore ? 8 : 12, onshore ? 34 : 40) + (offshore ? 0.5 : 0), 0, 10);
    const sea = plateau(wave, 0.2, 1.0, 1.7, 3.0);
    const rain = !ok(h.rain) ? 7 : h.rain < 0.3 ? 10 : h.rain < 1.5 ? 6.5 : 2;
    const press = lead?.press3 == null ? 5 : lead.press3 < -0.4 ? 7.5 : lead.press3 > 1 ? 4 : 5.5;
    const parts = { wind, sea, tide: tideScore(h), light: lightScore(h, sun, 'low'), rain, press };
    const W = { wind: 0.30, sea: 0.28, tide: 0.14, light: 0.16, rain: 0.08, press: 0.04 };
    let score = Object.keys(W).reduce((s, k) => s + parts[k] * W[k], 0);
    // one bad thing spoils it, however good the rest is
    score = Math.min(score, 3 + wind * 0.75, 3 + sea * 0.75);
    /* Every day has a dawn and a pushing tide, so they pick the hour but say nothing about whether
       today is better than tomorrow. `day` leaves them out, and sets the verdict for the day. */
    const day = Math.min(wind * 0.45 + sea * 0.38 + rain * 0.09 + press * 0.08, 2 + wind * 0.8, 2 + sea * 0.8);

    let unsafe = null;
    if (thunder(h.code)) unsafe = 'Thunderstorms about. A carbon rod is a lightning rod.';
    else if (surf > (rocks ? 3.0 : 3.6)) unsafe = `Surf of about ${m1(surf)}. Stay well back from the water.`;
    else if (h.gust > 65) unsafe = `Gusts of ${kmh(h.gust)}.`;
    if (unsafe) score = Math.min(score, 1.5);
    const sets = !unsafe && ((h.swellPer >= 11 && surf > 1.8) || (rocks && surf > 2.3));
    return { score: clamp(score, 0, 10), day: unsafe ? Math.min(day, 1.5) : clamp(day, 0, 10), parts, unsafe, sets, surf, wave, onshore, offshore };
  }

  const shoreBand = s => s == null ? { label: "Can't say", cls: 'unknown' } : s < 3.5 ? { label: 'Poor', cls: 'no' } : s < 5.5 ? { label: 'Slow', cls: 'low' }
    : s < 7.5 ? { label: 'Fair', cls: 'care' } : s < 9 ? { label: 'Good', cls: 'go' } : { label: 'Very good', cls: 'best' };

  /* ---------------------------------------------------------------- the fish */

  const inClosed = (f, date) => (f.closed || []).some(([fromM, fromD, toM, toD]) => {
    const v = +date.slice(5, 7) * 100 + +date.slice(8, 10);
    return v >= fromM * 100 + fromD && v <= toM * 100 + toD;
  });

  function fishHere(f, spot) {
    if (f.only && !f.only.includes(spot.id)) return false;
    if (f.from === 'kayak' && !spot.launch) return false;
    return f.ground.some(g => spot.ground.includes(g));
  }

  function fishHour(f, spot, h, sun, lead) {
    const month = +h.time.slice(5, 7), season = +f.season[spot.region][month - 1];
    if (!season || !fishHere(f, spot)) return null;
    const wave = beachWave(spot, h);
    if (wave == null || !ok(h.windSpd)) return null;
    const { likes: k, weigh: w } = f, p = {};
    if (ok(h.sst)) p.temp = plateau(h.sst, ...k.temp);
    p.sea = plateau(wave, k.sea[0] - 0.9, k.sea[0], k.sea[1], k.sea[1] + 1.2);
    p.colour = 10 - Math.abs(lead.colour - k.colour) * 3.5;
    p.wind = plateau(h.windSpd, -1, 0, k.wind * 0.5, k.wind * 1.6);
    if (k.press && lead.press3 != null) p.press = k.press === 'falling' ? clamp(6 - lead.press3 * 2, 2, 10) : 10 - clamp(Math.abs(lead.press3) * 3, 0, 8);
    if (k.light) p.light = lightScore(h, sun, k.light);
    if (k.tide) p.tide = tideScore(h);
    if (k.rain) p.rain = k.rain === 'after' ? clamp(4 + lead.rain72 / 5, 4, 10) : !ok(h.rain) ? 7 : h.rain < 0.3 ? 10 : 4;
    const keys = Object.keys(p).filter(x => w[x]);
    const over = ks => ks.reduce((s, x) => s + p[x] * w[x], 0) / ks.reduce((s, x) => s + w[x], 0);
    const fit = over(keys), dayFit = over(keys.filter(x => x !== 'light' && x !== 'tide'));   // as in shoreHour, light and tide only pick the hour
    const hits = lead.known ? f.lead.filter(r => (!r.regions || r.regions.includes(spot.region)) && r.when(lead, spot, month)) : [];
    const extra = clamp(hits.reduce((s, r) => s + r.add, 0), -2.5, 2) * 0.6;
    const score = clamp([0, 1.5, 4.5, 7.5][season] * 0.45 + dayFit * 0.55 + extra, 0, 10);
    return { score, pick: fit, season, parts: p, hits };
  }

  const FIT_WORDS = {
    temp: [(h) => `water at ${Math.round(h.sst)}°C suits them`, (h, f) => `${Math.round(h.sst)}°C water is too ${h.sst < f.likes.temp[1] ? 'cold' : 'warm'} for them`],
    sea: [() => 'the right amount of swell', (h, f, wv) => wv < f.likes.sea[0] ? 'the sea is too flat' : 'the sea is too rough'],
    colour: [(h, f, wv, l) => `${COLOURS[l.colour].toLowerCase()} water is right`, (h, f, wv, l) => l.colour > f.likes.colour ? 'the water is probably too dirty' : 'the water is probably too clear'],
    wind: [() => 'light enough wind', () => 'too much wind'],
  };

  /* Every fish worth trying that day, best first, with the reason. */
  function fishDay(spot, hours, all, sun, SPECIES) {
    const date = hours[0]?.time.slice(0, 10);
    if (!date) return [];
    const at = new Map(all.map((h, i) => [h.time, i]));
    const leads = new Map(hours.map(h => [h.time, leadUp(spot, all, at.get(h.time))]));
    return SPECIES.map(f => {
      const scored = hours.map(h => ({ h, r: fishHour(f, spot, h, sun, leads.get(h.time)) })).filter(x => x.r);
      if (!scored.length) return null;
      const best = scored.reduce((a, b) => b.r.pick + b.r.score > a.r.pick + a.r.score ? b : a), lead = leads.get(best.h.time), wv = beachWave(spot, best.h);
      const rank = Object.keys(FIT_WORDS).filter(k => ok(best.r.parts[k])).map(k => ({ k, v: best.r.parts[k], w: f.weigh[k] || 1 }));
      const plus = rank.filter(x => x.v >= 8.5 && x.w >= 2).sort((a, b) => b.w - a.w).slice(0, 2).map(x => FIT_WORDS[x.k][0](best.h, f, wv, lead));
      const minus = rank.filter(x => x.v <= 4 && x.w >= 2).sort((a, b) => a.v - b.v).slice(0, 1).map(x => FIT_WORDS[x.k][1](best.h, f, wv, lead));
      return { fish: f, score: best.r.score, season: best.r.season, time: best.h.time.slice(11, 16), hits: best.r.hits, plus, minus, closed: inClosed(f, date) };
    }).filter(Boolean).sort((a, b) => b.score - a.score);
  }
  const fishBand = s => s < 5 ? { label: 'Unlikely', cls: 'no' } : s < 6.3 ? { label: 'Outside chance', cls: 'low' } : s < 7.6 ? { label: 'Fair chance', cls: 'care' } : s < 9 ? { label: 'Good chance', cls: 'go' } : { label: 'Very good chance', cls: 'best' };

  /* Most likely first. A fish you cannot get to that day (kayak only, no launch) or may not keep
     (closed season) goes below everything you can, however well it scores. */
  function fishOrder(list, kayakStatus) {
    const rank = x => x.closed ? 2 : x.fish.from === 'kayak' && !['go', 'care'].includes(kayakStatus) ? 1 : 0;
    return [...list].sort((a, b) => rank(a) - rank(b) || b.score - a.score);
  }

  /* The best two to four hours on the beach, and what drives the verdict. */
  function shoreDay(spot, hours, all, sun) {
    const at = new Map(all.map((h, i) => [h.time, i]));
    const each = hours.map(h => ({ h, ...shoreHour(spot, h, sun, leadUp(spot, all, at.get(h.time))) }));
    const known = each.filter(x => x.score != null);
    if (!each.length) return { status: 'over', title: 'No time left today', hours: each };
    if (known.length < Math.min(3, each.length)) return { status: 'unknown', title: "Can't say", hours: each };
    let best = null;
    for (const n of [3, 4, 2, 1]) {
      for (let i = 0; i + n <= each.length; i++) {
        const w = each.slice(i, i + n);
        if (w.some(x => x.score == null)) continue;
        const s = mean(w.map(x => x.score)) + (n >= 3 ? 0 : -1);
        if (!best || s > best.s + (n === 4 ? -0.15 : 0.001)) best = { s, w };
      }
    }
    // a day that is fishable for hours beats one that only offers a gap
    const score = 0.75 * mean(best.w.map(x => x.day)) + 0.25 * mean(known.map(x => x.day)), b = shoreBand(score), mid = best.w[Math.floor(best.w.length / 2)];
    const end = `${String((hourOf(best.w[best.w.length - 1].h.time) + 1) % 24).padStart(2, '0')}:00`;
    const unsafe = known.every(x => x.unsafe) ? known[0].unsafe : null;
    const P = { wind: mean(best.w.map(x => x.parts.wind)), sea: mean(best.w.map(x => x.parts.sea)) };
    const why = [];
    const dir = mid.onshore ? 'in your face' : mid.offshore ? 'from behind you' : 'from the side';
    why.push(`${compass(mid.h.windDir)} wind at ${kmh(mid.h.windSpd)} ${dir}${P.wind >= 8.5 ? ', easy casting' : P.wind < 4.5 ? ', hard casting' : ''}`);
    why.push(mid.wave < 0.6 ? 'a flat sea with little to stir up food' : P.sea >= 8 ? 'good working water' : mid.wave > 1.9 ? 'a rough sea' : 'a smallish sea');
    if (mid.h.tideMove === 'in') why.push('a pushing tide');
    return { status: unsafe ? 'no' : b.cls, title: unsafe ? 'Stay off the rocks and beach' : b.label, score, unsafe, why, hours: each,
      sets: best.w.some(x => x.sets), window: { from: best.w[0].h.time.slice(11, 16), to: end },
      stormy: known.some(x => thunder(x.h.code)) };
  }

  /* ----------------------------------------------------------------- the tide */

  /* Highs and lows, placed between the hourly readings with a curve through three points. */
  function tideTurns(hours) {
    const out = [];
    for (let i = 1; i < hours.length - 1; i++) {
      const a = hours[i - 1].tide, b = hours[i].tide, c = hours[i + 1].tide;
      if (!ok(a) || !ok(b) || !ok(c)) continue;
      const high = b > a && b >= c, low = b < a && b <= c;
      if (!high && !low) continue;
      const shift = 0.5 * (a - c) / (a - 2 * b + c), t = mins(hours[i].time) + shift * 60;
      out.push({ type: high ? 'High' : 'Low', mins: t, time: new Date(Math.round(t) * 60000).toISOString().slice(0, 16), v: b - 0.25 * (a - c) * shift });
    }
    return out;
  }

  /* Mean level above chart datum in metres at each port, from the SA Navy Hydrographic Office tide tables. */
  const PORTS = [['Port Nolloth', -29.26, 16.87, 1.09], ['Saldanha', -33.02, 17.95, 0.99], ['Cape Town', -33.91, 18.43, 0.98], ["Simon's Town", -34.19, 18.44, 1.00],
    ['Hermanus', -34.42, 19.24, 1.02], ['Mossel Bay', -34.18, 22.15, 1.17], ['Knysna', -34.05, 23.05, 1.06], ['Gqeberha', -33.96, 25.63, 1.04],
    ['East London', -33.03, 27.91, 1.02], ['Durban', -29.87, 31.05, 1.11], ['Richards Bay', -28.80, 32.08, 1.20]];

  /* What to add to the model's tide, which is measured from sea level, to read like a printed tide table. */
  function tideOffset(spot, hours) {
    const known = hours.map(h => h.tide).filter(ok);
    if (known.length < 72) return null;   // too short to know where its middle is
    const away = p => Math.hypot(p[1] - spot.lat, (p[2] - spot.lon) * 0.85);
    return PORTS.reduce((a, b) => away(b) < away(a) ? b : a)[3] - mean(known);
  }

  function tagTides(hours) {
    const turns = tideTurns(hours);
    const highs = turns.filter(t => t.type === 'High').map(t => t.v).sort((a, b) => a - b);
    const range = t => { const i = turns.indexOf(t), n = turns[i + 1] || turns[i - 1]; return n ? Math.abs(t.v - n.v) : 0; };
    hours.forEach(h => {
      h.tideMove = null; h.tideFrac = null; h.springHigh = false;
      if (!ok(h.tide)) return;
      const t = mins(h.time), n = turns.findIndex(x => x.mins > t);
      if (n < 1) return;
      const prev = turns[n - 1], next = turns[n];
      h.tideFrac = clamp((h.tide - Math.min(prev.v, next.v)) / (Math.abs(prev.v - next.v) || 1), 0, 1);
      const near = [prev, next].find(x => Math.abs(x.mins - t) <= 30);
      h.tideMove = near ? near.type.toLowerCase() : next.type === 'High' ? 'in' : 'out';
      const hi = [prev, next].find(x => x.type === 'High' && Math.abs(x.mins - t) <= 90);
      h.springHigh = !!hi && highs.length > 3 && range(hi) >= 1.7;
    });
    return turns;
  }

  /* ------------------------------------------------------------- the pressure */

  /* Where hour i sits between one high or low and the next. The barometer also breathes up and down a
     little twice a day, so this works on a 24 hour average, and a swing under 2 hPa is not a turn. */
  function pressureCycle(hours, i) {
    const SWING = 2, smooth = hours.map((h, k) => {
      const day = hours.slice(k - 12, k + 13).map(x => x.press);
      if (k < 12 || day.length < 25 || !day.every(ok)) return null;
      return (day.reduce((a, b) => a + b, 0) - (day[0] + day[24]) / 2) / 24;
    });
    const now = hours[i]?.press;
    if (!ok(now) || smooth[i] == null) return null;
    // only the unbroken stretch around hour i
    let a = i, z = i;
    while (smooth[a - 1] != null) a--;
    while (smooth[z + 1] != null) z++;
    const turns = []; let hi = a, lo = a, dir = 0;
    for (let k = a; k <= z; k++) {
      if (smooth[k] > smooth[hi]) hi = k;
      if (smooth[k] < smooth[lo]) lo = k;
      if (dir !== -1 && smooth[hi] - smooth[k] >= SWING) { turns.push({ type: 'High', k: hi, sure: hi > a }); dir = -1; lo = k; }
      else if (dir !== 1 && smooth[k] - smooth[lo] >= SWING) { turns.push({ type: 'Low', k: lo, sure: lo > a }); dir = 1; hi = k; }
    }
    if (dir) turns.push({ type: dir > 0 ? 'High' : 'Low', k: dir > 0 ? hi : lo, sure: (dir > 0 ? hi : lo) < z });
    // put each turn on the real curve, at the highest or lowest reading near it
    turns.forEach(t => {
      let at = t.k;
      for (let k = Math.max(0, t.k - 9); k <= Math.min(hours.length - 1, t.k + 9); k++)
        if (ok(hours[k].press) && (t.type === 'High' ? hours[k].press > hours[at].press : hours[k].press < hours[at].press)) at = k;
      t.time = hours[at].time; t.v = hours[at].press;
    });
    const n = turns.findIndex(t => t.time > hours[i].time), next = n < 0 ? null : turns[n], prev = n < 0 ? turns[turns.length - 1] : turns[n - 1];
    // at a turn only when the reading itself is close to it, in time and in pressure
    const gap = t => Math.abs(mins(t.time) - mins(hours[i].time));
    const top = [prev, next].filter(t => t?.sure && gap(t) <= 360 && Math.abs(t.v - now) < SWING).sort((x, y) => gap(x) - gap(y))[0];
    const phase = top ? top.type.toLowerCase() : next ? next.type === 'High' ? 'rising' : 'falling' : 'steady';
    return { phase, now, prev: prev?.sure ? prev : null, next: next?.sure ? next : null, turns: turns.filter(t => t.sure) };
  }

  /* Days since new moon, from a known new moon and the mean lunar month. Good to about half a day. */
  function moon(date) {
    const age = (((Date.parse(`${date}T10:00:00Z`) - Date.UTC(2000, 0, 6, 18, 14)) / 86400000) % 29.530588 + 29.530588) % 29.530588;
    const names = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
    return { age, name: names[Math.round(age / 29.530588 * 8) % 8], spring: Math.min(age, Math.abs(age - 14.77), 29.53 - age) <= 2.5 };
  }

  const api = { Engine: { clamp, ok, mean, angleDiff, compass, plateau, beachWave, breaker, LIMITS, TRIP, kayakHour, kayakDay, leadUp, COLOURS, WIND_NAMES,
    shoreHour, shoreDay, shoreBand, fishHour, fishDay, fishHere, fishBand, fishOrder, inClosed, tideTurns, tideOffset, tagTides, pressureCycle, moon, mins, hourOf } };
  if (typeof module !== 'undefined') module.exports = api; else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
