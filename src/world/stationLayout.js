// The station forecourt past the east underpass (src/world/Station.js) and the roadworks that close it at first
// (src/world/Roadworks.js): the shared layout, in world metres. The lane's road leaves the underpass at x = 36 and runs
// on east to x = 64 (z 6.1 - 13.35); the forecourt lies north of it in front of Morio Station, the GACHA KAIKAN stands
// south of it. The models are authored in these coordinates (art/lowpix/world_arch/_src/station.py).
import * as THREE from 'three';

export const ST = {
  MOUTH: 36.0, // the underpass's far mouth
  ROAD: [6.1, 13.35], // the road (z)
  PLAZA: [13.35, 19.0], // in front of the station (z)
  END: 64.0, // the shophouse row closing the road (x)
  SIDE: [60.0, 64.0], // the side street south past the Kaikan (x), to z = -10
  WALL: 36.95, // the embankment's retaining wall face (x)
  STATION: { x0: 36.95, x1: 53.0, z0: 19.0, z1: 26.0, gate: [38.0, 41.6] }, // entrance opening (x)
  KAIKAN: { x0: 44.0, x1: 60.0, z0: -10.0, z1: 2.4, door: [52.0, 2.4] },
  YARD: { x0: 36.95, x1: 44.0, z0: 0.0, z1: 6.1 }, // the site yard (then a little car park)
  BARRIER: 43.6, // the roadworks' barrier line (x) while the road is closed (the station front stays reachable)
  TRENCH: { x0: 44.6, x1: 48.0, z0: 6.7, z1: 12.7 }, // (a strip of road left between it and the barrier line)
  KIOSK: { x0: 45.0, x1: 47.4, z0: 15.2, z1: 16.8 },
  SHED: { x0: 53.5, x1: 63.5, z0: 19.5, z1: 23.5 },
};

/** The Kaikan's front door (the mall's way in) and where you step back out. */
export const KAIKAN_DOOR = new THREE.Vector3(52.0, 0, 2.0);
export const KAIKAN_EXIT = { x: 52.0, z: 3.6, yaw: Math.PI };

/** Is (x, z) on the station side of the underpass (the forecourt, its road, the side street, the yard)? */
export function inStationArea(p) {
  const x = p.x, z = p.z;
  if (x < ST.MOUTH - 0.2 || x > ST.END + 0.5) return false;
  return z > -10.5 && z < 26.5;
}

/** Strictly walkable on the forecourt (clear of the buildings and the kiosk); `open`: the roadworks are gone. */
export function stationWalkable(p, open = true) {
  const x = p.x, z = p.z;
  if (x < ST.MOUTH || x > ST.END - 0.3) return false;
  if (!open && x > ST.BARRIER - 0.3) return false;
  const K = ST.KIOSK;
  if (x > K.x0 - 0.3 && x < K.x1 + 0.3 && z > K.z0 - 0.3 && z < K.z1 + 0.3) return false;
  if (z >= ST.ROAD[0] && z <= ST.PLAZA[1] - 0.3) return true; // the road and the forecourt
  if (z > ST.PLAZA[1] - 0.3 && z < ST.SHED.z0 && x > ST.STATION.x1 + 0.2) return true; // in front of the shed
  if (z > ST.STATION.z0 - 0.3 && z < 23 && x > ST.STATION.gate[0] + 0.3 && x < ST.STATION.gate[1] - 0.3) return true; // into the station
  if (z < ST.ROAD[0] && z > ST.KAIKAN.z1 + 0.3 && x > ST.KAIKAN.x0 && x < ST.SIDE[1] - 0.3) return true; // the Kaikan's pavement
  if (z <= ST.KAIKAN.z1 + 0.3 && z > ST.KAIKAN.z0 + 0.5 && x > ST.SIDE[0] + 0.3 && x < ST.SIDE[1] - 0.3) return true; // the side street
  return false;
}
