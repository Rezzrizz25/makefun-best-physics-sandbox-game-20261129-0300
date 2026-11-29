// Tumbleworks presets — one-click structures dropped into the world.
// Every preset is built from the same bodies the player spawns by hand,
// so anything a preset makes, the player can build, break and rebuild.
import { makeBox, makeCircle } from './physics.js';

function plank(world, x, y, angle = 0, len = 110) {
  const b = makeBox(x, y, len, 14, 'wood');
  b.angle = angle; world.add(b); return b;
}
function box(world, x, y, s = 44, mat = 'wood') {
  const b = makeBox(x, y, s, s, mat); world.add(b); return b;
}
function ball(world, x, y, r = 20, mat = 'wood') {
  const b = makeCircle(x, y, r, mat); world.add(b); return b;
}

export const PRESETS = {
  tower(world, cx) {
    const floorY = world.floorY;
    for (let row = 0; row < 6; row++) {
      const y = floorY - 22 - row * 44;
      for (let i = 0; i < 3 - Math.min(2, Math.floor(row / 2)); i++) {
        box(world, cx + (i - 1) * 46, y, 44, row % 2 ? 'stone' : 'wood');
      }
      if (row < 5) plank(world, cx, y - 32, 0, 150);
    }
    ball(world, cx - 120, floorY - 160, 26, 'steel');
    return 'Tower stacked — give it a push';
  },
  bridge(world, cx) {
    const floorY = world.floorY;
    box(world, cx - 260, floorY - 40, 80, 'stone');
    box(world, cx + 260, floorY - 40, 80, 'stone');
    let prev = null;
    for (let i = 0; i < 7; i++) {
      const x = cx - 210 + i * 70;
      const p = plank(world, x, floorY - 130, 0, 78);
      if (prev) world.addJoint(prev, p, 34, 0, -34, 0);
      prev = p;
    }
    // Pin the ends to the pillars so the bridge hangs, then sags.
    const left = world.bodies[world.bodies.length - 7];
    world.addJoint(left, null, -34, 0, cx - 244, floorY - 130);
    const right = prev;
    world.addJoint(right, null, 34, 0, cx + 244, floorY - 130);
    ball(world, cx, floorY - 260, 24, 'steel');
    return 'Bridge pinned — drop a steel ball on it';
  },
  domino(world, cx) {
    const floorY = world.floorY;
    for (let i = 0; i < 14; i++) {
      const d = makeBox(cx - 330 + i * 52, floorY - 34, 12, 68, 'wood');
      d.angle = 0.02; world.add(d);
    }
    ball(world, cx - 420, floorY - 120, 22, 'steel');
    ball(world, cx + 420, floorY - 120, 22, 'rubber');
    return 'Domino run set — tip the first one';
  },
  pyramid(world, cx) {
    const floorY = world.floorY;
    for (let row = 0; row < 5; row++) {
      const n = 5 - row, y = floorY - 22 - row * 44;
      for (let i = 0; i < n; i++) box(world, cx + (i - (n - 1) / 2) * 46, y, 44, row % 2 ? 'wood' : 'stone');
    }
    ball(world, cx, floorY - 320, 30, 'rubber');
    return 'Pyramid built — bounce a ball off it';
  },
  wrecking(world, cx) {
    const floorY = world.floorY;
    const anchor = makeCircle(cx, 90, 8, 'steel');
    anchor.isStatic = true; anchor.invMass = 0; anchor.invInertia = 0; world.add(anchor);
    const wreck = makeCircle(cx + 180, 260, 44, 'steel');
    world.add(wreck);
    world.addJoint(anchor, wreck, 0, 0, 0, 0);
    // A tower for the ball to smash.
    for (let row = 0; row < 4; row++) {
      const y = floorY - 22 - row * 44;
      for (let i = 0; i < 3; i++) box(world, cx + 330 + (i - 1) * 46, y, 44);
      plank(world, cx + 330, y - 32, 0, 150);
    }
    wreck.vx = -260;
    return 'Wrecking ball swinging — watch the tower fall';
  },
};

export function spawnPreset(world, name, cx) {
  const fn = PRESETS[name];
  if (!fn) return 'Unknown preset';
  return fn(world, cx === undefined ? world.width / 2 : cx);
}
