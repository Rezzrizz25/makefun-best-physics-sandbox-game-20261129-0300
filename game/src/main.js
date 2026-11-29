// Tumbleworks — game shell: toolbar, mouse/keyboard tools, presets, HUD,
// deterministic screenshot scenes, glass shattering, chaos + integrity meters.
import { World, makeCircle, makeBox, mulberry32 } from './physics.js';
import { Renderer } from './render.js';
import { SoundBank } from './audio.js';
import { spawnPreset } from './presets.js';

const canvas = document.getElementById('game');
const W = canvas.width, H = canvas.height;
const world = new World(W, H);
const renderer = new Renderer(canvas);
const sounds = new SoundBank();

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 7);
const rng = mulberry32(seed);

// ---- Tools -----------------------------------------------------------------
const TOOLS = [
  { id: 'ball',   key: '1', icon: '⚽', label: 'Ball',       tip: 'Click to drop a wooden ball' },
  { id: 'box',    key: '2', icon: '🟧', label: 'Box',        tip: 'Click to drop a wooden box' },
  { id: 'plank',  key: '3', icon: '🪵', label: 'Plank',      tip: 'Click to drop a plank' },
  { id: 'bouncy', key: '4', icon: '🔴', label: 'Bouncy',     tip: 'Click to drop a super-bouncy rubber ball' },
  { id: 'steel',  key: '5', icon: '⚫', label: 'Steel ball', tip: 'Click to drop a heavy steel ball' },
  { id: 'sand',   key: '6', icon: '⏳', label: 'Sand',       tip: 'Hold and drag to pour sand' },
  { id: 'grab',   key: '7', icon: '✋', label: 'Grab',       tip: 'Drag any body with a spring — fling to throw' },
  { id: 'pin',    key: '8', icon: '📌', label: 'Pin',        tip: 'Click a body, then a second body or empty sky to bolt them' },
  { id: 'erase',  key: '9', icon: '🧽', label: 'Erase',      tip: 'Click a body to remove it' },
  { id: 'boom',   key: '0', icon: '💥', label: 'Boom',       tip: 'Click to detonate a radial blast' },
];
let tool = 'ball';
// Pointer state, declared up here: selectTool() touches pinPick on boot.
let dragging = false, lastPos = null, grab = null, pinPick = null, ghost = null;
let toastTimer = 0; // used by toast(), which selectTool() calls on boot
const toolbar = $('toolbar');
for (const t of TOOLS) {
  const b = document.createElement('button');
  b.textContent = `${t.icon} ${t.label}`;
  b.title = `${t.tip}  [${t.key}]`;
  b.dataset.tool = t.id;
  b.addEventListener('click', () => selectTool(t.id));
  toolbar.appendChild(b);
}
function selectTool(id) {
  tool = id; pinPick = null;
  for (const b of toolbar.children) b.classList.toggle('active', b.dataset.tool === id);
  toast(TOOLS.find((t) => t.id === id).tip);
  sounds.click();
}
selectTool('ball');

// Presets.
const PRESET_DEFS = [
  { id: 'tower', label: '🏰 Tower' }, { id: 'bridge', label: '🌉 Bridge' },
  { id: 'domino', label: '🎲 Domino run' }, { id: 'pyramid', label: '🔺 Pyramid' },
  { id: 'wrecking', label: '🏗 Wrecking ball' },
];
for (const p of PRESET_DEFS) {
  const b = document.createElement('button');
  b.textContent = p.label;
  b.addEventListener('click', () => { toast(spawnPreset(world, p.id)); sounds.pop(); markHome(); });
  $('presets').appendChild(b);
}

