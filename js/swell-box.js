/* SWELL MAP BOX
   The photo, labels, buttons and hour slider around the animation in maps.js. Brought over from the
   Poobums surf app. One box belongs to one spot and is kept while the page around it is redrawn. */
const SwellBox = (() => {
  const E = Engine, $ = (el, name) => el.querySelector(`[data-map-${name}]`);
  const esc = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const LABELS = ['open', 'wind', 'zoom', 'play'];

  /* Swell from behind the cape reaches these spots only by bending around it, and the forecast's grid is
     too coarse to show that. In satellite photos it always arrives from about `limit`, so swell forecast
     from up to 60° behind that is brought back to it. 1: the blocked side is clockwise of the limit. */
  const CAPE = { jbay: [174, 1], stfrancis: [171, 1], houtbay: [235, -1], melkbos: [239, -1] };
  function arrives(id, from) {
    const [limit, side] = CAPE[id] || [], past = (from - limit) * side;
    return past > 0 && past <= 60 ? limit : from;
  }
  // words, not metres: the seabed close to shore isn't known well enough for a number
  const shelter = s => s == null ? '' : s >= 0.8 ? 'Nearly full swell' : s >= 0.55 ? 'Most of the swell' : s >= 0.3 ? 'Partly sheltered' : 'Mostly sheltered';
  const windSide = (dir, facing) => E.angleDiff(dir, facing) <= 70 ? 'In your face' : E.angleDiff(dir, facing + 180) <= 60 ? 'From behind you' : 'From the side';

  function create(spot) {
    const box = document.createElement('section');
    box.className = 'swell';
    box.innerHTML = `<h3>Swell map</h3><div class="map-box">
        <img src="maps/${spot.id}.webp" alt="Satellite photo of the coast around ${esc(spot.name)}, north up"><canvas aria-hidden="true"></canvas>
        <div class="map-tag map-open" data-map-open></div>
        <div class="map-pin" data-map-pin hidden><i></i><b class="map-tag"></b></div>
        <div class="map-tag map-wind" data-map-wind hidden><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18.5"/><text x="20" y="9">N</text><path data-map-arrow d="M20 9 L27 21 L22 19.5 L22 31 L18 31 L18 19.5 L13 21 Z"/></svg><div><b></b><span></span></div></div>
        <div class="map-scale" data-map-scale></div>
        <div class="map-zoom" data-map-zoom><button type="button" data-map-in aria-label="Zoom in">+</button><button type="button" data-map-out aria-label="Zoom out">−</button></div>
        <button class="map-play" type="button" data-map-play aria-label="Play or pause the animation"></button>
        <div class="map-wait" data-map-wait>Working out the swell…</div></div>
      <label class="map-time"><output data-map-time></output><input type="range" min="0" step="1" data-map-hour aria-label="Hour shown on the map"></label>
      <div class="map-key small" data-map-key></div>`;
    const part = name => $(box, name), slider = part('hour');
    let hours = [], map = null, player = null, starting = false, nameSide = null, settle;

    // The name goes on the land side of the pin: of 24 places around it, the one covering least sea
    // without leaving the map or going under another label.
    function placeName() {
      const pin = part('pin'), tag = pin.querySelector('b'), size = player.css, w = tag.offsetWidth, h = tag.offsetHeight;
      if (pin.hidden || !w) return;
      const px = pin.offsetLeft, py = pin.offsetTop, others = LABELS.map(part);
      const best = Array.from({ length: 24 }, (_, i) => {
        const ux = Math.cos(i * Math.PI / 12), uy = Math.sin(i * Math.PI / 12);
        const reach = Math.min((w / 2 + 11) / Math.max(1e-6, Math.abs(ux)), (h / 2 + 11) / Math.max(1e-6, Math.abs(uy)));
        const left = px + ux * reach - w / 2, top = py + uy * reach - h / 2;
        const over = (l, t, r, b) => Math.max(0, Math.min(left + w, r) - Math.max(left, l)) * Math.max(0, Math.min(top + h, b) - Math.max(top, t)) / (w * h);
        const hidden = 1 - over(4, 4, size - 4, size - 4) + others.reduce((sum, o) => sum + over(o.offsetLeft, o.offsetTop, o.offsetLeft + o.offsetWidth, o.offsetTop + o.offsetHeight), 0);
        // it stays put while the map is dragged unless another side is clearly better
        return { i, left, top, cost: player.seaUnder(left / size, top / size, w / size, h / size) + 3 * hidden + reach / 2000 - (i === nameSide ? 0.12 : 0) };
      }).reduce((a, b) => b.cost < a.cost ? b : a);
      nameSide = best.i;
      tag.style.left = `${best.left - px}px`; tag.style.top = `${best.top - py}px`;
    }

    function showHour() {
      const h = hours[+slider.value];
      if (!player || !h) return;
      const time = h.time.slice(11, 16), swell = `${h.swellH.toFixed(1)} m ${E.compass(h.swellDir)}, ${Math.round(h.swellPer)} s`, wind = E.ok(h.windDir) && E.ok(h.windSpd);
      player.show({ from: arrives(spot.id, h.swellDir), period: h.swellPer });
      part('open').innerHTML = `<b>${swell}</b><span>Open sea swell</span>`;
      part('wind').hidden = !wind;
      if (wind) {
        // forecasts name the direction wind comes from; the arrow points where it is going
        part('arrow').setAttribute('transform', `rotate(${Math.round(h.windDir + 180) % 360} 20 20)`);
        part('wind').querySelector('b').textContent = `${E.compass(h.windDir)} ${Math.round(h.windSpd)} km/h`;
        part('wind').querySelector('span').textContent = windSide(h.windDir, spot.facing);
      }
      part('pin').querySelector('b').innerHTML = `${esc(spot.name)}<span>${shelter(player.share(map.pin))}</span>`;
      placeName();
      part('time').textContent = time;
      slider.setAttribute('aria-valuetext', `${time}, swell ${swell}`);
      part('key').innerHTML = `<span>Swell</span><i style="background:${SpotMap.swellKey}"></i><span>0 to ${(h.swellH * 1.1).toFixed(1)} m</span>`;
    }

    function showView({ zoom, x, y }) {
      const pin = part('pin'), left = (map.pin[0] - x) * zoom, top = (map.pin[1] - y) * zoom;
      pin.hidden = left < 0 || top < 0 || left > 1 || top > 1;
      pin.style.left = `${left * 100}%`; pin.style.top = `${top * 100}%`;
      placeName();
      const share = m => m / SpotMap.PHOTO_M * zoom, long = [1000, 500, 250, 100].find(m => share(m) <= 0.3);
      part('scale').style.width = `${share(long) * 100}%`;
      part('scale').textContent = long === 1000 ? '1 km' : `${long} m`;
      part('in').disabled = zoom >= SpotMap.MAX_ZOOM; part('out').disabled = zoom <= 1;
    }
    const showPlay = () => { part('play').textContent = player.playing ? '❚❚' : '▶'; part('play').setAttribute('aria-label', player.playing ? 'Pause the animation' : 'Play the animation'); };

    async function start() {
      starting = true;
      try { map = await SpotMap.loadSpot(spot.id); }
      catch (e) { starting = false; part('wait').textContent = 'No map to show. Check your signal and open the spot again.'; return; }
      await new Promise(done => setTimeout(done, 30));   // let the photo show before the sums
      if (!box.isConnected) { starting = false; return; }
      player = new SpotMap.Player(box, map);
      player.onView = showView;
      showHour(); showPlay(); showView(player.view);
      // zoom in on the spot while it is in sight, otherwise on the middle
      const by = factor => { const { zoom, x, y } = player.view, next = zoom * factor; player.zoomTo(next < 1.1 ? 1 : next, part('pin').hidden ? undefined : { x: (map.pin[0] - x) * zoom, y: (map.pin[1] - y) * zoom }); };
      part('in').onclick = () => by(1.6); part('out').onclick = () => by(1 / 1.6);
      part('play').onclick = () => { player.setPlaying(!player.playing); showPlay(); };
      part('wait').hidden = true;
    }

    slider.oninput = () => { part('time').textContent = hours[+slider.value].time.slice(11, 16); clearTimeout(settle); settle = setTimeout(showHour, 70); };

    /* The hours to slide through and the one to start on. The slider stays where it was put for the same day. */
    function show(list, time) {
      const good = list.filter(h => E.ok(h.swellH) && E.ok(h.swellDir) && E.ok(h.swellPer)), kept = hours[+slider.value]?.time;
      hours = good; box.hidden = !good.length;
      if (!good.length) return;
      const at = t => good.findIndex(h => h.time === t);
      slider.max = good.length - 1;
      slider.value = at(kept) >= 0 ? at(kept) : Math.max(0, at(time));
      if (player) { player.wake(); showHour(); } else if (!starting) start();
    }
    return { id: spot.id, el: box, show };
  }
  return { create };
})();
