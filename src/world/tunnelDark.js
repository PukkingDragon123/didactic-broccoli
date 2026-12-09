// Inside the two railway underpasses (ガード下) at the ends of the lane: daylight dies away a few metres past each
// mouth, and the tunnel lives on its own bulkhead lamps (src/world/tunnelLamps.js, src/plugins/underpassLight.js).
//
// The sun's shadow map only covers the garage and the sky light has no occlusion, so without help the underpasses
// would be lit like the street. Instead the *daylight* reaching a fragment (the sun and the other directional lights,
// the sky / ambient / probe / environment light) is scaled by a factor that depends on the fragment's world position:
// 1 everywhere except inside the two underpass volumes, where it falls off exponentially with the depth past the
// nearer portal down to a small fill (the light bounced in off the street, so the walls, conduit and posters still
// read by day; the falloff itself reaches exactly 0 a few metres in). The point lights (shop lamps, torches...) and
// emissive surfaces are left alone, and the tunnel's own lamps are baked in as inverse-square diffuse light from fixed
// points plus a little of their light bounced round the walls where the daylight has gone (no extra lights, no shader
// recompiles, the same on every quality preset and at any hour). Fog is weakened inside as well, so
// the middle reads as a dim tunnel instead of a hazy grey card. Unlit materials (basic, sprites, points, lines) just
// take the darkness (down to the fill) on their final colour.
//
// Implementation: small patches of shared chunks, installed when this module is imported (before anything is
// compiled), no-ops outside the volumes: fog_pars_vertex / fog_vertex (the world position), fog_pars_fragment (the
// functions), lights_fragment_begin (the direct daylight scaled), lights_fragment_end (the indirect daylight scaled,
// the lamps added) and fog_fragment (unlit materials, the fog). Every built-in material includes the fog chunks; the
// lit ones (lambert, phong, standard, physical, toon) the light chunks. Custom ShaderMaterials (sky, light pools) are
// untouched.
import * as THREE from 'three';

let installed = false;

/**
 * Install the patch once. v: { x0 (|x| where the dark starts), x1 (|x| where the volume ends), z0, z1, y1 (volume top),
 * k (falloff per metre), d0, d1 (the falloff reaches exactly 0 between these depths), fog (fog strength left in total
 * darkness, 0..1), xw / xe (optional: |x| of the far opening of the west / east underpass when that end is open, so the
 * light falls off from both mouths), fill (daylight left deep inside, 0..1), lamps (optional: [{ p: [x, y, z], c:
 * THREE.Color (linear, times the intensity in candela), r (range, m), s (the source's radius, m: no hot spot on the
 * wall right behind it) }], the baked bulkhead lamps), lx0, lx1 (|x| range the lamps are evaluated in), bounce (optional:
 * THREE.Color, linear irradiance: the lamps' light bounced round the tunnel, filling in where the daylight has gone) }.
 */
