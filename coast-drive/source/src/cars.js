import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { tireGeometry, brakeRotorGeometry } from './wheel-detail.js';
import { bodyDamage, paneUV } from './body-damage.js';
import { noseProfiles, fasciaOffset } from './vehicle-styling.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const sides = [-1, 1];
const tau = 2 * Math.PI;
const mix = T.MathUtils.lerp;
// Long, flat triangles would bridge over a dent in the middle of a bumper.
const subdivide = new TessellateModifier(.4, 5);

// Batch rigid parts in their parent's local frame, keeping lamps independently dimmable.
function batch(parent, bodyOffset) {
  const parts = new Map();
  function add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    geo.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)));
    geo.translate(x, y, z);
    if (bodyOffset) {
      // Transform normals by the inverse transpose of the local deformation.
      // Recomputing vertex normals here would flatten rounded non-indexed trim.
      const p = geo.getAttribute('position'), n = geo.getAttribute('normal');
      const e = .001;
      for (let i = 0; i < p.count; i++) {
        const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
        const bend = bodyOffset(px, py, pz);
        if (!bend) continue;
        const dx = (bodyOffset(px + e, py, pz) - bodyOffset(px - e, py, pz)) / (2 * e);
        const dy = (bodyOffset(px, py + e, pz) - bodyOffset(px, py - e, pz)) / (2 * e);
        const dz = 1 + (bodyOffset(px, py, pz + e) - bodyOffset(px, py, pz - e)) / (2 * e);
        const nz = n.getZ(i) / dz;
        const nx = n.getX(i) - nz * dx, ny = n.getY(i) - nz * dy;
        const m = Math.hypot(nx, ny, nz) || 1;
        p.setZ(i, pz + bend);
        n.setXYZ(i, nx / m, ny / m, nz / m);
      }
    }
    if (!parts.has(mat)) parts.set(mat, []);
    // Preserve shared vertices on the body loft, tubes and wheels. The damage
    // pass then moves each of those vertices only once per hit.
    parts.get(mat).push(geo.index ? geo : mergeVertices(geo, .00001));
  }
  function box(mat, x, y, z, w, h, d, r = 0, ...angles) {
    const g = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d);
    add(mat, w > .8 || d > .8 ? subdivide.modify(g) : g, x, y, z, ...angles);
  }
  function line(mat, radius, ...points) {
    const path = new T.CatmullRomCurve3(points, false, 'catmullrom', 0.23);
    add(mat, new T.TubeGeometry(path, (points.length - 1) * 3, radius, 6));
  }
  // Smooth loft over a sequence of transverse sections.
  function skin(mat, rows, uvAt) {
    const n = rows[0].length, idx = [], pos = [], uv = [];
    rows.forEach((row, j) => row.forEach((p, i) => {
      pos.push(...p.toArray());
      if (uvAt) uv.push(...uvAt(p, i, j));
      else uv.push(i / (n - 1), j / (rows.length - 1));
      const k = j * n + i;
      if (i && j) idx.push(k - n - 1, k - 1, k, k, k - n, k - n - 1);
    }));
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    add(mat, g);
  }
  function finish() {
    for (const [mat, geometries] of parts) {
      const mesh = new T.Mesh(mergeGeometries(geometries), mat);
      mesh.receiveShadow = !mat.isMeshBasicMaterial;
      parent.add(mesh);
    }
  }
  return { add, box, line, skin, finish };
}

let plateMap, flareMap;
function textures() {
  if (plateMap) return;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 208;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f6f4e6';
  ctx.fillRect(0, 0, 512, 208);
  ctx.fillStyle = '#128c98';
  ctx.fillRect(0, 0, 512, 46);
  ctx.textAlign = 'center';
  ctx.font = 'bold italic 36px sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText('SUNSHINE STATE', 256, 36);
  ctx.fillStyle = '#0c2235';
  ctx.font = '900 142px sans-serif';
  ctx.fillText('COAST', 256, 176, 456);
  plateMap = new T.CanvasTexture(c);
  plateMap.colorSpace = T.SRGBColorSpace;
  plateMap.anisotropy = 4;
  const f = document.createElement('canvas');
  f.width = f.height = 128;
  const fc = f.getContext('2d');
  const grad = fc.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, '#fff');
  grad.addColorStop(0.32, '#ffffff55');
  grad.addColorStop(1, '#ffffff00');
  fc.fillStyle = grad;
  fc.fillRect(0, 0, 128, 128);
  flareMap = new T.CanvasTexture(f);
}

