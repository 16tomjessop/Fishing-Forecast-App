/* FORECAST DATA
   Free Open-Meteo marine and weather forecasts, for one group of spots at a time. Only the spots being
   looked at are fetched, because the free service counts every spot in a request. The last good forecast
   is kept on the phone for the beach, where there may be no signal. */
(function (root) {
  const MARINE = 'https://marine-api.open-meteo.com/v1/marine';
  const WEATHER = 'https://api.open-meteo.com/v1/forecast';
  const PAST = 5, AHEAD = 8;              // five days back for the lead-up, eight ahead
  const FRESH_MS = 2 * 3600e3;            // reuse a forecast younger than this
  const WAVE_MODELS = ['ecmwf_wam025', 'gwam', 'ncep_gfswave025'];
  const KEY = 'fishing-forecast:';
  const memory = new Map();
  const num = v => (typeof v === 'number' && Number.isFinite(v)) ? v : null;

  function stored(id) {
    if (memory.has(id)) return memory.get(id);
    try { const s = JSON.parse(localStorage.getItem(KEY + id)); if (s?.hours?.length) { memory.set(id, s); written.set(id, s.at); return s; } } catch (e) { /* nothing saved */ }
    return null;
  }
  /* Only favourites and opened spots go into the phone's storage: every spot at once would fill it. */
  const written = new Map();
  function keep(id) {
    const entry = memory.get(id);
    if (!entry || written.get(id) === entry.at) return;
    try { localStorage.setItem(KEY + id, JSON.stringify(entry)); written.set(id, entry.at); } catch (e) { /* storage full: this visit still works */ }
  }

  async function getJson(url) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(url, { signal: ctl.signal });
      const body = await r.json();
      if (!r.ok || body?.error) throw new Error(body?.reason || `The forecast service answered ${r.status}`);
      return Array.isArray(body) ? body : [body];
    } finally { clearTimeout(timer); }
  }

  /* Join the replies hour by hour. A gap stays null so nothing downstream mistakes it for calm. */
  function merge(marine, weather, models) {
    const m = marine.hourly, w = weather.hourly;
    const at = new Map(w.time.map((t, k) => [t, k]));
    const mod = models?.hourly, modAt = new Map((mod?.time || []).map((t, k) => [t, k]));
    const hours = m.time.map((time, k) => {
      const j = at.get(time), pick = key => j == null ? null : num(w[key]?.[j]);
      const h = { time, swellH: num(m.swell_wave_height?.[k]), swellDir: num(m.swell_wave_direction?.[k]), swellPer: num(m.swell_wave_period?.[k]),
        waveH: num(m.wave_height?.[k]), tide: num(m.sea_level_height_msl?.[k]), sst: num(m.sea_surface_temperature?.[k]),
        windSpd: pick('wind_speed_10m'), windDir: pick('wind_direction_10m'), gust: pick('wind_gusts_10m'), rain: pick('precipitation'),
        cloud: pick('cloud_cover'), code: pick('weather_code'), press: pick('pressure_msl') };
      const mk = modAt.get(time);
      const each = mk == null ? [] : WAVE_MODELS.map(x => num(mod[`swell_wave_height_${x}`]?.[mk])).filter(v => v != null);
      h.swellHMax = each.length > 1 ? Math.max(...each) : null;
      return h;
    });
    const sun = {};
    (weather.daily?.time || []).forEach((d, k) => { sun[d] = { rise: weather.daily.sunrise[k], set: weather.daily.sunset[k] }; });
    return { hours, sun };
  }

  async function fetchSpots(spots) {
    const where = `latitude=${spots.map(s => s.lat).join(',')}&longitude=${spots.map(s => s.lon).join(',')}`;
    const tz = 'timezone=Africa%2FJohannesburg', span = `past_days=${PAST}&forecast_days=${AHEAD}`;
    const [marine, weather, models] = await Promise.all([
      getJson(`${MARINE}?${where}&hourly=swell_wave_height,swell_wave_direction,swell_wave_period,wave_height,sea_level_height_msl,sea_surface_temperature&${span}&${tz}`),
      getJson(`${WEATHER}?${where}&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,cloud_cover,weather_code,pressure_msl&daily=sunrise,sunset&${span}&${tz}`),
      getJson(`${MARINE}?${where}&hourly=swell_wave_height&models=${WAVE_MODELS.join(',')}&forecast_days=${AHEAD}&${tz}`).catch(() => null),
    ]);
    if (marine.length !== spots.length || weather.length !== spots.length) throw new Error('The forecast came back incomplete');
    const at = Date.now();
    spots.forEach((s, i) => memory.set(s.id, { at, ...merge(marine[i], weather[i], models?.[i]) }));
  }

  /* Make sure these spots have a forecast. Throws only if a spot is left with nothing to show. */
  async function ensure(spots, { force = false } = {}) {
    const need = spots.filter(s => force || !stored(s.id) || Date.now() - stored(s.id).at > FRESH_MS);
    if (!need.length) return { error: null };
    try { await fetchSpots(need); return { error: null }; }
    catch (error) {
      if (need.some(s => !stored(s.id))) throw error;
      return { error };
    }
  }

  const api = { Data: { ensure, stored, keep, merge, PAST, AHEAD } };
  if (typeof module !== 'undefined') module.exports = api; else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