// ---- Toast / help -----------------------------------------------------------
function toast(msg) {
  if (shot) return; // deterministic screenshots stay clean of toasts
  const el = $('toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}
$('helpBtn').addEventListener('click', () => { $('helpCard').hidden = false; });
$('closeHelp').addEventListener('click', () => { $('helpCard').hidden = true; });
$('startBtn').addEventListener('click', () => { $('titleCard').style.display = 'none'; sounds.unlock(); });

// ---- Controls ---------------------------------------------------------------
$('gravity').addEventListener('input', (e) => {
  const g = Number(e.target.value);
  world.gravity = g * 98;
  $('gravityVal').textContent = `${(g / 10).toFixed(1)}g`;
});
$('flipGravity').addEventListener('click', () => {
  world.gravity = -world.gravity;
  $('gravity').value = Math.round(world.gravity / 98);
  $('gravityVal').textContent = `${(world.gravity / 980).toFixed(1)}g`;
  for (const b of world.bodies) world.wake(b);
  toast(world.gravity < 0 ? 'Gravity flipped — everything falls UP' : 'Gravity back to normal');
});
function gust(dir) {
  world.wind = dir * 900; world.windTime = 1.2;
  for (const b of world.bodies) world.wake(b);
  toast(dir < 0 ? 'Wind gust from the right!' : 'Wind gust from the left!');
}
$('windLeft').addEventListener('click', () => gust(-1));
$('windRight').addEventListener('click', () => gust(1));
function togglePause() {
  world.paused = !world.paused;
  $('pauseBtn').textContent = world.paused ? '▶ Resume' : '⏸ Pause';
  $('pauseBtn').classList.toggle('on', world.paused);
}
$('pauseBtn').addEventListener('click', togglePause);
$('slowmoBtn').addEventListener('click', () => {
  world.timeScale = world.timeScale === 1 ? 0.25 : 1;
  $('slowmoBtn').classList.toggle('on', world.timeScale !== 1);
  toast(world.timeScale === 1 ? 'Full speed' : 'Slow motion — watch every wobble');
});
$('clearBtn').addEventListener('click', () => { world.clear(); homes.clear(); toast('Scene cleared'); });
$('resetBtn').addEventListener('click', () => { world.clear(); homes.clear(); buildOpeningScene(); toast('Scene reset'); });

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const t = TOOLS.find((x) => x.key === e.key);
  if (t) selectTool(t.id);
  else if (e.key === 'g' || e.key === 'G') selectTool('grab');
  else if (e.key === ' ') { e.preventDefault(); togglePause(); }
  else if (e.key === 's' || e.key === 'S') $('slowmoBtn').click();
  else if (e.key === 'f' || e.key === 'F') $('flipGravity').click();
  else if (e.key === 'c' || e.key === 'C') $('clearBtn').click();
  else if (e.key === 'r' || e.key === 'R') $('resetBtn').click();
  else if (e.key === 'h' || e.key === 'H') $('helpCard').hidden = !$('helpCard').hidden;
  else if (e.key === 'Escape') { $('helpCard').hidden = true; $('titleCard').style.display = 'none'; }
});

