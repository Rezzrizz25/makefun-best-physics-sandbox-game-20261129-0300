// Tumbleworks physics engine — hand-rolled 2D rigid bodies, no libraries.
// Circles and oriented boxes, gravity, impulse collisions with angular
// response, distance joints (pins/rods), per-material friction/restitution,
// sleeping bodies, and a tiny sand-grain mode (small circles, cheap pairs).
export const MATERIALS = {
  wood:   { density: 0.6,  friction: 0.55, restitution: 0.15, color: '#c98f4e', label: 'Wood' },
  steel:  { density: 2.6,  friction: 0.35, restitution: 0.25, color: '#8b98a8', label: 'Steel' },
  rubber: { density: 0.9,  friction: 0.9,  restitution: 0.85, color: '#d84a5a', label: 'Rubber' },
  glass:  { density: 0.5,  friction: 0.2,  restitution: 0.1,  color: '#a8d8e8', label: 'Glass' },
  sand:   { density: 1.4,  friction: 0.8,  restitution: 0.0,  color: '#e8c96a', label: 'Sand' },
  stone:  { density: 1.8,  friction: 0.7,  restitution: 0.05, color: '#7d7a72', label: 'Stone' },
};

let nextId = 1;

export function makeCircle(x, y, r, material = 'wood') {
  const m = MATERIALS[material];
  const mass = Math.PI * r * r * m.density * 0.001;
  return { id: nextId++, shape: 'circle', x, y, vx: 0, vy: 0, angle: 0, va: 0,
    r, mass, invMass: 1 / mass, inertia: 0.5 * mass * r * r, invInertia: 1 / (0.5 * mass * r * r),
    friction: m.friction, restitution: m.restitution, material, isStatic: false,
    sleep: false, sleepTime: 0, shatter: material === 'glass' };
}
export function makeBox(x, y, w, h, material = 'wood') {
  const m = MATERIALS[material];
  const mass = w * h * m.density * 0.001;
  return { id: nextId++, shape: 'box', x, y, vx: 0, vy: 0, angle: 0, va: 0,
    w, h, mass, invMass: 1 / mass, inertia: mass * (w * w + h * h) / 12,
    invInertia: 12 / (mass * (w * w + h * h)),
    friction: m.friction, restitution: m.restitution, material, isStatic: false,
    sleep: false, sleepTime: 0, shatter: material === 'glass' };
}
export function makeStaticBox(x, y, w, h) {
  const b = makeBox(x, y, w, h, 'stone');
  b.isStatic = true; b.invMass = 0; b.invInertia = 0; b.mass = Infinity;
  return b;
}

export class World {
  constructor(width, height) {
    this.width = width; this.height = height;
    this.bodies = []; this.joints = [];
    this.gravity = 980; this.wind = 0; this.windTime = 0;
    this.timeScale = 1; this.paused = false;
    this.floorY = height - 46;
    this.impacts = [];      // {x, y, power} for sound/particles/shake this frame
    this.collapseEvents = 0;
    this.maxImpact = 0;
    // Static bounds: floor + two walls.
    this.statics = [
      makeStaticBox(width / 2, this.floorY + 30, width + 200, 60),
      makeStaticBox(-30, height / 2, 60, height * 2),
      makeStaticBox(width + 30, height / 2, 60, height * 2),
    ];
  }
  add(body) { this.bodies.push(body); return body; }
  remove(body) {
    this.bodies = this.bodies.filter((b) => b !== body);
    this.joints = this.joints.filter((j) => j.a !== body && j.b !== body);
  }
  clear() { this.bodies = []; this.joints = []; this.collapseEvents = 0; }
  count() { return this.bodies.length; }
  addJoint(a, b, ax, ay, bx, by) {
    const j = { a, b, ax, ay, bx, by, rest: 0 };
    const pa = this.anchor(a, ax, ay), pb = b ? this.anchor(b, bx, by) : { x: bx, y: by };
    j.rest = Math.hypot(pb.x - pa.x, pb.y - pa.y);
    this.joints.push(j); return j;
  }
  anchor(body, lx, ly) {
    const c = Math.cos(body.angle), s = Math.sin(body.angle);
    return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
  }
  wake(body) { if (body && !body.isStatic) { body.sleep = false; body.sleepTime = 0; } }

