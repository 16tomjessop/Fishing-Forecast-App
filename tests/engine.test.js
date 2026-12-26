/* node --test tests/*.test.js */
const test = require('node:test'), assert = require('node:assert/strict');
const { Engine: E } = require('../js/engine.js'), { SPOTS, REGIONS } = require('../js/spots.js'), { SPECIES } = require('../js/species.js'), { Data } = require('../js/data.js');
const spot = id => SPOTS.find(s => s.id === id);
const calm = { windSpd: 8, windDir: 200, gust: 14, rain: 0, cloud: 30, code: 1, press: 1016, swellH: 0.6, swellHMax: 0.65, swellDir: 110, swellPer: 9, waveH: 0.65, sst: 23 };
/* days of hourly readings; `change(i, h)` can alter any hour */
function run(start, days, base = {}, change = () => ({})) {
  const t0 = Date.parse(`${start}T00:00:00Z`);
  const hours = Array.from({ length: days * 24 }, (_, i) => {
    const h = { ...calm, ...base, time: new Date(t0 + i * 3600e3).toISOString().slice(0, 16), tide: 0.8 * Math.cos(i / 12.42 * 2 * Math.PI) };
    return { ...h, ...change(i, h) };
  });
  E.tagTides(hours); return hours;
}
const SUN = d => ({ rise: `${d}T05:00`, set: `${d}T19:00` });
const light = (hs, d) => hs.filter(h => h.time >= `${d}T05` && h.time <= `${d}T19:00`);
const day = (hs, d) => hs.filter(h => h.time >= `${d}T04` && h.time <= `${d}T21:00`);
const D = '2026-03-10', START = '2026-03-05', open = spot('winkelspruit');
const kayak = (base, change, s = open) => E.kayakDay(s, light(run(START, 7, base, change), D));

test('kayak: a small clean day is a go, all day', () => {
  const k = kayak({ swellH: 0.4, waveH: 0.45, swellHMax: 0.42 });
  assert.equal(k.status, 'go'); assert.deepEqual(k.window, { from: '05:00', to: '19:00' });
});
test('kayak: normal open-beach swell is a no, and says why', () => {
  const k = kayak({ swellH: 1.8, waveH: 2, swellPer: 11 });
  assert.equal(k.status, 'no'); assert.match(k.reasons[0].text, /surf breaking/);
});
test('kayak: longer period stands the same swell up taller', () => assert.ok(E.breaker(open, { ...calm, swellPer: 14 }) > E.breaker(open, { ...calm, swellPer: 7 })));
test('kayak: a sheltered launch can go when the open beach cannot', () => {
  const b = { swellH: 1.1, waveH: 1.15, swellHMax: 1.15 };
  assert.notEqual(kayak(b).status, 'go'); assert.equal(kayak(b, undefined, spot('vetchs')).status, 'go');
});
test('kayak: a missing reading is never treated as a flat sea', () => {
  for (const key of ['swellH', 'waveH', 'swellPer', 'swellDir', 'windSpd', 'windDir', 'gust']) {
    assert.equal(E.kayakHour(open, { ...calm, [key]: null }).level, null, key);
    assert.equal(kayak({ [key]: null }).status, 'unknown', key);
  }
});
test('kayak: a gap splits the window instead of being skipped over', () => {
  const k = kayak({ swellH: 0.4, waveH: 0.45, swellHMax: 0.42 }, i => i % 24 === 9 ? { windSpd: null } : {});
  assert.deepEqual(k.window, { from: '10:00', to: '19:00' });
});
test('kayak: wind arriving mid-trip rules out the launch before it', () => {
  const flat = { swellH: 0.4, waveH: 0.45, swellHMax: 0.42 }, windFrom = n => i => i % 24 >= n ? { windSpd: 40, gust: 60 } : {};
  assert.equal(kayak(flat, windFrom(8)).status, 'no');
  assert.deepEqual(kayak(flat, windFrom(9)).window, { from: '05:00', to: '08:00' });
});
test('kayak: offshore wind is judged harder than the same wind along the beach', () => {
  const flat = { ...calm, swellH: 0.4, waveH: 0.45, swellHMax: 0.42, windSpd: 17 };
  assert.equal(E.kayakHour(open, { ...flat, windDir: 210 }).level, 0); assert.equal(E.kayakHour(open, { ...flat, windDir: 302 }).level, 1);
});
test('kayak: thunder is a no, and disagreeing models stop a plain go', () => {
  assert.equal(E.kayakHour(open, { ...calm, code: 95 }).level, 2);
  assert.equal(E.kayakHour(open, { ...calm, swellH: 0.45, waveH: 0.5, swellHMax: 1.4 }).level, 1);
});
test('kayak: held to the cautious limits and a three hour trip', () => {
  assert.equal(E.TRIP, 3); assert.deepEqual(E.LIMITS, { surf: [1.0, 1.5], sea: [1.5, 2.0], wind: [18, 25], gust: [30, 40], off: [13, 20] });
});
test('kayak: an evening with too little light left is not blamed on the sea', () => {
  const hs = light(run(START, 7, { swellH: 0.4, waveH: 0.45 }), D).slice(-3);
  assert.equal(E.kayakDay(open, hs).status, 'over');
});