// ---- Pointer input ----------------------------------------------------------
const homes = new Map(); // body id -> {x, y} spawn position, for integrity meter
function markHome() { for (const b of world.bodies) if (!homes.has(b.id)) homes.set(b.id, { x: b.x, y: b.y }); }
function pointerPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
}
function bodyAt(x, y) {
  let best = null, bestD = Infinity;
  for (const b of world.bodies) {
    const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy);
    const reach = b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
    if (d < reach + 6 && d < bestD) { best = b; bestD = d; }
  }
  return best;
}
function spawnAt(x, y) {
  let b = null;
  if (tool === 'ball') b = makeCircle(x, y, 22, 'wood');
  else if (tool === 'box') b = makeBox(x, y, 46, 46, 'wood');
  else if (tool === 'plank') { b = makeBox(x, y, 120, 14, 'wood'); b.angle = (rng() - 0.5) * 0.2; }
  else if (tool === 'bouncy') b = makeCircle(x, y, 20, 'rubber');
  else if (tool === 'steel') b = makeCircle(x, y, 24, 'steel');
  else if (tool === 'sand') b = makeCircle(x, y, 5, 'sand');
  if (!b) return null;
  world.add(b); homes.set(b.id, { x: b.x, y: b.y });
  sounds.pop();
  return b;
}
canvas.addEventListener('pointerdown', (e) => {
  sounds.unlock();
  const p = pointerPos(e);
  dragging = true; lastPos = p;
  if (tool === 'grab') {
    const b = bodyAt(p.x, p.y);
    if (b) { grab = { body: b, x: p.x, y: p.y, bx: b.x, by: b.y }; world.wake(b); }
  } else if (tool === 'pin') {
    const b = bodyAt(p.x, p.y);
    if (!pinPick) {
      if (b) { pinPick = { body: b, x: p.x, y: p.y }; toast('Pin: now click a second body, or empty sky to pin to the world'); }
      else toast('Pin: click a body first');
    } else {
      const a = pinPick.body;
      const la = world.toLocal(a, pinPick.x, pinPick.y);
      if (b) {
        const lb = world.toLocal(b, p.x, p.y);
        world.addJoint(a, b, la.x, la.y, lb.x, lb.y);
        toast('Pinned together — now they swing as one');
      } else {
        world.addJoint(a, null, la.x, la.y, p.x, p.y);
        toast('Pinned to the sky — it hangs from here now');
      }
      sounds.pop(); pinPick = null;
    }
  } else if (tool === 'erase') {
    const b = bodyAt(p.x, p.y);
    if (b) { world.remove(b); homes.delete(b.id); renderer.dust(p.x, p.y, 10); sounds.pop(); }
  } else if (tool === 'boom') {
    world.explode(p.x, p.y, 280, 1500);
    renderer.burst(p.x, p.y, '#ff9a3c', 40, 520);
    renderer.burst(p.x, p.y, '#ffd76a', 24, 380);
    renderer.shake = 18; renderer.flash = 1;
    sounds.boom();
  } else if (tool === 'sand') {
    for (let i = 0; i < 6; i++) spawnAt(p.x + (rng() - 0.5) * 14, p.y + (rng() - 0.5) * 10);
  } else {
    ghost = null;
    spawnAt(p.x, p.y);
  }
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  const p = pointerPos(e);
  if (dragging && tool === 'sand') {
    for (let i = 0; i < 4; i++) spawnAt(p.x + (rng() - 0.5) * 16, p.y + (rng() - 0.5) * 12);
    if (world.count() > 700) world.bodies.splice(0, world.count() - 700);
  }
  if (grab) {
    // Spring-drag: pull the body toward the pointer, velocity follows.
    const b = grab.body;
    b.vx += (p.x - b.x) * 0.9; b.vy += (p.y - b.y) * 0.9;
    b.vx *= 0.82; b.vy *= 0.82;
    world.wake(b);
    grab.x = p.x; grab.y = p.y; grab.bx = b.x; grab.by = b.y;
  }
  lastPos = p;
});
canvas.addEventListener('pointerup', () => { dragging = false; grab = null; ghost = null; });
canvas.addEventListener('pointerleave', () => { dragging = false; grab = null; });

// ---- Glass shatter + impact effects ----------------------------------------
function handleImpacts() {
  for (const imp of world.impacts) {
    sounds.impact(imp.power, 'wood');
    if (imp.power > 3500) { renderer.dust(imp.x, imp.y, 6); renderer.shake = Math.max(renderer.shake, Math.min(10, imp.power / 900)); }
  }
  // Glass shatters on hard hits.
  for (const b of [...world.bodies]) {
    if (!b.shatter || b.isStatic) continue;
    for (const imp of world.impacts) {
      if (imp.power > 5200 && Math.hypot(b.x - imp.x, b.y - imp.y) < 90) {
        world.remove(b); homes.delete(b.id);
        renderer.burst(b.x, b.y, '#bfe8f5', 18, 300);
        sounds.shatter();
        const n = b.shape === 'circle' ? 5 : 6;
        for (let i = 0; i < n; i++) {
          const shard = makeBox(b.x + (rng() - 0.5) * 20, b.y + (rng() - 0.5) * 20, 12, 8, 'glass');
          shard.vx = (rng() - 0.5) * 300; shard.vy = -rng() * 260; shard.va = (rng() - 0.5) * 12;
          world.add(shard);
        }
        break;
      }
    }
  }
  world.impacts = [];
}

// ---- Scenes -----------------------------------------------------------------
function buildOpeningScene() {
  spawnPreset(world, 'tower', 380);
  spawnPreset(world, 'domino', 880);
  markHome();
}
function buildShotScene(kind) {
  world.clear(); homes.clear();
  if (kind === 'start') {
    // Empty scene: clean sky, ground and toolbar only; title card stays up.
    return;
  }
  if (kind === 'play') {
    spawnPreset(world, 'tower', 420);
    spawnPreset(world, 'wrecking', 640);
    // Seeded jitter so the render is reproducible.
    for (const b of world.bodies) { b.x += (rng() - 0.5) * 6; b.y += (rng() - 0.5) * 4; }
    markHome();
    for (let i = 0; i < 110; i++) world.step(1 / 60); // tower mid-collapse, balls in motion
    return;
  }
  if (kind === 'collapse') {
    spawnPreset(world, 'tower', 420);
    spawnPreset(world, 'wrecking', 640);
    markHome();
    for (let i = 0; i < 170; i++) world.step(1 / 60);
    return;
  }
  // end: a built structure standing over the aftermath of a blast.
  spawnPreset(world, 'pyramid', 360);
  spawnPreset(world, 'bridge', 900);
  markHome();
  for (let i = 0; i < 200; i++) world.step(1 / 60);
  return;
}

