/* UNDERWATER MAP BOX
   Two pictures made by tools/spot-maps/seabed.py. "Close in" is what satellites saw over three years: where
   waves break, and the bottom where the water is clear enough. "Further out" is charted depth.
   Like the swell map, one box belongs to one spot and is kept while the page around it is redrawn. */
const BedBox = (() => {
  const esc = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const CLOSE_M = SpotMap.PHOTO_M, FAR_M = 14000, MAX_ZOOM = 8;   // FAR_M must match seabed.py
  const HALF_W = 0.065, HALF_H = 0.03;                             // half a depth label, as a share of the view
  const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  const toward = deg => POINTS[Math.round(deg / 45) % 8];

  // `seen`: the share of the water from 100 m to 1 km out where the bottom shows
  const SEEN = seen => seen >= 0.25 ? 'The bottom shows through over much of this spot.'
    : seen >= 0.05 ? 'The bottom shows through in patches here.'
    : 'The water here is mostly too cloudy for satellites to see the bottom, so go by where the waves break.';
  const row = (mark, text) => `<li>${mark}<span>${text}</span></li>`, swatch = css => `<i style="background:${css}"></i>`;

  function closeKey(bed) {
    return `<p>${SEEN(bed.seen)}</p><ul class="bed-key">
      ${row(swatch('#ffe260'), '<b>Yellow: waves break most.</b> A shallow bank, ledge or reef.')}
      ${row(swatch('linear-gradient(90deg,#ffe260 18%,#b05c1e 40% 60%,#ffe260 82%)'), '<b>Orange gap in the yellow.</b> Waves break less, so often a deeper gully or channel.')}
      ${bed.seen >= 0.02 ? row(swatch('linear-gradient(90deg,#c4f0d6 50%,#04101a 50%)'), '<b>Pale and dark patches.</b> Pale is usually sand. Dark is usually reef, weed or kelp.') : ''}
      ${row(swatch('#0c324a'), '<b>Plain blue.</b> The bottom could not be seen. There may still be reef.')}</ul>
      <p class="small">Averaged from ${bed.passes} satellite photos, 2024 to 2026. Sandbanks move, so look at the water on the day. Depth lines are rough.</p>`;
  }
  function farKey(bed) {
    return `${bed.tops.length ? `<ul class="bed-key">${bed.tops.map((t, i) => row(`<i class="map-top">${i + 1}</i>`, `<b>High ground, about ${t.d} m deep.</b> ${t.km} km ${toward(t.to)} of the spot.`)).join('')}</ul>` : '<p>No reef or shoal stands out on the depth chart here. Smaller ones may be missing.</p>'}
      <p>Lines close together mean a drop-off.</p>
      <p class="small">The chart has one depth every 450 m or so. It can miss reefs and be several metres out, and the top of a reef can be much shallower than it says. Do not steer by it. Some reefs are in protected areas, so check the zones before you fish.</p>`;
  }

  function create(spot) {
    const box = document.createElement('section');
    box.className = 'bed';
    box.innerHTML = `<h3>Underwater map</h3>
      <div class="pair" role="group" aria-label="Which map"><button type="button" data-bed="close" aria-pressed="true">Close in</button><button type="button" data-bed="far" aria-pressed="false">Further out</button></div>
      <div class="map-box"><img alt=""><svg class="map-lines" aria-hidden="true"></svg><div data-tops></div>
        <div class="map-pin" hidden><i></i><b class="map-tag">${esc(spot.name)}</b></div>
        <div class="map-scale"></div>
        <div class="map-zoom"><button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button></div>
        <div class="map-wait">Loading the map…</div></div><div class="bed-notes"></div>`;
    const $ = s => box.querySelector(s), photo = $('img'), svg = $('svg'), pinEl = $('.map-pin'), [zoomIn, zoomOut] = box.querySelectorAll('.map-zoom button');
    const wait = $('.map-wait'), FAILED = 'No map to show. Check your signal and open the spot again.';
    const pan = new SpotMap.PanZoom(box, MAX_ZOOM);
    let bed = null, starting = false, which = 'close', frame = 0;
    const metres = () => which === 'close' ? CLOSE_M : FAR_M;
    const a = spot.facing * Math.PI / 180;
    // the close map is framed like the swell map, 900 m out to sea from the spot
    const pin = () => which === 'close' ? [0.5 - 900 * Math.sin(a) / CLOSE_M, 0.5 + 900 * Math.cos(a) / CLOSE_M] : bed.pin;

    /* Each depth is written once, on its line as near the middle of the view as fits. */
    function labels({ zoom, x, y }, width) {
      // taken: [left, top, right, bottom] of what a label must keep clear of, as shares of the view
      const [pu, pv] = pin().map((v, i) => (v - [x, y][i]) * zoom), name = (pinEl.querySelector('b').offsetWidth + 14) / width, right = pinEl.classList.contains('right');
      const taken = [[right ? pu : pu - name, pv - 0.04, right ? pu + name : pu, pv + 0.04], [0.68, 0.88, 1, 1], [0.82, 0, 1, 0.3]], text = [], size = 1000 / zoom / width * 14;
      if (which === 'far') bed.tops.forEach(t => { const u = (t.x - x) * zoom, v = (t.y - y) * zoom; taken.push([u - 0.04, v - 0.04, u + 0.04, v + 0.04]); });
      const best = new Map();
      for (const [d, p] of bed[which === 'close' ? 'near' : 'far']) for (let i = 0; i + 3 < p.length; i += 2) {
        const steps = Math.ceil(Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) / 20) || 1;
        for (let k = 0; k < steps; k++) {
          const px = p[i] + (p[i + 2] - p[i]) * k / steps, py = p[i + 1] + (p[i + 3] - p[i + 1]) * k / steps;
          const u = (px / 1000 - x) * zoom, v = (py / 1000 - y) * zoom;
          if (u < 0.07 || v < 0.05 || u > 0.93 || v > 0.95) continue;
          if (!best.has(d)) best.set(d, []);
          best.get(d).push([Math.hypot(u - 0.5, v - 0.5), u, v, px, py]);
        }
      }
      for (const [d, list] of [...best].sort((m, n) => m[0] - n[0])) {
        const free = list.sort((m, n) => m[0] - n[0]).find(([, u, v]) => taken.every(([l, t, r, b]) => u + HALF_W < l || u - HALF_W > r || v + HALF_H < t || v - HALF_H > b));
        if (free) { const [, u, v] = free; taken.push([u - HALF_W, v - HALF_H, u + HALF_W, v + HALF_H]); text.push(`<text x="${free[3].toFixed(1)}" y="${free[4].toFixed(1)}" font-size="${size.toFixed(2)}">${d} m</text>`); }
      }
      return text.join('');
    }

    function follow(view) {
      const { zoom, x, y } = view, put = (el, px, py) => { const u = (px - x) * zoom, v = (py - y) * zoom; el.hidden = u < 0 || v < 0 || u > 1 || v > 1; el.style.left = `${u * 100}%`; el.style.top = `${v * 100}%`; return u; };
      const width = pan.box.clientWidth || 390, tag = pinEl.querySelector('b'), u = put(pinEl, ...pin());
      // the name sits on the land side, unless that runs off the map
      const room = tag.offsetWidth + 14, left = Math.sin(a) >= 0 ? u * width > room : (1 - u) * width < room;
      pinEl.classList.toggle('right', !left);
      tag.style.cssText = `top:-14px;${left ? 'right' : 'left'}:12px`;
      box.querySelectorAll('[data-tops] > *').forEach((el, i) => { put(el, bed.tops[i].x, bed.tops[i].y); });
      svg.setAttribute('viewBox', `${x * 1000} ${y * 1000} ${1000 / zoom} ${1000 / zoom}`);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { svg.querySelector('g').innerHTML = labels(pan.view, width); });
      const share = m => m / metres() * zoom, long = [5000, 2000, 1000, 500, 250, 100].find(m => share(m) <= 0.3);
      $('.map-scale').style.width = `${share(long) * 100}%`;
      $('.map-scale').textContent = long >= 1000 ? `${long / 1000} km` : `${long} m`;
      zoomIn.disabled = zoom >= MAX_ZOOM; zoomOut.disabled = zoom <= 1;
    }

    function pick(name) {
      which = name;
      box.querySelectorAll('[data-bed]').forEach(b => b.setAttribute('aria-pressed', b.dataset.bed === name));
      wait.hidden = false; wait.textContent = 'Loading the map…';
      photo.alt = name === 'close' ? `Map of where waves break and what the bottom looks like off ${spot.name}, north up` : `Sea depth chart around ${spot.name}, north up`;
      photo.src = `maps/${spot.id}-${name}.webp`;
      svg.innerHTML = `${bed[name === 'close' ? 'near' : 'far'].map(([, p]) => `<path d="M${p.join(' ')}"/>`).join('')}<g></g>`;
      $('[data-tops]').innerHTML = name === 'far' ? bed.tops.map((t, i) => `<div class="map-top">${i + 1}</div>`).join('') : '';
      $('.bed-notes').innerHTML = name === 'close' ? closeKey(bed) : farKey(bed);
      // close in starts on the surf in front of the spot, further out on the whole chart
      if (name === 'close') { const [px, py] = pin(), zoom = 3; pan.look(zoom, px + 350 * Math.sin(a) / CLOSE_M - 0.5 / zoom, py - 350 * Math.cos(a) / CLOSE_M - 0.5 / zoom); }
      else pan.look(1, 0, 0);
      pan.box.classList.remove('zoomed');     // until the map is touched, a finger on it still scrolls the page
    }

    async function start() {
      starting = true;
      try { bed = await SpotMap.loadBed(spot.id); }
      catch (e) { starting = false; wait.textContent = FAILED; return; }
      photo.onload = () => { wait.hidden = true; };
      photo.onerror = () => { wait.textContent = FAILED; };
      pan.onView = follow;
      pan.listen();
      box.querySelectorAll('[data-bed]').forEach(b => { b.onclick = () => pick(b.dataset.bed); });
      const by = f => { const next = pan.view.zoom * f; pan.zoomTo(next < 1.1 ? 1 : next); };
      zoomIn.onclick = () => by(1.6); zoomOut.onclick = () => by(1 / 1.6);
      new ResizeObserver(() => { if (box.isConnected) follow(pan.view); }).observe(pan.box);
      pick('close');
    }
    return { id: spot.id, el: box, show() { if (!bed && !starting) start(); } };
  }
  return { create };
})();
