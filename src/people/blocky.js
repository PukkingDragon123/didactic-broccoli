// The owner's pick for the people (lineup "B", the blocky humans of 4be61c9c): the body built from chamfered box
// sections like B's prisms (src/people/body.js bodySegments: stacked hips / waist / chest / traps blocks, block limbs with
// a deltoid cap), a little more detailed and stylised: every box corner carries a bevel facet, the joints get a ring or
// two so elbows and knees bend cleanly (blended skin weights, same rig), the garments keep their real hem steps
// (anatomy.js garmentLines). The head is the remake's faceted sculpt (src/people/head.js: angular planes, no round head,
// a modest nose, shaped ears, seeded face types). Realistic proportions: about 7.5 heads to an adult (body.js).
// Flat-shaded (src/people/mesh.js), one atlas.
// Rest pose (metres): feet on y = 0, facing +z, +x = the character's LEFT; limbs are authored on the left and mirrored.
import { boxSection, garmentLines, handTubes, shoeTubes, skirtTube } from './anatomy.js';
import { headShape, headTubes } from './head.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const W1 = (b) => [[b, 1]];
const WB = (a, b, t) => (t <= 0.001 ? W1(a) : t >= 0.999 ? W1(b) : [[a, 1 - t], [b, t]]);

/** Straight (prism) interpolation through rows [y, ...values] sorted by y: B's blocks are linear between sections. */
function lin(rows) {
  return (y) => {
    if (y <= rows[0][0]) return rows[0].slice(1);
    for (let i = 0; i < rows.length - 1; i++) {
      const a = rows[i], b = rows[i + 1];
      if (y <= b[0]) { const t = (y - a[0]) / (b[0] - a[0] || 1); return a.slice(1).map((v, j) => lerp(v, b[j + 1], t)); }
    }
    return rows[rows.length - 1].slice(1);
  };
}
const uniq = (ys) => [...new Set(ys.map((y) => Math.round(y * 1e5) / 1e5))].sort((a, b) => a - b);

/**
 * A box tube from explicit rings: rows [{ y, hx, hzF, hzB, cx, cz, ch, w, keep, mod }] (bottom to top; a ring with hx = 0
 * closes an end with a flat cap). o: the tube's options (part, mat, N, a0, ...).
 */
function btube(o, rows) {
  const N = o.N, a0 = o.a0 ?? Math.PI;
  const rings = rows.map((r) => {
    const cx = r.cx || 0, cz = r.cz || 0;
    const pts = boxSection(N, { hx: r.hx, hzF: r.hzF, hzB: r.hzB ?? r.hzF, box: r.ch ?? o.box ?? 0.4, boxB: r.chB ?? o.boxB, mod: r.mod }, a0).map(([x, z]) => [cx + x, r.y, cz + z]);
    return { pts, c: [cx, r.y, cz], w: r.w, keep: r.keep };
  });
  return { tube: true, closed: true, lodMinN: 99, ...o, rings };
}

// ------------------------------------------------------------------ the head: src/people/head.js (faceted sculpt)
export { headShape };

