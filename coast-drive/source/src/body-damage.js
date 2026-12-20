import * as T from 'three';
import { random } from './textures.js';

const zones = ['front', 'rear', 'left', 'right'];
const clamp = T.MathUtils.clamp;

// The four panes share a material. Keep the fracture map in the glass UVs so
// that the lines stay flush against the curved windows even after a collision.
export function paneUV(pane, u, v) {
  return [((pane & 1) + u) / 2, ((pane >> 1) + v) / 2];
}

function fracture(ctx, pane, u, severity) {
  const rand = random(2027 + pane);
  ctx.save();
  ctx.translate(512 * (pane & 1), pane < 2 ? 256 : 0);
  ctx.beginPath();
  ctx.rect(4, 4, 504, 248);
  ctx.clip();
  ctx.translate(512 * u, 151 + rand() * 36);
  ctx.scale(.6 + severity, .6 + severity);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#cce5ec';
  const spokes = 11;
  const rings = [[], [], []];
  for (let i = 0; i < spokes; i++) {
    const angle = (i + rand() * .58) * Math.PI * 2 / spokes;
    const length = 60 + rand() * 145;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let j = 1; j <= 7; j++) {
      const a = angle + (rand() - .5) * .24;
      const r = j * length / 7;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      ctx.lineTo(x, y);
      if (j <= rings.length) rings[j - 1].push([x, y]);
      if (rand() < .37) {
        ctx.lineTo(x + Math.cos(a + .6) * 24, y + Math.sin(a + .6) * 24);
        ctx.moveTo(x, y);
      }
    }
    ctx.lineWidth = 1.1 + rand() * 1.4;
    ctx.globalAlpha = .55 + rand() * .45;
    ctx.stroke();
  }
  for (const ring of rings) {
    ctx.beginPath();
    ctx.moveTo(...ring[spokes - 1]);
    for (const p of ring) rand() < .27 ? ctx.moveTo(...p) : ctx.lineTo(...p);
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = .65;
    ctx.stroke();
  }
  ctx.restore();
}

// Smooth radial falloff inside each dent, zero outside.
function weight(distance) {
  const t = Math.max(0, 1 - distance * distance);
  return t * t;
}