test('beach: working water beats a flat sea and a huge one', () => {
  const s = w => E.shoreHour(open, { ...calm, swellH: w, waveH: w, time: `${D}T17:00` }, SUN(D), null).score;
  assert.ok(s(1.3) > s(0.2)); assert.ok(s(1.3) > s(3.2));
});
test('beach: lightning and huge surf are flagged as unsafe', () => {
  const at = o => E.shoreHour(spot('portedward'), { ...calm, time: `${D}T17:00`, ...o }, SUN(D), null);
  assert.match(at({ code: 95 }).unsafe, /Thunder/); assert.match(at({ swellH: 3.5, waveH: 3.7, swellPer: 14 }).unsafe, /Surf/); assert.equal(at({}).unsafe, null);
});
test('beach: the day is rated on the weather, not on having a dawn', () => {
  const rate = o => { const hs = run(START, 7, { swellH: 1.2, waveH: 1.3, ...o }); return E.shoreDay(open, day(hs, D), hs, SUN(D)).score; };
  assert.ok(rate({}) > 8.5); assert.ok(rate({ windSpd: 30, windDir: 125 }) < 5.5); assert.ok(rate({ swellH: 0.3, waveH: 0.35 }) < 5.5);
});
test('beach: no data gives no score', () => assert.equal(E.shoreDay(open, day(run(START, 7, { waveH: null }), D), run(START, 7, { waveH: null }), SUN(D)).status, 'unknown'));