export function installTunnelDarkness(v) {
  if (installed) return;
  const C = THREE.ShaderChunk;
  if (!C.fog_vertex || !C.fog_fragment || !C.fog_pars_vertex || !C.fog_pars_fragment) return;
  if (!C.fog_fragment.includes('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );')) return;
  installed = true;
  const f = (n) => (+n).toFixed(4), fill = v.fill ?? 0, lamps = v.lamps || [], bounce = v.bounce ? [v.bounce.r, v.bounce.g, v.bounce.b] : [0, 0, 0];
  const inVol = (p, xa, xb) => `abs( ${p}.x ) < ${f(xa)} || abs( ${p}.x ) > ${f(xb)} || ${p}.y > ${f(v.y1)} || ${p}.z < ${f(v.z0)} || ${p}.z > ${f(v.z1)}`;
  C.fog_pars_vertex = `varying vec3 vTunW;\n${C.fog_pars_vertex}`;
  // world position from the view-space position (works for meshes, instances, skinning, sprites and points alike;
  // the view matrix is rigid)
  C.fog_vertex = `vTunW = transpose( mat3( viewMatrix ) ) * ( mvPosition.xyz - viewMatrix[ 3 ].xyz );\n${C.fog_vertex}`;
  C.fog_pars_fragment = `varying vec3 vTunW;
float tunnelDark( vec3 p ) {
  if ( ${inVol('p', v.x0, v.x1)} ) return 1.0;
  float ax = abs( p.x ), d = ax - ${f(v.x0)};
${v.xw ? `  if ( p.x < 0.0 ) d = max( 0.0, min( d, ${f(v.xw)} - ax ) );
` : ''}${v.xe ? `  if ( p.x > 0.0 ) d = max( 0.0, min( d, ${f(v.xe)} - ax ) );
` : ''}  return exp( - ${f(v.k)} * d ) * ( 1.0 - smoothstep( ${f(v.d0)}, ${f(v.d1)}, d ) );
}
// the bulkhead lamps: diffuse irradiance at a view-space point and normal (pv, nv), world point pw
vec3 tunnelLamps( vec3 pv, vec3 nv, vec3 pw ) {
  vec3 e = vec3( 0.0 );
${lamps.length ? `  if ( ${inVol('pw', v.lx0 ?? v.x0, v.lx1 ?? v.x1)} ) return e;
  vec3 l; float d2, w;
${lamps.map((L) => `  l = ( viewMatrix * vec4( ${L.p.map(f).join(', ')}, 1.0 ) ).xyz - pv; d2 = dot( l, l ); w = clamp( 1.0 - d2 * ${f(1 / (L.r * L.r))}, 0.0, 1.0 );
  e += vec3( ${[L.c.r, L.c.g, L.c.b].map(f).join(', ')} ) * ( max( dot( nv, l ), 0.0 ) * inversesqrt( max( d2, 1e-4 ) ) / ( d2 + ${f((L.s ?? 0.2) ** 2)} ) * w * w );`).join('\n')}
` : ''}  return e;
}
${C.fog_pars_fragment}`;
  // the direct daylight (the sun and directional lights come after the point and spot lights): scaled
  const SUN = '#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )', RECT = '#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )';
  const B = C.lights_fragment_begin;
  if (B?.includes(SUN) && B.includes(RECT) && B.indexOf(SUN) < B.indexOf(RECT) && C.lights_fragment_end) {
    C.lights_fragment_begin = B.replace(SUN, `#if defined( RE_Direct )
vec3 tunDD = reflectedLight.directDiffuse, tunDS = reflectedLight.directSpecular;
#endif
${SUN}`).replace(RECT, `#if defined( RE_Direct )
{ float tunL = tunnelDark( vTunW ); reflectedLight.directDiffuse = tunDD + ( reflectedLight.directDiffuse - tunDD ) * tunL; reflectedLight.directSpecular = tunDS + ( reflectedLight.directSpecular - tunDS ) * tunL; }
#endif
${RECT}`);
    // the indirect daylight scaled, the lamps added (as light falling on the surface: they take its colour)
    C.lights_fragment_end = `#define TUN_LIT
#if defined( RE_IndirectDiffuse )
{ float tunD = tunnelDark( vTunW ), tunF = max( ${f(fill)}, tunD ); irradiance *= tunF; iblIrradiance *= tunF; irradiance += tunnelLamps( geometryPosition, geometryNormal, vTunW ) + vec3( ${bounce.map(f).join(', ')} ) * ( 1.0 - tunD ); }
#endif
#if defined( RE_IndirectSpecular )
{ float tunF = max( ${f(fill)}, tunnelDark( vTunW ) ); radiance *= tunF; clearcoatRadiance *= tunF; }
#endif
${C.lights_fragment_end}`;
  }
  C.fog_fragment = `float tunK = tunnelDark( vTunW );
#ifndef TUN_LIT
gl_FragColor.rgb *= max( tunK, ${f(fill)} );
#endif
${C.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor * mix( ${f(v.fog)}, 1.0, tunK ) );`)}`;
}