export function bodyDamage(group, length, width, belt, flares, materials) {
  const { paint, glass, led, stop, reverse, headlight, lens } = materials;
  const lamps = [led, stop, reverse, headlight, lens].filter(Boolean);
  const parts = group.children.filter(o => o.isMesh).map(({ geometry, material }) => {
    const { position, normal } = geometry.attributes;
    const lamp = lamps.includes(material);
    let tint;
    if (lamp || material === paint) {
      tint = new T.BufferAttribute(new Uint8Array(position.count * 3).fill(255), 3, true);
      geometry.setAttribute('color', tint);
      material.vertexColors = true;
    }
    return { material, position, normal, tint, lamp };
  });
  const origins = flares.map(f => f.position.clone());
  let dents = [];
  let owner, markSet, revision, lastTotal = 0, dirty = false;

  function readDents(marks) {
    return zones.flatMap((key, zone) => (marks[key] ?? []).filter(Boolean).map(mark => ({
      ...mark, zone, side: zone >= 2, sign: zone % 2 ? 1 : -1, force: Math.sqrt(mark.amount),
    })));
  }

  function crackGlass() {
    if (!glass) return;
    glass.emissive.setHex(0);
    if (!dents.some(d => d.amount >= .18)) return;
    if (!glass.emissiveMap) {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 512;
      glass.emissiveMap = new T.CanvasTexture(canvas);
      glass.needsUpdate = true;
    }
    const ctx = glass.emissiveMap.image.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 1024, 512);
    for (const d of dents) {
      if (d.amount < .18) continue;
      const u = clamp(.5 + d.at / (d.side ? 3.1 : 1.8), .26, .74);
      fracture(ctx, d.zone, u, d.amount);
      // A severe shunt also stresses the rear glass, visible in chase view.
      if (d.zone !== 1 && d.amount > .52) {
        fracture(ctx, 1, d.side ? .5 + d.sign * .23 : u, d.amount * .45);
      }
    }
    glass.emissive.setHex(0xffffff);
    glass.emissiveMap.needsUpdate = true;
  }

  // Apply the same displacement to trim, panel seams and lamp housings.
  // Work from the pristine vertices, and only when damage actually changes.
  const point = new T.Vector3();
  function warp(x, y, z) {
    let dx = 0, dz = 0, lift = 0;
    for (const d of dents) {
      if (d.side) {
        const hit = d.force * weight((width - d.sign * x) / .69)
          * weight((z - d.at) / 1.23);
        dx -= d.sign * hit;
        // Broad central indentation and two narrower ripples in the door skin.
        lift += hit * (.051 * Math.cos((z - d.at) * 13) - .034);
      } else {
        const distance = length - d.sign * z;
        const spread = weight((x - d.at) / (1.02 + .36 * d.force));
        dz -= d.sign * d.force * weight(distance / 1.22) * spread;
        // At high severity the leading metal buckles up while the bumper droops.
        const dent = Math.max(0, d.force - .29) * spread;
        lift += (y > belt - .12 ? .23 * dent * weight((distance - .42) / .58)
          : -.1 * dent * weight(distance / .91));
      }
    }
    const force = Math.min(1, Math.abs(dx) + Math.abs(dz));
    point.set(x, y, z);
    if (!force) return 0;
    const fold = Math.sin(x * 13 + z * 9 + y * 6);
    const buckle = Math.sin(y * 21 + x * 3 - z * 2);
    const crush = 1 + .16 * buckle + .09 * fold;
    point.x += clamp(dx, -1, 1) * .28 * crush;
    point.z += clamp(dz, -1, 1) * .56 * crush;
    point.y += lift + force * (.049 * fold + .03 * buckle - .08 * (y - belt + .36));
    return force;
  }

  function reshape() {
    flares.forEach((flare, i) => {
      const p = origins[i];
      const damage = warp(p.x, p.y, p.z);
      flare.position.copy(point);
      flare.visible = damage < .27;
    });
    const failed = [-1, 1].map(s => [
      warp(.66 * s, belt - .25, -length) >= .42,
      warp(.66 * s, belt - .17, length) >= .42,
    ]);
    for (const part of parts) {
      const { material, position, normal, tint, lamp } = part;
      const original = part.original ??= position.array.slice();
      if (material === paint) part.normals ??= normal.array.slice();
      for (let i = 0; i < original.length; i += 3) {
        const x = original[i], y = original[i + 1], z = original[i + 2];
        const strain = warp(x, y, z);
        point.toArray(position.array, i);
        if (!tint) continue;
        let value = 1;
        if (lamp) {
          const broken = failed[Number(x > 0)][Number(z > 0)];
          const centerStop = material === stop && Math.abs(x) < .26;
          if (broken && !centerStop) {
            // Dull, fragmented lens even when the brake lights are on.
            value = Math.sin(53 * x + 75 * y) > .8 ? .095 : .008;
          }
        } else {
          const ridge = Math.sin(x * 21 + z * 19 - y * 14) * strain;
          normal.array[i] = part.normals[i] + ridge * .56;
          normal.array[i + 1] = part.normals[i + 1] + ridge * .72;
          normal.array[i + 2] = part.normals[i + 2] - ridge * .37;
          const scrape = Math.pow(.5 + .5 * Math.sin((x * .9 + z) * 78 + y * 33), 12);
          value = 1 - Math.min(.89, strain * .38 + Math.abs(ridge) * .46 + scrape * strain * .47);
        }
        tint.array[i] = tint.array[i + 1] = tint.array[i + 2] = Math.round(value * 255);
      }
      position.needsUpdate = true;
      if (part.normals) normal.needsUpdate = true;
      if (tint) tint.needsUpdate = true;
    }
    crackGlass();
  }

  function restore() {
    if (!dirty) return;
    for (const { position, normal, original, normals, tint } of parts) {
      position.array.set(original);
      position.needsUpdate = true;
      if (normals) {
        normal.array.set(normals);
        normal.needsUpdate = true;
      }
      if (tint) {
        tint.array.fill(255);
        tint.needsUpdate = true;
      }
    }
    flares.forEach((flare, i) => {
      flare.position.copy(origins[i]);
      flare.visible = true;
    });
    glass?.emissive.setHex(0);
    dirty = false;
  }

  return car => {
    // A garage preview temporarily hides cosmetic damage; history lives on the car.
    if (!car?.damageMarks) return restore();
    const changedOwner = owner !== car || markSet !== car.damageMarks;
    if (!changedOwner && revision === car.damageRevision && (dirty || !dents.length)) return;
    // Don't re-upload every vertex for a nearly continuous light scrape.
    const total = zones.reduce((sum, key) => sum + car.damage[key], 0);
    if (!changedOwner && dirty && total - lastTotal < .005) return;
    owner = car;
    markSet = car.damageMarks;
    revision = car.damageRevision;
    lastTotal = total;
    dents = readDents(markSet);
    if (!dents.length) return restore();
    reshape();
    dirty = true;
  };
}
