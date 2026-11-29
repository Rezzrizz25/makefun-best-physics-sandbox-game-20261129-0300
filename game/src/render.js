// Tumbleworks rendering — canvas 2D: gradient sky, drifting clouds, ground,
// material-textured bodies, joints as chains, particles, screen shake, HUD ghosts.
import { MATERIALS } from './physics.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.shake = 0;
    this.clouds = [];
    for (let i = 0; i < 6; i++) this.clouds.push({ x: Math.random() * 1280, y: 40 + Math.random() * 140, s: 0.6 + Math.random() * 0.9, v: 6 + Math.random() * 10 });
    this.flash = 0; // explosion flash timer
  }
  burst(x, y, color, n = 14, speed = 260) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80,
        life: 0.5 + Math.random() * 0.5, max: 1, r: 2 + Math.random() * 4, color });
    }
  }
  dust(x, y, n = 8) { this.burst(x, y, '#cbb98f', n, 120); }
  stepParticles(dt) {
    for (const p of this.particles) { p.vy += 500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    this.particles = this.particles.filter((p) => p.life > 0);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 40);
    if (this.flash > 0) this.flash -= dt * 3;
  }
  draw(world, opts) {
    const { ctx, canvas } = this;
    const W = canvas.width, H = canvas.height;
    ctx.save();
    if (this.shake > 0.5) ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    // Sky.
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#7ec3ee'); sky.addColorStop(0.55, '#bfe3f7'); sky.addColorStop(1, '#ffe9b8');
    ctx.fillStyle = sky; ctx.fillRect(-20, -20, W + 40, H + 40);
    // Sun.
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(W - 130, 84, 44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,243,176,.35)';
    ctx.beginPath(); ctx.arc(W - 130, 84, 62, 0, Math.PI * 2); ctx.fill();
    // Clouds.
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (const c of this.clouds) {
      c.x += c.v * 0.016; if (c.x > W + 120) c.x = -120;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 52 * c.s, 18 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x - 34 * c.s, c.y + 6 * c.s, 34 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + 36 * c.s, c.y + 6 * c.s, 36 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills.
    ctx.fillStyle = '#9ec98f';
    ctx.beginPath(); ctx.moveTo(0, world.floorY);
    ctx.quadraticCurveTo(W * 0.25, world.floorY - 90, W * 0.5, world.floorY);
    ctx.quadraticCurveTo(W * 0.75, world.floorY - 70, W, world.floorY);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    // Ground.
    ctx.fillStyle = '#8a6b46'; ctx.fillRect(-20, world.floorY, W + 40, H - world.floorY + 20);
    ctx.fillStyle = '#6fbf5a'; ctx.fillRect(-20, world.floorY, W + 40, 12);
    ctx.fillStyle = '#5da34c'; ctx.fillRect(-20, world.floorY + 12, W + 40, 5);
    // Joints (chains / pins) under bodies.
    ctx.lineWidth = 3; ctx.strokeStyle = '#3a3a3a';
    for (const j of world.joints) {
      const pa = world.anchor(j.a, j.ax, j.ay);
      const pb = j.b ? world.anchor(j.b, j.bx, j.by) : { x: j.bx, y: j.by };
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
      ctx.fillStyle = '#222';
      ctx.beginPath(); ctx.arc(pa.x, pa.y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(pb.x, pb.y, 5, 0, Math.PI * 2); ctx.fill();
    }
    // Bodies.
    for (const b of world.bodies) this.drawBody(b);
    // Grab spring.
    if (opts.grab) {
      ctx.strokeStyle = '#f2a541'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(opts.grab.x, opts.grab.y);
      ctx.lineTo(opts.grab.bx, opts.grab.by); ctx.stroke();
    }
    // Aim ghost for drag-spawn tools.
    if (opts.ghost) {
      ctx.save(); ctx.globalAlpha = 0.45; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      if (opts.ghost.shape === 'circle') { ctx.beginPath(); ctx.arc(opts.ghost.x, opts.ghost.y, opts.ghost.r, 0, Math.PI * 2); ctx.stroke(); }
      else ctx.strokeRect(opts.ghost.x - opts.ghost.w / 2, opts.ghost.y - opts.ghost.h / 2, opts.ghost.w, opts.ghost.h);
      ctx.restore();
    }
    // Particles.
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Explosion flash.
    if (this.flash > 0) { ctx.fillStyle = `rgba(255,220,120,${this.flash * 0.35})`; ctx.fillRect(-20, -20, W + 40, H + 40); }
    ctx.restore();
    // Vignette.
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,30,50,.18)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }
  drawBody(b) {
    const { ctx } = this;
    const mat = MATERIALS[b.material] || MATERIALS.wood;
    ctx.save();
    ctx.translate(b.x, b.y); ctx.rotate(b.angle);
    ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
    if (b.shape === 'circle') {
      const g = ctx.createRadialGradient(-b.r * 0.3, -b.r * 0.3, b.r * 0.1, 0, 0, b.r);
      g.addColorStop(0, lighten(mat.color)); g.addColorStop(1, mat.color);
      ctx.fillStyle = b.material === 'glass' ? 'rgba(168,216,232,.55)' : g;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2; ctx.stroke();
      // Spin marker so rotation reads.
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(b.r * 0.8, 0); ctx.stroke();
      if (b.material === 'steel') {
        ctx.strokeStyle = 'rgba(255,255,255,.5)';
        ctx.beginPath(); ctx.arc(0, 0, b.r * 0.55, 0, Math.PI * 2); ctx.stroke();
      }
      if (b.material === 'sand') { ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.arc(-b.r * 0.3, b.r * 0.2, 1.5, 0, Math.PI * 2); ctx.fill(); }
    } else {
      const g = ctx.createLinearGradient(0, -b.h / 2, 0, b.h / 2);
      g.addColorStop(0, lighten(mat.color)); g.addColorStop(1, mat.color);
      ctx.fillStyle = b.material === 'glass' ? 'rgba(168,216,232,.55)' : g;
      ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2;
      ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
      if (b.material === 'wood' && b.w > 40) {
        ctx.strokeStyle = 'rgba(120,70,20,.5)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(-b.w / 2 + 6, 0); ctx.lineTo(b.w / 2 - 6, 0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-b.w / 2 + 6, -b.h / 4); ctx.lineTo(b.w / 2 - 6, -b.h / 4); ctx.stroke();
      }
      if (b.material === 'glass') {
        ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-b.w / 4, -b.h / 2 + 4); ctx.lineTo(b.w / 4, b.h / 2 - 4); ctx.stroke();
      }
      if (b.material === 'steel') {
        ctx.fillStyle = 'rgba(255,255,255,.35)';
        ctx.fillRect(-b.w / 2 + 4, -b.h / 2 + 3, b.w - 8, 4);
      }
    }
    // Sleeping bodies look settled: faint blue tint.
    if (b.sleep) { ctx.fillStyle = 'rgba(120,180,255,.12)'; ctx.fillRect(-b.w / 2 - 2, -b.h / 2 - 2, (b.w || b.r * 2) + 4, (b.h || b.r * 2) + 4); }
    ctx.restore();
  }
}

function lighten(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 60);
  const g = Math.min(255, ((n >> 8) & 255) + 60);
  const b = Math.min(255, (n & 255) + 60);
  return `rgb(${r},${g},${b})`;
}