export function makeCar(index = 0) {
  textures();
  const group = new T.Group();
  const exotic = index === 0, muscle = index === 2, hatch = index === 3;
  // Half length, half track to body edge, wheelbase, belt, roof and roof ends.
  const [L, W, base, belt, top, A, C] = [
    [2.24, 1.035, 2.73, .825, 1.22, -.21, .59],
    [2.22, .97, 2.68, .865, 1.35, -.32, .58],
    [2.39, 1.01, 2.84, .92, 1.39, -.26, .72],
    [2.03, .945, 2.55, .895, 1.49, -.54, 1.26],
  ][index];
  const axle = base / 2;
  const styling = noseProfiles[index];
  const shape = { length: L, width: W, axle, profile: styling };
  const offset = (x, y, z) => fasciaOffset(x, y, z, shape);
  const { add, box, line, skin, finish } = batch(group, offset);
  const solid = (color, metalness, roughness) => new T.MeshStandardMaterial({
    color, metalness, roughness, side: T.DoubleSide,
  });
  const paint = new T.MeshPhysicalMaterial({
    color: [0xbd3020, 0x24558d, 0x8e1729, 0xdbe0e1][index],
    metalness: .32, roughness: .29, clearcoat: .92, clearcoatRoughness: .145,
    side: T.DoubleSide,
  });
  const glass = solid(0x263039, .30, .16);
  Object.assign(glass, { transparent: true, opacity: .76, depthWrite: false });
  const black = solid(0x10131a, .36, .28);
  const voidMat = solid(0x040509, .05, .86);
  const alloy = solid(0x636974, .72, .27);
  const silver = solid(0xd6dce0, .78, .2);
  const tire = solid(0x181719, 0, .91);
  const bead = solid(0x232124, 0, .86);
  const rotor = solid(0x626369, .78, .43);
  const caliper = solid(exotic ? 0xbc5121 : muscle ? 0x813623 : 0x45464b, .28, .48);
  const lens = solid(0x660315, .48, .16);
  const lit = color => new T.MeshBasicMaterial({ color, side: T.DoubleSide });
  const led = lit(0xff1029), stop = lit(0x520011), reverse = lit(0x979b9e);
  const headlight = lit(0xe9f3fc);
  const projector = solid(0x81929c, .74, .15);
  const lampShell = solid(0x202a35, .61, .16);
  const satin = solid(0x565c65, .65, .38);
  const halo = new T.SpriteMaterial({
    map: flareMap, color: 0xff001a, blending: T.AdditiveBlending, depthWrite: false,
  });
  // Bevelled panels on the front and rear fascias. z is the outer face.
  function panel(mat, points, z, bevel = .006, depth = .025) {
    const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
    add(mat, subdivide.modify(new T.ExtrudeGeometry(shape, {
      depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3,
    })), 0, 0, z > 0 ? z - depth - bevel : z + bevel);
  }
  const mirrored = pts => [...pts, ...pts.slice().reverse().map(([x, y]) => [-x, y])];
  const wheelY = .35;
  const taper = z => Math.max(0, (Math.abs(z) - axle) / (L - axle));
  const width = z => W - styling.hip * Math.cos(Math.PI * z / base) ** 2
    - taper(z) ** 2 * (muscle ? .021 : hatch ? .043 : .061)
    + (exotic ? .024 : .010) * Math.exp(-((z - axle) ** 2) / .22);
  const deck = z => belt - (z < 0 ? styling.deckDrop : .021) * taper(z) ** 2
    + (hatch ? .037 : .026) * z / L;
  const shoulder = z => deck(z) + (hatch ? .051 : .068) * Math.exp(-(((Math.abs(z) - axle) / .54) ** 2));
  function section(z) {
    const w = width(z), h = deck(z), b = shoulder(z);
    const dz = Math.abs(z) - axle;
    const cut = Math.abs(dz) <= .41;
    const low = cut ? wheelY + Math.sqrt(Math.max(0, .41 ** 2 - dz ** 2)) : .16;
    // A rising shoulder and a concave lower section catch a continuous
    // highlight instead of the oversized straight slab seen from chase view.
    const sideSculpt = Math.exp(-((z - .08) ** 2) / (exotic ? .58 : .85));
    const crown = (muscle ? .022 : .036) * (1 - .42 * taper(z));
    const outer = [
      [.5 * w, h + crown * .48], [.72 * w, mix(h, b, .6) - .005],
      [.84 * w, b - .012], [.91 * w, b - .027], [.968 * w, b - .062],
      [.992 * w, b - .1], [w - .034 * sideSculpt, mix(b - .1, low, .35)],
      [w - (cut ? 0 : .025 + .026 * sideSculpt), mix(b - .1, low, .81)],
      [w - (cut ? .004 : .036), low], [w - .082, low - .002],
    ];
    const row = mirrored(outer.slice().reverse());
    // This loft goes from positive to negative X; winding must not double back across the hood.
    row.splice(outer.length, 0, [.23 * w, h + crown * .85], [0, h + crown], [-.23 * w, h + crown * .85]);
    return row.map(([x, y]) => V(x, y, z));
  }
  const zs = [-L, L];
  for (let i = -50; i <= 50; i++) {
    const z = i * L / 51;
    if (Math.abs(Math.abs(z) - axle) > .411) zs.push(z);
  }
  for (const s of sides) {
    zs.push(s * axle - .411, s * axle + .411);
    for (let i = 0; i <= 36; i++) zs.push(s * axle + .41 * Math.cos(Math.PI * i / 36));
  }
  skin(paint, zs.sort((a, b) => a - b).map(section));
  for (const s of sides) {
    const z = s * L;
    const end = section(z).slice(1, -1).map(p => [p.x, p.y]);
    panel(paint, end, z + s * .004, .003, .024);
  }
  box(voidMat, 0, .322, 0, W * 1.32, .328, L * 2 - .06, .045);

  // Wraparound glazing with curved roof crown, raked pillars and quarterlights.
  const nose = hatch ? -1.23 : exotic ? -1.25 : muscle ? -.88 : -1.08;
  const back = hatch ? 1.88 : exotic ? 1.49 : muscle ? 1.55 : 1.70;
  const panes = [
    [nose, 0], [mix(nose, A, .45), .49], [A - .113, .895], [A, .966],
    [A + .14, .993], [(A + C) / 2, 1], [C - .11, .99], [C, .958],
    [C + .089, .89], [mix(C, back, .59), .478], [back, 0],
  ];
  const foot = z => .814 * W + .024 * Math.cos(z * 2);
  const cabin = panes.map(([z, t]) => {
    const h = mix(deck(z) + .014, top, t);
    const w = mix(foot(z) - .025, W * (hatch ? .729 : muscle ? .656 : .614), t);
    return mirrored([[w + .02, h - .058], [w, h - .029],
      [w - .045, h - .013], [w * .62, h - .004]]).map(([x, y]) => V(x, y, z));
  });
  skin(glass, cabin.slice(0, 4), v => paneUV(0, .5 + v.x / 1.8, (v.z - nose) / (A - nose)));
  skin(exotic || hatch ? black : paint, cabin.slice(3, 8));
  skin(glass, cabin.slice(7), v => paneUV(1, .5 + v.x / 1.8, (back - v.z) / (back - C)));
  // Keep the interior low enough to clear the fastback roof on all four cars.
  const clearance = top - belt;
  box(voidMat, 0, belt, (nose + back) / 2, W * 1.55, .045, back - nose - .15, .02);
  box(black, 0, belt + .039, nose + .43, 1.36, .092, .33, .042);
  for (const s of sides) {
    box(black, s * .36, belt + clearance * .21, .31, .49, clearance * .45, .17, .067, .15);
    box(black, s * .36, belt + clearance * .55, .351, .273, clearance * .41, .15, .055, .09);
  }
  const p = .79 * W;
  for (const s of sides) {
    const edge = cabin.map(row => row[s === 1 ? row.length - 1 : 0]);
    const bottom = panes.map(([z]) => V(s * foot(z), deck(z) - .019, z));
    const windowRows = edge.map((pt, i) => [bottom[i], pt]);
    const windowEnd = hatch ? 8 : 9;
    skin(glass, windowRows.slice(0, windowEnd + 1),
      (v, i) => paneUV(s < 0 ? 2 : 3, (v.z - nose) / (panes[windowEnd][0] - nose), i));
    skin(paint, windowRows.slice(hatch ? 8 : 9));
    line(paint, .031, ...edge);
    line(black, .014, ...bottom);
    // Tiny quarter windows have their own body-coloured pillar and surround.
    const bPillar = hatch ? 5 : 6;
    const qPillar = hatch ? 7 : 8;
    line(black, .032, bottom[bPillar], edge[bPillar]);
    line(black, .019, bottom[qPillar], edge[qPillar]);
    if (hatch) {
      const join = bottom[5].clone().lerp(edge[5], .82);
      line(satin, .004, bottom[2], bottom[3], bottom[4], bottom[5]);
      line(black, .015, bottom[5], join);
    }
    line(paint, hatch ? .057 : .042, bottom[hatch ? 8 : 9], edge[hatch ? 8 : 9]);
    const x = s * (W - .077);
    box(black, x, .157, 0, .155, .096, base - .68, .032);
    box(paint, x + .035 * s, .21, 0, .113, .069, base - .74, .019);
    const side = (y, z, offset = 0) => V(s * (width(z) + offset), y, z);
    line(black, .005, side(belt - .113, -.827, -.007), side(.48, -.78),
      side(.273, -.695, -.018), side(.27, .43, -.019),
      side(.326, .58, -.012), side(belt - .11, .70, -.007));
    const handleZ = hatch ? .28 : .49;
    box(voidMat, s * (width(handleZ) - .009), belt - .134, handleZ, .027, .047, .19, .014, 0, s * .087);
    box(satin, s * width(handleZ), belt - .131, handleZ, .022, .018, .14, .006, 0, s * .087);
    if (hatch) {
      box(voidMat, s * (width(.89) - .006), belt - .12, .89, .025, .042, .147, .011);
      box(satin, s * width(.89), belt - .117, .89, .019, .017, .11, .006);
    }
    if (exotic) {
      skin(black, [
        [side(.282, .28, -.012), side(.339, .61, .009)],
        [side(.52, .566, .009), side(.553, .805, .012)],
        [side(.659, .827, .01), side(.674, .858, .009)],
      ]);
      line(paint, .018, side(.269, .293), side(.414, .676, .024), side(.672, .87, .024));
    }
    line(black, .022, V(s * p, belt, -.73), V(s * .966, belt + .067, -.71));
    box(paint, s * 1.025, belt + .099, -.722, .236, .105, .14, .05, 0, -.21 * s);
    box(black, s * 1.024, belt + .093, -.679, .207, .088, .071, .034, 0, -.21 * s);
    box(alloy, s * 1.024, belt + .094, -.644, .165, .058, .01, .004, 0, -.21 * s);
    for (const a of sides) {
      const arch = Array.from({ length: 19 }, (_, i) => {
        const t = Math.PI * i / 18;
        return side(wheelY + .411 * Math.sin(t), a * axle + .411 * Math.cos(t), -.006);
      });
      line(hatch ? black : paint, hatch ? .028 : .013, ...arch);
      skin(voidMat, arch.map(v => [v, V(.61 * s, v.y, v.z)]));
    }
  }

  const R = width(L), F = width(-L), y = deck(L), h = deck(-L);
  // Recessed tail panel and raised perimeter lip.
  panel(black, mirrored([[R - .041, y - .085], [R - .117, y - .307],
    [.387, y - .307], [.27, y - .24]]), L + .024);
  panel(black, mirrored([[R - .052, .204], [R - .058, .302], [.55, .422], [.29, .453]]),
    L + .033);
  box(black, 0, .154, L - .13, 1.72, .098, .371, .035);
  box(black, 0, .438, L + .05, .552, .249, .054, .022);
  const plate = new T.MeshBasicMaterial({ map: plateMap });
  add(plate, new T.PlaneGeometry(.49, .2), 0, .439, L + .08);
  for (let i = -3; i <= 3; i++) {
    box(black, i * .137, .195, L - .006, .025, .164, .254, .006, -.38);
  }
  const flares = [];
  for (const s of sides) {
    for (let j = 0; j < 5; j++) {
      box(alloy, s * .58, y - .203 - j * .019, L + .025, .47 - j * .031, .005, .01);
    }
    const tail = (x, dy) => V(s * x, y - dy, L + .068);
    if (muscle) {
      for (let j = 0; j < 3; j++) {
        const x = .48 + j * .147;
        box(lens, s * x, y - .192, L + .042, .115, .184, .043, .018, 0, 0, -.18 * s);
        box(led, s * x, y - .192, L + .066, .062, .146, .015, .007, 0, 0, -.18 * s);
      }
    } else {
      const strip = [tail(exotic ? .015 : .33, .143), tail(.582, .134),
        tail(R - .115, .129), tail(R - .083, .146), tail(R - .121, .204),
        tail(hatch ? .559 : .685, .219)];
      line(lens, .036, ...strip.map(v => v.clone().add(V(0, 0, -.034))));
      line(led, .016, ...strip);
      line(stop, .012, tail(.437, .181), tail(.686, .171), tail(R - .161, .168));
    }
    const flare = new T.Sprite(halo);
    const fx = s * .635, fy = y - .145, fz = L + .091;
    flare.position.set(fx, fy, fz + offset(fx, fy, fz));
    flare.scale.set(.9, .31, 1);
    flares.push(flare);
    group.add(flare);
    box(reverse, s * .335, y - .199, L + .045, .09, .022, .016, .006);
    box(lens, s * .806, .387, L + .019, .153, .028, .022, .008);
    const dual = muscle || index === 1;
    for (let i = 0; i < (dual ? 2 : 1); i++) {
      const x = s * (dual ? .587 + i * .15 : .64);
      const r = dual ? .068 : .09;
      add(silver, new T.CylinderGeometry(r, r, .171, 28), x, .269, L + .005, Math.PI / 2);
      add(voidMat, new T.CircleGeometry(r - .012, 28), x, .269, L + .092);
      add(alloy, new T.TorusGeometry(r - .006, .007, 8, 28), x, .269, L + .093);
    }
    // Model-specific compound headlamp cases and projectors. A shallow
    // graphic follows the same compound curvature as the bumper underneath.
    const nosePoint = (x, dy, z) => V(s * F * x, h - dy, z);
    panel(lampShell, styling.lamp.map(([x, dy]) => [s * F * x, h - dy]), -L - .032, .007, .028);
    line(satin, .006, ...styling.lamp.map(([x, dy]) => nosePoint(x, dy, -L - .045)));
    line(headlight, .008, ...styling.drl.map(([x, dy]) => nosePoint(x, dy, -L - .057)));
    for (const [x, dy] of styling.projectors) {
      const p = nosePoint(x, dy, -L - .061);
      const radius = muscle ? .033 : .0235;
      add(projector, new T.CircleGeometry(radius, 12), p.x, p.y, p.z);
      add(headlight, new T.CircleGeometry(radius * .53, 12), p.x, p.y, p.z - .005);
    }
    panel(voidMat, styling.brakeDuct.map(([x, y]) => [s * F * x, y]), -L - .031, .008);
    for (let j = 0; j < 3; j++) {
      const jy = styling.brakeDuct[0][1] + .036 + j * .025;
      box(satin, s * F * .735, jy, -L - .043, F * .283, .006, .006);
    }
    // Paint-to-paint hood shut line follows the crowned hood, not the air.
    line(black, .004, ...Array.from({ length: 14 }, (_, i) => {
      const z = mix(-L + .12, nose - .035, i / 13);
      return V(s * .5 * width(z), deck(z) + (muscle ? .011 : .018) * (1 - .42 * taper(z)) + .002, z);
    }));
  }
  function grille(profile, outerZ) {
    panel(voidMat, mirrored(profile.map(([x, y]) => [F * x, y])), outerZ, .009, .029);
    const y0 = Math.min(...profile.map(([, y]) => y));
    const y1 = Math.max(...profile.map(([, y]) => y));
    // Louvers stop short of the tapered grille surround.
    for (let j = 1; j < 8; j++) {
      const t = j / 8;
      box(satin, 0, mix(y0, y1, t), outerZ - .007,
        F * (1.6 * Math.max(...profile.map(([x]) => x))) * (.84 + .16 * Math.sin(Math.PI * t)),
        styling.blade, .007);
    }
  }
  grille(styling.topGrille, -L - .038);
  grille(styling.lower, -L - .035);
  box(black, 0, .155, -L + .035, 1.67, .055, .235, .024);
  // Tow eye cover and model badge stay on the body, unlike rear flare sprites.
  box(paint, -.35 * F, .384, -L - .031, .073, .048, .024, .015);
  panel(satin, [[-.021,h-.048],[.021,h-.048],[.035,h-.021],[0,h-.008],[-.035,h-.021]],
    -L - .043, .002, .009);
  const deckZ = L - .24;
  for (const s of sides) {
    line(black, .0045, ...[.13, .31, .49].map((f, i) =>
      V(s * width(deckZ) * f, deck(deckZ) + .004, deckZ - i * .009)));
  }
  const wingY = hatch ? top - .060 : y + (exotic ? .092 : .024);
  const wingZ = hatch ? panes[7][0] + .08 : L - .115;
  if (exotic) for (const s of sides) {
    box(black, s * .50, wingY - .044, wingZ - .035, .044, .107, .14, .014, -.25);
  }
  if (hatch) for (const s of sides) {
    box(black, s * .55, wingY - .041, wingZ - .045, .051, .104, .142, .015, -.20);
  }
  if (muscle || index === 1) {
    // Integral lip on the grand tourer and muscle car; retain the compact
    // separated airfoil only on the track-styled cars.
    const spans = [-1, -.66, 0, .66, 1];
    skin(paint, spans.map(x => [
      V(x * .82, wingY - .014 - Math.abs(x) * .031, wingZ - .125),
      V(x * .80, wingY + .044 - Math.abs(x) * .031, wingZ + .055),
      V(x * .80, wingY + .000 - Math.abs(x) * .031, wingZ + .082),
    ]));
  } else {
    box(black, 0, wingY, wingZ, hatch ? 1.29 : 1.58, .042, .192, .019, -.10);
  }
  box(stop, 0, wingY + .002, wingZ + .095, .45, .012, .009);
  if (exotic) {
    for (let i = 0; i < 6; i++) box(black, 0, y + .008, 1.532 + i * .077, 1.11, .027, .05, .01);
  }
  finish();
  const updateDamage = bodyDamage(group, L, W, belt, flares,
    { paint, glass, led, stop, reverse, headlight, lens });

  // Build one wheel around X; mirror the complete assembly for the left side.
  const wheel = new T.Group();
  const rim = batch(wheel);
  const ring = (m, x, r, t) => rim.add(m, new T.TorusGeometry(r, t, 6, 32), x, 0, 0, 0, Math.PI / 2);
  const disc = (m, x, r, d) => rim.add(m, new T.CylinderGeometry(r, r, d, 32), x, 0, 0, 0, 0, Math.PI / 2);
  rim.add(tire, tireGeometry(.35, .145, .231));
  ring(bead, .143, .296, .003);
  ring(bead, .139, .314, .0025);
  ring(black, .128, .249, .018);
  rim.add(rotor, brakeRotorGeometry(.206, .105));
  ring(silver, .151, .257, .009);
  ring(alloy, .118, .243, .006);
  disc(black, .155, .067, .046);
  disc(silver, .18, .036, .007);
  for (let i = 0; i < (hatch ? 10 : 5); i++) {
    const angle = tau * i / (hatch ? 10 : 5);
    const at = (r, a) => V(.164, r * Math.cos(a), r * Math.sin(a));
    for (const d of hatch || muscle ? [0] : sides) {
      rim.line(hatch ? silver : alloy, muscle ? .032 : .015,
        at(.046, angle), at(.135, angle + .05 * d), at(.25, angle + .204 * d));
    }
    if (i < 5) rim.add(silver, new T.SphereGeometry(.009, 8, 6),
      .18, .051 * Math.cos(i * tau / 5), .051 * Math.sin(i * tau / 5));
  }
  rim.finish();
  const wheels = [];
  const fixed = new T.Group(), brakes = batch(fixed);
  brakes.box(caliper, .128, .179, -.075, .049, .094, .092, .016, -.41);
  brakes.box(alloy, .154, .173, -.073, .009, .028, .054, .004, -.41);
  brakes.finish();
  // Physics supplies wheel offsets in axle order: FL, FR, RL, RR.
  for (const end of sides) for (const s of sides) {
    const pivot = new T.Group(), rolling = wheel.clone();
    pivot.position.set(s * (W - .153), wheelY, end * axle);
    rolling.scale.x = s;
    const brake = fixed.clone();
    brake.scale.x = s;
    pivot.add(rolling, brake);
    group.add(pivot);
    wheels.push({ pivot, rolling, front: end < 0, side: s });
  }
  function animate(steer, spin, braking, reversing, car = null) {
    updateDamage(car);
    for (let i = 0; i < wheels.length; i++) {
      const { pivot, rolling, front, side } = wheels[i];
      const travel = car?.wheelTravel?.[i] ?? 0;
      pivot.position.y = wheelY + travel;
      pivot.rotation.z = side * travel * .36;
      if (front) pivot.rotation.y = -steer;
      rolling.rotation.x = -spin;
    }
    led.color.setHex(braking ? 0xff6561 : 0xff1029);
    stop.color.setHex(braking ? 0xff1021 : 0x520011);
    halo.opacity = braking ? .98 : .42;
    reverse.color.setHex(reversing ? 0xffffff : 0x454650);
  }
  animate(0, 0, false, false);
  return { group, animate };
}
