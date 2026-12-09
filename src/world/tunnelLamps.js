// The bulkhead lamps in the two railway underpasses (mirrored: x = +-), lit day and night as real ones are: the lamp
// models (placed by src/plugins/setDressing.js, glass globes made to glow by src/plugins/underpassLight.js) and the
// light they give, baked into the tunnel shader (src/world/tunnelDark.js: no light objects).
import * as THREE from 'three';

const LAMPS = [ // [|x|, model y (its foot), wall z, ry (facing out from that wall)]
  [27.3, 1.85, 12.53, Math.PI], // the north wall over the walkway, by the mouth
  [29.2, 1.95, 6.67, 0], // the south wall, by the meter box
  [32.8, 1.85, 12.53, Math.PI], // the north wall, deep in
];
const SIDES = [-1, 1];
const WARM = 0xffc27a; // (an old incandescent globe, about 2800 K)

/** The lamp models: [id, x, y, z, ry] each. */
export const TUNNEL_LAMP_MODELS = SIDES.flatMap((sx) => LAMPS.map(([x, y, z, ry]) => ['dc_wall_lamp', sx * x, y, z, ry]));

/** The baked lights for installTunnelDarkness: each a soft point (s: its radius, m) 0.4 m out from the globe. */
export function tunnelLampLights(k = 2.8) {
  const c = new THREE.Color(WARM).multiplyScalar(k);
  return SIDES.flatMap((sx) => LAMPS.map(([x, y, z, ry]) => ({ p: [sx * x, y + 0.17, z + (ry ? -0.4 : 0.4)], c, r: 7, s: 0.6 })));
}
/** Their light bounced round the brick (linear irradiance), deep in where the daylight has gone. */
export const tunnelLampBounce = (k = 0.2) => new THREE.Color(WARM).multiplyScalar(k);