const fish = (id, base, change, d = D, start = START) => { const hs = run(start, 7, base, change); return E.fishDay(spot(id), day(hs, d), hs, SUN(d), SPECIES); };
const get = (list, id) => list.find(x => x.fish.id === id);
test('fish: days of north-easter lift rays in KZN', () => {
  const a = get(fish('mtunzini', {}), 'rays'), b = get(fish('mtunzini', {}, i => i > 72 && i < 116 ? { windSpd: 28, windDir: 45 } : {}), 'rays');
  assert.ok(b.score > a.score); assert.ok(b.hits.some(h => /north-easter/.test(h.why)));
});
test('fish: rain upriver lifts kob at a river mouth', () => {
  const a = get(fish('umkomaas', {}), 'kob'), b = get(fish('umkomaas', {}, i => i > 70 && i < 100 ? { rain: 2 } : {}), 'kob'); assert.ok(b.score > a.score);
});
test('fish: a sharp drop in water temperature hurts', () => {
  const a = get(fish('winkelspruit', {}), 'couta'), b = get(fish('winkelspruit', {}, i => i > 100 ? { sst: 19.5 } : {}), 'couta'); assert.ok(b.score < a.score - 2);
});
test('fish: opposite winds favour opposite corners of False Bay', () => {
  const blow = (id, dir) => get(fish(id, { swellDir: 200, sst: 18 }, i => i > 72 && i < 116 ? { windSpd: 30, windDir: dir } : {}), 'kob').score;
  assert.ok(blow('strandfontein', 135) > blow('strandfontein', 320)); assert.ok(blow('strand', 320) > blow('strand', 135));
});
test('fish: closed seasons', () => {
  const shad = SPECIES.find(f => f.id === 'shad'), gal = SPECIES.find(f => f.id === 'galjoen');
  for (const [f, d, want] of [[shad, '2026-09-30', false], [shad, '2026-10-01', true], [shad, '2026-11-30', true], [shad, '2026-12-01', false], [gal, '2026-10-14', false], [gal, '2026-10-15', true], [gal, '2026-12-31', true], [gal, '2027-01-01', true], [gal, '2028-02-29', true], [gal, '2027-03-01', false]]) assert.equal(E.inClosed(f, d), want, `${f.id} ${d}`);
});
test('fish: kayak fish are never listed where you cannot launch', () => { for (const s of SPOTS.filter(s => !s.launch)) for (const f of SPECIES) if (f.from === 'kayak') assert.equal(E.fishHere(f, s), false); });
test('pressure: knows where it is between a high and a low, and ignores the daily wobble', () => {
  // highs at hours 0, 96, 192 and lows at 48, 144, with a 1 hPa wobble twice a day on top
  const hs = run(START, 9, {}, i => ({ press: 1015 + 6 * Math.cos(i / 96 * 2 * Math.PI) + Math.cos(i / 12 * 2 * Math.PI) })), at = i => E.pressureCycle(hs, i);
  assert.equal(at(72).phase, 'rising'); assert.equal(at(72).prev.type, 'Low'); assert.equal(at(72).next.type, 'High');
  assert.equal(at(120).phase, 'falling'); assert.equal(at(96).phase, 'high'); assert.equal(at(144).phase, 'low');
  assert.ok(Math.abs(hs.findIndex(h => h.time === at(72).next.time) - 96) <= 6);
  assert.equal(E.pressureCycle(run(START, 9, {}, i => ({ press: 1015 + Math.cos(i / 12 * 2 * Math.PI) })), 100).phase, 'steady');
});
test('pressure: still falling until the reading is close to the low', () => {
  // the real case: 1008 and dropping, with a low of 1005.5 six hours off
  const hs = run(START, 9, {}, i => ({ press: i < 100 ? 1026 : i < 146 ? 1026 - (i - 100) * 20.5 / 46 : Math.min(1020, 1005.5 + (i - 146) * 0.6) })), at = i => E.pressureCycle(hs, i);
  assert.equal(at(140).phase, 'falling'); assert.equal(at(140).next.type, 'Low'); assert.equal(at(145).phase, 'low'); assert.equal(at(154).phase, 'rising');
});
test('tide: heights are given above the nearest port\'s chart datum', () => {
  const hs = run(START, 9), sum = hs.reduce((a, h) => a + h.tide, 0) / hs.length;
  assert.ok(Math.abs(E.tideOffset(spot('vetchs'), hs) + sum - 1.11) < 1e-9); assert.ok(Math.abs(E.tideOffset(spot('mosselbay'), hs) + sum - 1.17) < 1e-9);
  assert.equal(E.tideOffset(spot('vetchs'), hs.slice(0, 40)), null);
});
test('pressure: a gap is never guessed over', () => assert.equal(E.pressureCycle(run(START, 9, {}, i => i === 100 ? { press: null } : {}), 98), null));
test('fish: most likely first, with the ones you cannot reach or keep at the bottom', () => {
  const x = (id, score, from, closed = false) => ({ fish: { id, from }, score, closed });
  const list = [x('closed', 9, 'shore', true), x('boat', 8, 'kayak'), x('low', 4, 'shore'), x('high', 7, 'both')], ids = k => E.fishOrder(list, k).map(f => f.fish.id);
  assert.deepEqual(ids('go'), ['boat', 'high', 'low', 'closed']); assert.deepEqual(ids('no'), ['high', 'low', 'boat', 'closed']);
});
test('spots: every target fish exists and can be caught there', () => {
  for (const s of SPOTS) for (const id of s.target || []) { const f = SPECIES.find(x => x.id === id); assert.ok(f && E.fishHere(f, s), `${s.id} ${id}`); }
  assert.deepEqual(spot('bazley').target, ['shad']);
});
test('guide: every entry is complete', () => {
  for (const f of SPECIES) { for (const r in REGIONS) assert.match(f.season[r], /^[0-3]{12}$/, f.id + r); assert.equal(f.likes.temp.length, 4); for (const k in f.weigh) assert.ok(f.likes[k] !== undefined, `${f.id} ${k}`); }
  assert.equal(new Set(SPOTS.map(s => s.id)).size, SPOTS.length);
  for (const s of SPOTS) assert.ok(REGIONS[s.region] && s.lat < -26 && s.lat > -35 && s.lon > 17 && s.lon < 33 && s.ground.every(g => ['sand', 'rock', 'river'].includes(g)), s.id);
});
test('data: gaps stay null when the replies are joined', () => {
  const { hours } = Data.merge({ hourly: { time: ['2026-03-10T00:00', '2026-03-10T01:00'], swell_wave_height: [null, 1], wave_height: [1, 1] } }, { hourly: { time: ['2026-03-10T01:00'], wind_speed_10m: [5] } }, null);
  assert.equal(hours[0].swellH, null); assert.equal(hours[0].windSpd, null); assert.equal(hours[1].windSpd, 5); assert.equal(hours[1].gust, null);
});
test('tide and moon', () => {
  const t = E.tideTurns(run(START, 3)); const highs = t.filter(x => x.type === 'High'); assert.ok(Math.abs(highs[1].mins - highs[0].mins - 745) < 8);
  assert.equal(E.moon('2024-01-25').name, 'Full moon'); assert.equal(E.moon('2024-04-08').name, 'New moon');
});
test('underwater maps: every spot has both pictures and sound depth lines', () => {
  const fs = require('node:fs'), path = require('node:path'), at = f => path.join(__dirname, '../maps', f);
  for (const { id } of SPOTS) {
    for (const f of [`${id}-close.webp`, `${id}-far.webp`]) assert.ok(fs.statSync(at(f)).size > 1000, f);
    const window = {}; new Function('window', fs.readFileSync(at(`${id}-bed.js`), 'utf8'))(window);
    const bed = window.SPOT_BEDS[id];
    assert.ok(bed.passes >= 8 && bed.seen >= 0 && bed.seen <= 1 && bed.pin.every(v => v > 0 && v < 1), id);
    for (const [d, p] of [...bed.near, ...bed.far]) assert.ok(d >= 10 && p.length >= 4 && p.length % 2 === 0 && p.every(v => v >= 0 && v <= 1000), id);
    for (const t of bed.tops) assert.ok(t.d >= 5 && t.km > 0 && t.km <= 9 && t.to >= 0 && t.to <= 360, id);
  }
});
