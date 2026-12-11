// The shared light patch for every built-in lit material (standard, physical, lambert, phong), installed at import time
// (src/core/renderer.js imports it) before anything is compiled. Three parts:
//
// 1. No sun inside Mikawa-ya. The sun's shadow map only covers the garage (src/world/Garage.js), so anything that is not
//    shadowed by it gets the full low sun, even indoors. The shop's own surfaces use "indoor" material variants
//    (Town.indoor) that drop the sun, but everything else in there (the old man, the people who come in, the stock you
//    pick up, your own hands) kept a regular material and washed out to white in daylight. This scales the directional
//    lights by a factor of world position: 0 inside the shop, 1 everywhere else, with a short soft edge. Hemisphere
//    light, the environment probe and point lights (the shop's lamp) are untouched, so whatever is inside is lit like
//    the room around it.
// 2. Shadows: where the sun / moon is shadowed, only a small cool share of it still gets through (SHADOW_TINT: the
//    light the sunlit street and walls bounce into the shade, which nothing else in the game carries outdoors); the
//    sky's own light there comes from the hemisphere fill and the sky environment (src/gfx/skyEnv.js). The shadow
//    fades out over the last few percent of the sun's shadow box (it follows you: src/game/Lighting.js), so its far
//    edge never draws a line across the street. The off-map interiors and Town.indoor materials switch the directional
//    lights off entirely, so they never see it.
// 3. (A soft toon ramp on direct light, TOON: off for the natural look, 0; kept for a stylised scene.)
// 4. A smoother soft-shadow kernel for every shadow map: three's PCF takes 5 rotated taps, which reads as dither noise
//    across a wide penumbra; lit materials take the preset's count (GI.ggShadowTaps, QUALITY.shadowTaps, up to 16).
//
// Not used for the off-map interiors' own fake lamp (src/places: bedroom, Ramen Yamada; src/growth): their rooms are lit
// by a term in their own materials (places.mat), which people and hands don't have, so without the sun they would go dark.
import * as THREE from 'three';

let installed = false;

// light that still reaches into the sun's shadow (fraction of the sun's colour, per channel: the street's bounce, cool)
export const SHADOW_TINT = [0.07, 0.075, 0.095]; // (was a bright lilac 0.34 / 0.47 for the picture-book look)
// how strongly N.L is pulled toward the steps (0 = smooth Lambert, 1 = hard cel)
export const TOON = 0; // (natural light: smooth Lambert)
const f = (v) => v.toFixed(3);

export function installSunMask() {
  if (installed) return;
  const C = THREE.ShaderChunk;
  const LINE = 'getDirectionalLightInfo( directionalLight, directLight );';
  const DOTNL = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );';
  const SHADOW = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap\[ i \][^;]*\)) : 1\.0;/;
  if (!C.lights_pars_begin || !C.lights_fragment_begin?.includes(LINE)) return;
  installed = true;
  // (the tint follows the sky: a uniform on every lit material that has the room light patch, GG_GI; src/gfx/giShader.js)
  C.lights_pars_begin += `
#ifdef GG_GI
uniform vec3 ggShadowTint;
#define GG_SHADOW_TINT ggShadowTint
#else
#define GG_SHADOW_TINT vec3( ${SHADOW_TINT.map(f).join(', ')} )
#endif
float indoorSun( vec3 p ) {
  // Mikawa-ya's shop floor (src/world/CornerShop.js MK: inside the walls, up to the ceiling)
  vec3 a = smoothstep( vec3( -15.2, -1.0, 15.18 ), vec3( -15.0, -0.8, 15.38 ), p ) * ( 1.0 - smoothstep( vec3( -9.85, 2.9, 19.5 ), vec3( -9.65, 3.1, 19.7 ), p ) );
  return 1.0 - a.x * a.y * a.z;
}
// soft cel ramp: unlit / half / full, with soft edges, mixed with the smooth term
float toonNL( float x ) {
  float s = 0.5 * smoothstep( 0.0, 0.07, x ) + 0.5 * smoothstep( 0.36, 0.5, x );
  return mix( x, s, ${f(TOON)} );
}
`;
  let begin = C.lights_fragment_begin.replace(LINE, `${LINE}\n\t\tdirectLight.color *= indoorSunK;`);
  if (SHADOW.test(begin)) begin = begin.replace(SHADOW, `directLight.color *= mix( GG_SHADOW_TINT, vec3( 1.0 ), ( directLight.visible && receiveShadow ) ? ggEdgeFade( $1, vDirectionalShadowCoord[ i ] ) : 1.0 );`);
  C.lights_fragment_begin = `float indoorSunK = 1.0;
#if NUM_DIR_LIGHTS > 0
indoorSunK = indoorSun( cameraPosition - vViewPosition * mat3( viewMatrix ) );
#endif
${begin}`;
  const TOONED = 'float dotNL = toonNL( saturate( dot( geometryNormal, directLight.direction ) ) );';
  if (TOON > 0) for (const k of ['lights_physical_pars_fragment', 'lights_lambert_pars_fragment', 'lights_phong_pars_fragment']) {
    if (C[k]?.includes(DOTNL)) C[k] = C[k].replace(DOTNL, TOONED);
  }
  softKernel(C);
}

// the shadow box's edge: the shadow fades out over its last 6% (the sun's box follows you; past it, the sun is unshadowed)
const EDGE = `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
float ggEdgeFade( float s, vec4 sc ) {
	vec2 p = sc.xy / sc.w;
	float e = min( min( p.x, 1.0 - p.x ), min( p.y, 1.0 - p.y ) );
	return mix( 1.0, s, smoothstep( 0.0, 0.06, e ) );
}
#endif
`;

// three's 5-tap PCF (sampler2DShadow, Vogel disc rotated per pixel) as a loop over the preset's tap count. The four
// outermost taps go first: where they agree (fully lit or fully in shadow, most of the frame) the rest are skipped, so
// only the penumbra pays for the wider kernel.
const PCF5 = /shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5, phi \) \* radius, shadowCoord\.z \) \) \+[\s\S]*?\) \* 0\.2;/;
function softKernel(C) {
  const k = 'shadowmap_pars_fragment';
  if (!C[k] || !PCF5.test(C[k])) return;
  C[k] = `
#ifdef GG_GI
uniform int ggShadowTaps;
#define GG_TAPS ggShadowTaps
#else
#define GG_TAPS 5
#endif
` + C[k].replace(PCF5, `shadow = 0.0;
				int ggN = clamp( GG_TAPS, 1, 16 );
				int ggK = min( 4, ggN );
				for ( int ggI = 0; ggI < 4; ggI ++ ) {
					if ( ggI >= ggK ) break;
					shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( ggN - 1 - ggI, ggN, phi ) * radius, shadowCoord.z ) );
				}
				if ( ggN > ggK && shadow > 0.001 && shadow < float( ggK ) - 0.001 ) {
					for ( int ggI = 0; ggI < 12; ggI ++ ) {
						if ( ggI >= ggN - ggK ) break;
						shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( ggI, ggN, phi ) * radius, shadowCoord.z ) );
					}
					shadow /= float( ggN );
				} else {
					shadow /= float( ggK );
				}`) + EDGE;
}

installSunMask();