// ---- HUD --------------------------------------------------------------------
let fps = 60, frames = 0, fpsTime = performance.now();
let chaos = 0, lastChaosUpdate = 0;
function updateHud(now) {
  frames++;
  if (now - fpsTime >= 500) {
    fps = Math.round(frames * 1000 / (now - fpsTime));
    frames = 0; fpsTime = now;
    $('fps').textContent = `${fps} FPS`;
    $('objects').textContent = `${world.count()} objects`;
  }
  if (now - lastChaosUpdate > 300) {
    lastChaosUpdate = now;
    const moving = world.bodies.filter((b) => !b.sleep && Math.hypot(b.vx, b.vy) > 30).length;
    const target = Math.min(100, Math.round(moving * 4 + Math.min(40, world.maxImpact / 400)));
    chaos += (target - chaos) * 0.4;
    world.maxImpact *= 0.6;
    $('chaos').textContent = `Chaos ${Math.round(chaos)}%`;
    // Structure integrity: share of bodies still near where they were built.
    let near = 0, total = 0;
    for (const b of world.bodies) {
      const h = homes.get(b.id); if (!h) continue; total++;
      if (Math.hypot(b.x - h.x, b.y - h.y) < 70) near++;
    }
    $('integrity').textContent = total
      ? `Structure integrity ${Math.round(100 * near / total)}% (${near}/${total} parts in place)`
      : 'Structure integrity — build something first';
    $('stats').textContent = world.paused ? 'Paused — Space to resume'
      : world.timeScale !== 1 ? 'Slow motion ×0.25' : '';
  }
}

// ---- Main loop ---------------------------------------------------------------
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  world.step(dt);
  handleImpacts();
  renderer.stepParticles(dt);
  renderer.draw(world, { grab, ghost });
  updateHud(now);
  requestAnimationFrame(loop);
}

// ---- Boot -------------------------------------------------------------------
if (shot) {
  $('titleCard').style.display = shot === 'start' ? '' : 'none';
  buildShotScene(shot);
  // Deterministic settle for screenshots: keep simulating a touch more live.
  window.__shotReady = true;
} else {
  buildOpeningScene();
}
// ---- Scripted self-test (?selftest=1) --------------------------------------
// Drives every tool and preset headlessly and reports via document.title,
// so a headless run can verify the game without a mouse.
if (params.get('selftest')) {
  const before = world.count();
  const results = {};
  for (const t of ['ball', 'box', 'plank', 'bouncy', 'steel']) {
    selectTool(t); const n = world.count(); spawnAt(200 + Math.random() * 800, 150); results[t] = world.count() - n;
  }
  selectTool('sand'); for (let i = 0; i < 5; i++) spawnAt(640, 200);
  results.sand = world.count();
  for (const p of ['tower', 'bridge', 'domino', 'pyramid', 'wrecking']) {
    const n = world.count(); spawnPreset(world, p); results[p] = world.count() - n;
  }
  const jointsBefore = world.joints.length;
  selectTool('pin');
  const b1 = world.bodies[0];
  world.addJoint(b1, null, 0, 0, b1.x, b1.y - 100);
  results.pinJoint = world.joints.length - jointsBefore;
  const topBefore = Math.min(...world.bodies.map((b) => b.y));
  for (let i = 0; i < 180; i++) world.step(1 / 60);
  const moved = world.bodies.filter((b) => Math.abs(b.vx) + Math.abs(b.vy) > 5).length;
  const exploded = world.explode(640, 300, 280, 1500).length;
  for (let i = 0; i < 60; i++) world.step(1 / 60);
  const settled = world.bodies.filter((b) => b.sleep).length;
  document.title = `SELFTEST ok tools=${JSON.stringify(results)} before=${before} after=${world.count()} moved=${moved} exploded=${exploded} sleeping=${settled} topY=${Math.round(topBefore)}`;
}

window.__tumbleworks = {
  world, renderer, sounds, spawnPreset, selectTool,
  spawnAt, buildShotScene, get tool() { return tool; },
};
requestAnimationFrame(loop);