  step(dt) {
    if (this.paused) return;
    dt *= this.timeScale;
    const sub = 2, h = dt / sub;
    for (let s = 0; s < sub; s++) {
      this.integrate(h);
      for (let i = 0; i < 3; i++) this.collideAll();
      for (let i = 0; i < 4; i++) this.solveJoints();
    }
    this.updateSleep(dt);
    if (this.windTime > 0) this.windTime -= dt;
    else this.wind = 0;
  }
  integrate(h) {
    for (const b of this.bodies) {
      if (b.isStatic || b.sleep) continue;
      b.vy += this.gravity * h;
      b.vx += this.wind * h;
      b.vx *= 0.999; b.vy *= 0.999; b.va *= 0.995;
      b.x += b.vx * h; b.y += b.vy * h; b.angle += b.va * h;
      if (b.y > this.height + 400) { b.y = -40; b.vy = 0; } // safety: never lost
    }
  }
  collideAll() {
    const all = this.bodies.concat(this.statics);
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i], b = all[j];
        if (a.isStatic && b.isStatic) continue;
        if (a.sleep && b.sleep) continue;
        // Broad phase: bounding circles.
        const ra = a.shape === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2;
        const rb = b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
        const dx = b.x - a.x, dy = b.y - a.y;
        if (dx * dx + dy * dy > (ra + rb) * (ra + rb)) continue;
        this.collidePair(a, b);
      }
    }
  }
  collidePair(a, b) {
    let nx, ny, depth, px, py;
    if (a.shape === 'circle' && b.shape === 'circle') {
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001;
      const overlap = a.r + b.r - d;
      if (overlap <= 0) return;
      nx = dx / d; ny = dy / d; depth = overlap;
      px = a.x + nx * (a.r - overlap / 2); py = a.y + ny * (a.r - overlap / 2);
    } else if (a.shape === 'circle' || b.shape === 'circle') {
      const c = a.shape === 'circle' ? a : b;
      const q = a.shape === 'circle' ? b : a;
      const r = this.closestPointOnBox(q, c.x, c.y);
      const dx = c.x - r.x, dy = c.y - r.y, d = Math.hypot(dx, dy);
      if (d >= c.r) return;
      if (d > 0.001) { nx = dx / d; ny = dy / d; } else { nx = 0; ny = -1; }
      if (a.shape === 'circle') { nx = -nx; ny = -ny; }
      depth = c.r - d; px = r.x; py = r.y;
    } else {
      const sat = this.boxBox(a, b);
      if (!sat) return;
      ({ nx, ny, depth, px, py } = sat);
    }
    this.resolve(a, b, nx, ny, depth, px, py);
  }
  closestPointOnBox(box, x, y) {
    const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
    let lx = (x - box.x) * c - (y - box.y) * s;
    let ly = (x - box.x) * s + (y - box.y) * c;
    lx = Math.max(-box.w / 2, Math.min(box.w / 2, lx));
    ly = Math.max(-box.h / 2, Math.min(box.h / 2, ly));
    const cc = Math.cos(box.angle), ss = Math.sin(box.angle);
    return { x: box.x + lx * cc - ly * ss, y: box.y + lx * ss + ly * cc };
  }
  boxCorners(b) {
    const c = Math.cos(b.angle), s = Math.sin(b.angle), hw = b.w / 2, hh = b.h / 2;
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => ({
      x: b.x + x * c - y * s, y: b.y + x * s + y * c }));
  }
  boxBox(a, b) {
    const axes = [];
    for (const body of [a, b]) {
      const c = Math.cos(body.angle), s = Math.sin(body.angle);
      axes.push({ x: c, y: s }, { x: -s, y: c });
    }
    let minOverlap = Infinity, best = null;
    for (const ax of axes) {
      const pa = this.boxCorners(a).map((p) => p.x * ax.x + p.y * ax.y);
      const pb = this.boxCorners(b).map((p) => p.x * ax.x + p.y * ax.y);
      const overlap = Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb));
      if (overlap <= 0) return null;
      if (overlap < minOverlap) { minOverlap = overlap; best = ax; }
    }
    let nx = best.x, ny = best.y;
    if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
    // Contact point: average of the deepest corners of b inside a.
    const pts = this.boxCorners(b).filter((p) => {
      const local = this.toLocal(a, p.x, p.y);
      return Math.abs(local.x) <= a.w / 2 + 1 && Math.abs(local.y) <= a.h / 2 + 1;
    });
    const use = pts.length ? pts : this.boxCorners(a);
    const px = use.reduce((s, p) => s + p.x, 0) / use.length;
    const py = use.reduce((s, p) => s + p.y, 0) / use.length;
    return { nx, ny, depth: minOverlap, px, py };
  }
  toLocal(body, x, y) {
    const c = Math.cos(-body.angle), s = Math.sin(-body.angle);
    return { x: (x - body.x) * c - (y - body.y) * s, y: (x - body.x) * s + (y - body.y) * c };
  }
  resolve(a, b, nx, ny, depth, px, py) {
    const totalInv = a.invMass + b.invMass;
    if (totalInv === 0) return;
    // Positional correction (split by inverse mass).
    const corr = Math.max(depth - 0.5, 0) * 0.8;
    a.x -= nx * corr * (a.invMass / totalInv);
    a.y -= ny * corr * (a.invMass / totalInv);
    b.x += nx * corr * (b.invMass / totalInv);
    b.y += ny * corr * (b.invMass / totalInv);
    // Relative velocity at contact, with angular terms.
    const rax = px - a.x, ray = py - a.y, rbx = px - b.x, rby = py - b.y;
    const rvx = (b.vx + -b.va * rby) - (a.vx + -a.va * ray);
    const rvy = (b.vy + b.va * rbx) - (a.vy + a.va * rax);
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      const e = Math.min(a.restitution, b.restitution);
      const rnA = rax * ny - ray * nx, rnB = rbx * ny - rby * nx;
      const kn = totalInv + rnA * rnA * a.invInertia + rnB * rnB * b.invInertia;
      const jn = -(1 + e) * vn / kn;
      const ix = jn * nx, iy = jn * ny;
      this.applyImpulse(a, -ix, -iy, rax, ray);
      this.applyImpulse(b, ix, iy, rbx, rby);
      // Friction.
      const tx = -ny, ty = nx;
      const vt = rvx * tx + rvy * ty;
      const mu = Math.sqrt(a.friction * b.friction);
      const jt = Math.max(-mu * jn, Math.min(mu * jn, -vt / kn));
      this.applyImpulse(a, -jt * tx, -jt * ty, rax, ray);
      this.applyImpulse(b, jt * tx, jt * ty, rbx, rby);
      const power = -vn * (a.mass === Infinity ? b.mass : b.mass === Infinity ? a.mass : Math.min(a.mass, b.mass));
      if (power > 900) {
        this.impacts.push({ x: px, y: py, power });
        if (power > this.maxImpact) this.maxImpact = power;
        this.wake(a); this.wake(b);
      }
    }
  }
  applyImpulse(body, ix, iy, rx, ry) {
    if (body.isStatic) return;
    body.vx += ix * body.invMass; body.vy += iy * body.invMass;
    body.va += (rx * iy - ry * ix) * body.invInertia;
  }
  solveJoints() {
    for (const j of this.joints) {
      const pa = this.anchor(j.a, j.ax, j.ay);
      const pb = j.b ? this.anchor(j.b, j.bx, j.by) : { x: j.bx, y: j.by };
      const dx = pb.x - pa.x, dy = pb.y - pa.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const diff = (d - j.rest) / d;
      const wA = j.a.invMass, wB = j.b ? j.b.invMass : 0;
      const sum = wA + wB; if (sum === 0) continue;
      const cx = dx * diff * 0.9, cy = dy * diff * 0.9;
      j.a.x += cx * (wA / sum); j.a.y += cy * (wA / sum);
      if (j.b) { j.b.x -= cx * (wB / sum); j.b.y -= cy * (wB / sum); }
    }
  }
  updateSleep(dt) {
    for (const b of this.bodies) {
      if (b.isStatic) continue;
      const speed = Math.hypot(b.vx, b.vy) + Math.abs(b.va) * 20;
      if (speed < 12) { b.sleepTime += dt; if (b.sleepTime > 0.8) b.sleep = true; }
      else { b.sleepTime = 0; b.sleep = false; }
    }
  }
  explode(x, y, radius = 260, power = 1400) {
    const hit = [];
    for (const b of this.bodies) {
      if (b.isStatic) continue;
      const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1;
      if (d < radius) {
        const f = (1 - d / radius) * power;
        b.vx += (dx / d) * f * b.invMass * 60;
        b.vy += (dy / d) * f * b.invMass * 60 - 180;
        b.va += (Math.random() - 0.5) * 8;
        this.wake(b); hit.push(b);
      }
    }
    this.impacts.push({ x, y, power: 4000 });
    return hit;
  }
}

// Deterministic RNG for seeded screenshot scenes.
export function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
