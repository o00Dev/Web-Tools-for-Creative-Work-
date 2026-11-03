// report.js — "Report a Flood" fake version

const STORE_KEY = 'floodspots-reports';
const SHOW_DAYS = 30;        // show reports from the last 30 days

function readReports() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; } catch (e) { return []; }
}
function saveReports(list) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(list)); } catch (e) { /* storage blocked: keep in memory only */ }
}
try { localStorage.removeItem(STORE_KEY); } catch (e) {}   // start fresh on every refresh
let memory = [];

// Same map origin as sensors.json / boroughs.json (meters from -73.95, 40.70; north = -z)
const LON0 = -73.95, LAT0 = 40.70;
const MLAT = 111320, MLON = 111320 * Math.cos(LAT0 * Math.PI / 180);
const toXZ = (lon, lat) => [(lon - LON0) * MLON, -(lat - LAT0) * MLAT];
const toLonLat = (x, z) => [x / MLON + LON0, -z / MLAT + LAT0];
const inNYC = (lon, lat) => lat > 40.47 && lat < 40.93 && lon > -74.28 && lon < -73.68;

const DEPTHS = ['ankle', 'knee', 'above_knee'];            // slider positions 0, 1, 2

export function initReports({ THREE, scene, camera, renderer, controls }) {
  // ---------- styles ----------
  const style = document.createElement('style');
  style.textContent = `
  .rp-btn{position:fixed;left:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:5;
    font:700 15px var(--body);padding:12px 18px;border-radius:999px;border:0;cursor:pointer;
    background:var(--sel);color:#fff;box-shadow:0 2px 10px rgba(0,0,0,.25)}
  .rp-form{position:fixed;left:16px;bottom:calc(76px + env(safe-area-inset-bottom,0px));z-index:6;
    width:min(320px,calc(100vw - 32px));background:var(--panel);color:var(--ink);border:1px solid var(--rule);
    border-radius:8px;padding:14px 16px;display:grid;gap:12px;font:14px var(--body);backdrop-filter:blur(6px)}
  .rp-form h2{font:700 20px var(--display);text-transform:uppercase;margin:0}
  .rp-form label{font-weight:600}
  .rp-form input[type=range]{width:100%;accent-color:var(--sel);margin:4px 0 0}
  .rp-ticks{display:flex;justify-content:space-between;font-size:12px;color:var(--muted)}
  .rp-form textarea{font:14px var(--body);width:100%;min-height:56px;padding:6px;border-radius:4px;
    border:1px solid var(--rule);background:transparent;color:var(--ink);margin-top:4px}
  .rp-row{display:flex;gap:8px;flex-wrap:wrap}
  .rp-row button{font:600 13px var(--body);padding:7px 12px;border-radius:999px;border:1px solid var(--rule);
    background:transparent;color:var(--ink);cursor:pointer}
  .rp-row button.primary{background:var(--sel);border-color:var(--sel);color:#fff}
  .rp-row button.done{border-color:var(--sel);color:var(--sel)}`;
  document.head.appendChild(style);

  // ---------- button + form ----------
  const btn = document.createElement('button');
  btn.className = 'rp-btn'; btn.type = 'button'; btn.textContent = 'Report a Flood';
  document.body.appendChild(btn);

  const form = document.createElement('form');
  form.className = 'rp-form'; form.hidden = true; form.setAttribute('aria-label', 'Report a flood');
  form.innerHTML = `
    <h2>Report a Flood</h2>
    <div class="rp-row"><button type="button" id="rp-gps">Use my location</button></div>
    <div>
      <label for="rp-depth">Water depth</label>
      <input type="range" id="rp-depth" min="0" max="2" step="1" value="1">
      <div class="rp-ticks" aria-hidden="true"><span>Ankle</span><span>Knee</span><span>Above knee</span></div>
    </div>
    <div>
      <label for="rp-comment">Comment</label>
      <textarea id="rp-comment" maxlength="280"></textarea>
    </div>
    <div class="rp-row">
      <button type="submit" class="primary" id="rp-send">Send report</button>
      <button type="button" id="rp-cancel">Cancel</button>
    </div>`;
  document.body.appendChild(form);
  const $ = id => form.querySelector('#' + id);

  let spot = null;           // { lon, lat } chosen for this report
   const preview = makePin(0xd2452b); preview.visible = false; scene.add(preview);

  function setSpot(lon, lat) {
    spot = { lon: +lon.toFixed(4), lat: +lat.toFixed(4) };   // ~10 m, so reports don't pinpoint a home
    const [x, z] = toXZ(spot.lon, spot.lat);
    preview.position.set(x, 0, z); preview.visible = true;
  }
  // mock fallback: if location can't be used (or is outside NYC), use the middle of the map view
  function useMapCenter(label) {
    const t = controls ? controls.target : { x: 0, z: 0 };
    const [lon, lat] = toLonLat(t.x, t.z);
    setSpot(lon, lat);
    $('rp-gps').textContent = label; $('rp-gps').classList.add('done');
  }
  function resetForm() {
    preview.visible = false; spot = null;
    $('rp-comment').value = ''; $('rp-depth').value = 1;
    $('rp-gps').textContent = 'Use my location'; $('rp-gps').classList.remove('done');
  }

  btn.onclick = () => { form.hidden = !form.hidden; };
  $('rp-cancel').onclick = () => { form.hidden = true; resetForm(); };

    // black crosshair in the middle of the screen: move the map under it, then place the red pin
  const cross = document.createElement('div');
  
  cross.style.cssText = 'position:fixed;left:50%;top:50%;width:44px;height:44px;transform:translate(-50%,-50%);pointer-events:none;z-index:4';
  cross.innerHTML = '<svg viewBox="0 0 44 44" width="44" height="44"><g stroke="#000" stroke-width="2.5" stroke-linecap="round">' +
    '<line x1="22" y1="2" x2="22" y2="16"/><line x1="22" y1="28" x2="22" y2="42"/>' +
    '<line x1="2" y1="22" x2="16" y2="22"/><line x1="28" y1="22" x2="42" y2="22"/></g>' +
    '<circle cx="22" cy="22" r="2" fill="#000"/></svg>';
      document.body.appendChild(cross);
    
  const ray = new THREE.Raycaster(), hit = new THREE.Vector3();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  $('rp-gps').onclick = () => {
    ray.setFromCamera(new THREE.Vector2(0, 0), camera);   // (0, 0) = middle of the screen
    if (ray.ray.intersectPlane(ground, hit)) {
      const [lon, lat] = toLonLat(hit.x, hit.z);
      setSpot(lon, lat);
      $('rp-gps').textContent = 'Pin placed ✓ (click to move)'; $('rp-gps').classList.add('done');
    }
  };
  

  form.onsubmit = e => {
    e.preventDefault();
    if (!spot) useMapCenter('Using map center');
    const depth = DEPTHS[+$('rp-depth').value];
    const comment = $('rp-comment').value.trim().slice(0, 280) || null;
    memory.unshift({ id: Date.now(), created_at: new Date().toISOString(), lat: spot.lat, lon: spot.lon, depth, comment });
    saveReports(memory);
    form.hidden = true;
    resetForm();
    loadReports();
  };

  // ---------- reports as red pins ----------
  const pins = new THREE.Group(); scene.add(pins);
  function makePin(color) {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true });
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 40, 8), mat); stick.position.y = 20;
    const head = new THREE.Mesh(new THREE.SphereGeometry(9, 16, 12), mat); head.position.y = 44;
    stick.renderOrder = head.renderOrder = 4;
    g.add(stick, head);
    return g;
  }
  function loadReports() {
    const since = Date.now() - SHOW_DAYS * 864e5;
    pins.clear();
    for (const r of memory.filter(r => Date.parse(r.created_at) >= since)) {
      const [x, z] = toXZ(r.lon, r.lat);
      const pin = makePin(0xd2452b);
      pin.position.set(x, 0, z); pin.userData = r;
      pins.add(pin);
    }
  }

  // pins keep a steady size on screen as you zoom
  (function scalePins() {
    for (const p of [...pins.children, preview]) p.scale.setScalar(Math.max(0.3, camera.position.distanceTo(p.position) / 600));
    requestAnimationFrame(scalePins);
  })();

  loadReports();
}