// ------------------------------------------------------------------ the body
export function blockyTubes(spec, P, J) {
  const S = [], H = P.H, hu = P.hu, f = P.f, kid = P.kid, g = garmentLines(spec, P), h = H;
  const elder = spec.age === 'elder';
  void J;
  // ---------------- torso: B's hips / spine / chest / traps blocks as one box tube (crotch to the neck)
  {
    const belly = P.belly, bust = P.bust;
    const tb = lin([
      // y, hx, hz, cz (B: symmetric depth about a centre that the belly / bust push forward)
      [P.crotchY - 0.012 * h, P.hipsX * 0.9, P.hipsZ * 0.92, -0.004 * h],
      [P.hipY + 0.012 * h, P.hipsX, P.hipsZ, -0.003 * h],
      [P.pelvisY, (P.hipsX + P.waistX) / 2, P.waistZ + belly / 2, 0.002 * h + belly / 2],
      [P.waistY + 0.003 * h, P.waistX, P.waistZ + belly / 3, 0.002 * h + belly / 3],
      [P.bustY, P.bustX, P.chestZ + bust / 2, 0.006 * h + bust / 2],
      [P.bustY + (P.shoulderY - P.bustY) * 0.6, (P.bustX + P.chestTopX * 1.04) / 2 * 1.02, P.chestZ * 0.92, 0.001 * h],
      [P.shoulderY, P.chestTopX * 1.04, P.chestZ * 0.8, -0.004 * h],
      [P.neckBase + 0.006 * h, hu * 0.3, P.chestZ * 0.55, -0.009 * h],
    ]);
    const ys = [P.crotchY - 0.012 * h, P.hipY + 0.012 * h, P.pelvisY, P.waistY + 0.003 * h, P.bustY, P.bustY + (P.shoulderY - P.bustY) * 0.6, P.shoulderY, P.neckBase + 0.006 * h];
    const hem = g.topHem, lip = 0.0016 * H;
    const hemRings = hem > P.crotchY && hem < P.waistY + 0.02 * H ? [hem - lip, hem, hem + 0.012 * H] : [];
    const ease = (y) => {
      if (y >= hem) return g.easeTop + (y < hem + 0.012 * H ? 0.0012 * H * (1 - (y - hem) / (0.012 * H)) : 0);
      return y >= hem - lip - 1e-6 ? g.easeBot * 0.6 : g.easeBot;
    };
    const easeK = (y) => smooth((P.neckBase - 0.01 * H - y) / (0.03 * H));
    const wt = (y) => {
      if (y < P.pelvisY - 0.03 * H) return W1('hips');
      if (y < P.pelvisY + 0.02 * H) return WB('hips', 'spine', (y - P.pelvisY + 0.03 * H) / (0.05 * H));
      if (y < P.waistY - 0.025 * H) return W1('spine');
      if (y < P.waistY + 0.03 * H) return WB('spine', 'chest', (y - P.waistY + 0.025 * H) / (0.055 * H));
      return W1('chest');
    };
    const mod = (y) => (x, z) => {
      let dz = 0;
      if (!f && !kid && z > 0 && Math.abs(y - (P.bustY + 0.015 * H)) < 0.03 * H) dz += 0.003 * H * (Math.abs(x) < P.bustX * 0.8 ? 1 : 0.4); // pecs
      if (elder && z < 0 && y > P.bustY) dz -= 0.006 * H * smooth((y - P.bustY) / (P.shoulderY - P.bustY)); // a rounded upper back
      return [0, dz];
    };
    const rows = uniq([...ys, ...hemRings]).map((y) => {
      const [hx, hz, cz] = tb(y), e = ease(y) * easeK(y);
      return { y, hx: hx + e, hzF: hz + e, hzB: hz + e, cz, w: wt(y), keep: ys.some((v) => Math.abs(v - y) < 1e-6), mod: mod(y), ch: 0.42 };
    });
    const r0 = rows[0], rN = rows[rows.length - 1];
    rows.unshift({ ...r0, hx: 0, hzF: 0, hzB: 0, mod: null, keep: true }, { ...r0, y: r0.y + 0.0001, hx: r0.hx * 0.72, hzF: r0.hzF * 0.72, hzB: r0.hzB * 0.72, keep: false });
    rows[2] = { ...rows[2], y: rows[2].y + 0.006 * H };
    rows.push({ ...rN, y: rN.y + 0.004 * H, hx: hu * 0.24, hzF: P.chestZ * 0.44, hzB: P.chestZ * 0.44, keep: false, mod: null }, { ...rN, y: rN.y + 0.004 * H, hx: 0, hzF: 0, hzB: 0, keep: true, mod: null });
    S.push(btube({ part: 'torso', mat: 'body', N: 12, box: 0.42, dens: 1, partAt: (c) => (c.y < P.hipY ? 'hipsLo' : c.y < P.pelvisY ? 'hipsUp' : c.y < P.waistY ? 'spine' : c.y < P.bustY ? 'chestLo' : c.y < P.shoulderY - 0.004 * H ? 'chestHi' : 'traps') }, rows));
  }
  // ---------------- neck (B: a box, a little narrower at the top; its top runs up inside the skull, under the skull base)
  {
    const nw = hu * (f ? 0.205 : kid ? 0.215 : 0.245), nd = hu * (f ? 0.215 : 0.23);
    const y0 = P.neckBase - 0.03 * H, y3 = P.chin + 0.15 * hu, y4 = P.noseY + 0.05 * hu;
    const w = (y) => (y < P.neckBase - 0.012 * H ? W1('chest') : y > y3 + 1e-6 ? WB('neck', 'head', 0.85) : y > P.chin + 0.05 * hu ? WB('neck', 'head', 0.6) : W1('neck'));
    S.push(btube({ part: 'neck', mat: 'skin', N: 8, box: 0.45 }, [y0, P.neckBase - 0.004 * H, (P.neckBase + P.chin) / 2, y3, y4].map((y, i) => {
      const t = clamp((y - y0) / (y3 - y0), 0, 1), k = i === 4 ? 0.74 : 1;
      return { y, hx: nw * (1.04 - 0.1 * t) * k, hzF: nd * (0.95 - 0.06 * t) * k, hzB: nd * (1.0 - 0.04 * t) * k, cz: lerp(-0.012 * H, -0.007 * H, t), w: w(y), keep: i === 0 || i === 4 };
    })));
  }
  // ---------------- a modelled collar round the neck (shirts, polos, blouses, jackets, the gakuran's standing collar)
  {
    const k = spec.top.kind, base = P.neckBase;
    const top = ['suit', 'flannel', 'workjacket'].includes(k) || (k === 'shirt' && !spec.top.open) ? base + 0.03 * H : k === 'gakuran' ? base + 0.04 * H
      : ['polo', 'jacket', 'blazer', 'cardigan', 'blouse'].includes(k) ? base + 0.022 * H : 0;
    if (top) {
      const nw = hu * (f ? 0.205 : kid ? 0.215 : 0.245), nd = hu * (f ? 0.215 : 0.23), y0 = base - 0.012 * H, stand = k === 'gakuran';
      S.push(btube({ part: 'collar', mat: 'collar', N: 12, box: 0.5, dens: 1.1, double: 0.0016 * H }, [y0, base, top].map((y, i) => {
        const t = (y - y0) / (top - y0), spread = stand ? 1.06 : lerp(1.3, 1.08, smooth(t * 1.4));
        return { y, hx: nw * spread + 0.004 * H, hzF: nd * spread * (stand ? 1.0 : 0.96) + 0.004 * H, hzB: nd * spread + 0.004 * H, cz: lerp(-0.012 * H, -0.009 * H, t), w: y < base + 0.004 * H ? W1('chest') : WB('chest', 'neck', 0.45), keep: true, ch: 0.5 };
      })));
    }
  }
  // ---------------- head, nose, ears
  S.push(...headTubes(spec, P));
  // ---------------- arms (left): B's forearm / upper-arm blocks and the deltoid cap, one box tube bent at the elbow
  {
    const ax = P.shX, aw = P.armX;
    const cuff = g.cuffY, es = g.easeSleeve, lip = 0.0014 * H;
    const tb = lin([
      // y, hx (lateral), hzF, hzB, cx offset, cz
      [P.wristY - 0.004 * H, aw * 0.48, aw * 0.6, aw * 0.6, 0, 0.004 * h],
      [P.elbowY - 0.012 * H, aw * 0.72, aw * 0.78, aw * 0.78, 0, 0.001 * h],
      [P.elbowY + 0.012 * H, aw * 0.76, aw * 0.8, aw * 0.8, 0, 0],
      [P.shoulderY - 0.034 * H, aw * 0.98, aw * 1.04, aw * 1.04, 0, -0.001 * h],
      [P.shoulderY - 0.012 * H, aw * 1.0, aw * 1.06, aw * 1.06, -aw * 0.04, -0.001 * h],
      [P.shoulderY + 0.002 * H, aw * 0.82, aw * 0.9, aw * 0.9, -aw * 0.12, -0.002 * h],
      [P.shoulderY + 0.006 * H, aw * 0.58, aw * 0.68, aw * 0.68, -aw * 0.24, -0.002 * h],
    ]);
    const ys = [P.wristY - 0.004 * H, P.elbowY - 0.012 * H, P.elbowY + 0.012 * H, P.shoulderY - 0.034 * H, P.shoulderY - 0.012 * H, P.shoulderY + 0.002 * H, P.shoulderY + 0.006 * H];
    const hemR = cuff > P.wristY && cuff < P.shoulderY - 0.02 * H ? [cuff - lip, cuff] : [];
    const ease = (y) => (y >= cuff ? es + (y < cuff + 0.01 * H ? 0.001 * H * (1 - (y - cuff) / (0.01 * H)) : 0) * (g.sleeve === 'short' ? 1.6 : 0.8) : 0);
    const wt = (y) => (y > P.elbowY + 0.022 * H ? W1('armL') : y < P.elbowY - 0.022 * H ? W1('foreL') : WB('foreL', 'armL', (y - P.elbowY + 0.022 * H) / (0.044 * H)));
    const rows = uniq([...ys, ...hemR]).map((y) => {
      const [hx, hzF, hzB, ox, cz] = tb(y), e = y > P.shoulderY ? ease(y) * smooth((P.shoulderY + 0.007 * H - y) / (0.006 * H)) : ease(y);
      return { y, hx: hx + e, hzF: hzF + e, hzB: hzB + e, cx: ax + ox, cz, w: wt(y), keep: ys.some((v) => Math.abs(v - y) < 1e-6), ch: 0.4 };
    });
    const rN = rows[rows.length - 1];
    rows.push({ ...rN, y: rN.y + 0.002 * H, hx: rN.hx * 0.55, hzF: rN.hzF * 0.55, hzB: rN.hzB * 0.55, keep: false }, { ...rN, y: rN.y + 0.002 * H, hx: 0, hzF: 0, hzB: 0, keep: true });
    S.push(btube({ part: 'arm', mat: 'body', N: 8, box: 0.4, mirror: true, a0: -Math.PI / 2, partAt: (c) => (c.y > P.elbowY ? 'uarm' : 'farm') }, rows));
  }
  // ---------------- hands (left): a box palm, box fingers and thumb (anatomy.js, on box sections)
  S.push(...handTubes(spec, P));
  // ---------------- legs (left): B's shin / calf / thigh blocks, trousers falling straight from the thigh
  {
    const lx = P.hipX, tw = P.thighX;
    const hem = g.botHem, eb = g.easeBot, lip = 0.0016 * H, mid = P.kneeY - 0.1 * H;
    const tb = lin([
      // y, hx, hzF, hzB, cx, cz
      [P.ankleY - 0.012 * H, tw * 0.36, tw * 0.4, tw * 0.4, lx, 0],
      [P.ankleY + 0.02 * H, tw * 0.4, tw * 0.42, tw * 0.46, lx, -0.001 * h],
      [mid, tw * 0.62, tw * 0.6, tw * 0.78, lx, -0.004 * h],
      [P.kneeY - 0.014 * H, tw * 0.6, tw * 0.64, tw * 0.62, lx, 0],
      [P.kneeY + 0.012 * H, tw * 0.64, tw * 0.7, tw * 0.66, lx + 0.001 * h, 0.001 * h],
      [P.crotchY, tw * 0.96, tw * 0.98, tw * 1.0, lx + 0.003 * h, -0.001 * h],
      [P.hipY + 0.03 * H, tw, tw * 1.02, tw * 1.02, lx + 0.004 * h, -0.002 * h],
    ]);
    const ys = [P.ankleY - 0.012 * H, P.ankleY + 0.02 * H, mid, P.kneeY - 0.014 * H, P.kneeY + 0.012 * H, P.crotchY, P.hipY + 0.03 * H];
    const extra = [];
    if (hem < P.hipY) extra.push(hem - lip, hem);
    const trouser = (y, hx, hzF, hzB) => {
      if (y < hem - 1e-6) return [hx, hzF, hzB];
      const k = smooth((P.kneeY + 0.02 * H - y) / (0.3 * H)), fall = spec.bottom.wide ? 1 : 0.6;
      const tx = Math.max(hx, lerp(hx, tw * (0.66 + 0.1 * fall), k * fall)), tzF = Math.max(hzF, lerp(hzF, tw * (0.68 + 0.1 * fall), k * fall)), tzB = Math.max(hzB, lerp(hzB, tw * (0.7 + 0.1 * fall), k * fall));
      const e = y >= hem + 1e-6 ? eb + (y < hem + 0.012 * H ? 0.0012 * H * (1 - (y - hem) / (0.012 * H)) : 0) : eb * 0.5;
      return [tx + e, tzF + e, tzB + e];
    };
    const longTrousers = hem < P.ankleY + 0.05 * H;
    const tobi = spec.bottom.kind === 'tobi', loose = spec.legs === 'loosesocks';
    if (tobi) extra.push(P.ankleY + 0.07 * H, P.ankleY + 0.09 * H, P.kneeY - 0.03 * H, P.kneeY + 0.04 * H);
    if (loose) extra.push(P.ankleY + 0.035 * H, P.ankleY + 0.075 * H, P.ankleY + 0.115 * H);
    const wt = (y) => (y > P.kneeY + 0.025 * H ? W1('thighL') : y < P.kneeY - 0.025 * H ? W1('shinL') : WB('shinL', 'thighL', (y - P.kneeY + 0.025 * H) / (0.05 * H)));
    const rows = uniq([...ys, ...extra]).map((y) => {
      let [hx, hzF, hzB, cx, cz] = tb(y);
      if (longTrousers || y >= hem - 1e-6) [hx, hzF, hzB] = trouser(y, hx, hzF, hzB);
      if (tobi) {
        const b = y > P.ankleY + 0.08 * H ? 1.05 + 0.38 * Math.sin(Math.PI * clamp((y - (P.ankleY + 0.08 * H)) / (P.hipY - P.ankleY - 0.08 * H), 0, 1)) ** 0.7 : 1.0;
        const t0 = Math.max(tw * 0.5, hx);
        hx = Math.max(hx, t0 * b); hzF = Math.max(hzF, t0 * b * 1.02); hzB = Math.max(hzB, t0 * b * 1.04);
      }
      if (loose && y < P.ankleY + 0.12 * H) { const t = clamp((y - P.ankleY) / (0.115 * H), 0, 1), b = 1.28 + 0.26 * Math.sin(t * Math.PI); hx *= b; hzF *= b; hzB *= b; }
      return { y, hx, hzF, hzB, cx, cz, w: wt(y), keep: ys.some((v) => Math.abs(v - y) < 1e-6), ch: 0.4 };
    });
    S.push(btube({ part: 'leg', mat: 'body', N: 8, box: 0.4, mirror: true, a0: -Math.PI / 2, partAt: (c) => (c.y > P.kneeY ? 'thigh' : c.y > P.kneeY - 0.1 * H ? 'calf' : 'shin') }, rows));
  }
  // ---------------- feet / shoes (left), skirt
  S.push(...shoeTubes(spec, P));
  if (g.skirt) S.push(skirtTube(spec, P));
  return S;
}
