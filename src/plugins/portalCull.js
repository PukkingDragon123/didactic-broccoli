// Portal culling (performance, src/world/portalCull.js): the rooms whose walls hide most of the world, and their openings.
//   - the garage: from inside, the lane only through the shutter (while it's up), the side window and the back door
//     (once it opens); from the lane, the shop only through the same.
//   - Mikawa-ya: the shop's glass front and the frosted alley window, both ways (it used to be drawn whole, fixtures
//     and stock, from anywhere on the lane).
//   - the riverside, from the lane: below the embankment's top, only through the underpass (both mouths); trees and
//     roofs taller than it are never culled, and nothing is culled from the riverside itself.
// Debug: window.dbg.portal (stats, off(), on()); `?noportal` in the URL leaves it out (before / after perf runs).
import * as THREE from 'three';
import { PortalCull, quadX, quadZ } from '../world/portalCull.js';
import { GARAGE } from '../world/Garage.js';
import { MK } from '../world/CornerShop.js';
import { R } from '../world/River.js';

const box = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));

export function install(game) {
  const g = game;
  if (!g.renderer?.renderer || !g.scene || /[?&]noportal\b/.test(location.search)) return;
  const pc = g.portalCull = new PortalCull(g);
  const G = GARAGE, gar = g.garage;

  // ---- the garage (walls 0.2 m outside its floor plan; the shutter at maxZ + 0.05, the window in the left wall)
  if (gar) {
    pc.room({
      id: 'garage',
      inner: box(G.minX + 0.02, -0.05, G.minZ + 0.02, G.maxX - 0.02, G.height - 0.02, G.maxZ - 0.02),
      outer: box(G.minX - 0.3, -0.6, G.minZ - 0.3, G.maxX + 0.3, G.height + 0.4, G.maxZ + 0.3),
      portals: [
        { quads: [quadZ(G.maxZ, -3.05, 3.05, -0.05, G.shutterY + 0.05)], when: () => (gar.shutterOpen ?? 1) > 0.005 },
        { quads: [quadX(G.minX, gar.window?.z0 ?? 1.05, gar.window?.z1 ?? 2.65, gar.window?.y0 ?? 1.75, gar.window?.y1 ?? 2.6)] },
        { quads: [quadZ(G.minZ, -G.doorHalf - 0.05, G.doorHalf + 0.05, -0.05, G.doorH + 0.05)], when: () => !!(gar.door && (gar.door.open > 0.001 || gar.door.wantOpen)) },
      ],
    });
  }

  // ---- Mikawa-ya (the ground-floor shop: x0..x1 outside, the inner faces at XI0 / XI1 / ZI1; the glass front at z0)
  if (g.garage?.town?.cornerShop) {
    pc.room({
      id: 'mikawaya',
      inner: box(MK.XI0, -0.05, MK.z0 + 0.02, MK.XI1, MK.H1 - 0.02, MK.ZI1),
      outer: box(MK.x0 - 0.1, -0.6, MK.z0 - 0.35, MK.x1 + 0.1, MK.H1 + 0.3, MK.z1 + 0.1),
      portals: [
        { quads: [quadZ(MK.z0, MK.x0, MK.x1, -0.05, MK.H1)] }, // the shop front: display windows, the door, the transom
        { quads: [quadX(MK.x1, 17.95, 18.85, 1.55, 2.25)] }, // the frosted window on the alley side
      ],
    });
  }

  // ---- the riverside, seen from the lane: what lies below the embankment top, west of it, only through the underpass
  // (the embankment's retaining walls run z -48..68 on both faces, src/world/Town.js buildUnderpasses / River.js)
  pc.room({
    id: 'riverside', way: 'in',
    inner: box(-500, -40, -48, R.XK, R.YE, 68),
    // (the underpass runs from its lane mouth at x = -26, src/world/Town.js XT, to the riverside face at R.XK)
    portals: [{ quads: [quadX(-26, R.TZ0 - 0.05, R.TZ1 + 0.05, -0.5, R.YE), quadX(R.XK, R.TZ0 - 0.05, R.TZ1 + 0.05, -0.5, R.YE)] }],
    eye: (p) => p.x > R.XK && p.y < R.YE - 0.25 && p.z > -40 && p.z < 60,
  });

  pc.install();
  const api = { stats: () => ({ ...pc.stats }), off: () => { pc.enabled = false; return false; }, on: () => { pc.enabled = true; return true; }, pc };
  let tries = 0;
  const attach = () => { if (window.dbg) { window.dbg.portal = api; return; } if (++tries < 60) setTimeout(attach, 500); };
  attach();
}
