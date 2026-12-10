// Viewer module: the world animals (dogs, the cats, the crow, the pigeon) for look reviews.   viewer.html?module=/src/dev/animals.js
//   &set=turn (default: each animal front / side / three-quarter) | walk (motion frames) | face (close-ups) | scale (with a person)
//   &only=iggy,pochi,kuro,goma,shiro,chibi,ghost,cat,mikan,crow,pigeon,kohaku,showa,ogon,goldfish,medaka,catfish,koi_pond,aquarium     &yaw=0.6 (walk / face)     &t=0.4 (walk: seconds into the stride)
import * as THREE from 'three';
import { Dog } from '../animals/dog.js';
import { CatRig } from '../world/CatRig.js';
import { loadCrow, Crow } from '../animals/crow.js';
import { createHuman } from '../people/index.js';
import { makePigeon } from '../animals/pigeon.js';
import { fishDecorReady, fishModel } from '../animals/fishDecor.js';
import { PROPS } from '../world/props.js';

const tris = (o) => {
  let n = 0;
  o.traverse((m) => { if (m.isMesh && m.visible) n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
  return Math.round(n);
};
const dog = (k) => { const d = new Dog(k); d.pose = 'stand'; d.update(1 / 60); return { obj: d.root, step: (dt, s) => { d.speed = s; d.update(dt); }, head: () => d.b.head }; };
const still = (obj) => { const g = new THREE.Group(); g.add(obj); return { obj: g, step: () => {}, head: () => { const o = new THREE.Object3D(); g.add(o); return o; } }; };
const ANIMALS = {
  iggy: { name: 'Iggy (Boston terrier)', make: () => { const d = new Dog('iggy'); d.pose = 'stand'; d.update(1 / 60); return { obj: d.root, step: (dt, s) => { d.speed = s; d.update(dt); }, head: () => d.b.head } ; } },
  pochi: { name: 'Pochi (Shiba)', make: () => { const d = new Dog('pochi'); d.pose = 'stand'; d.update(1 / 60); return { obj: d.root, step: (dt, s) => { d.speed = s; d.update(dt); }, head: () => d.b.head }; } },
  kuro: { name: 'Kuro (black-and-tan Shiba)', make: () => dog('kuro') },
  goma: { name: 'Goma (sesame Shiba)', make: () => dog('goma') },
  shiro: { name: 'Shiro (white Kishu)', make: () => dog('shiro') },
  chibi: { name: 'Chibi (brown mutt, folded ears)', make: () => dog('chibi') },
  ghost: { name: "The ghost girl's dog (white mutt)", make: () => dog('ghost') },
  mikan: { name: 'Mikan (calico)', make: () => { const r = new CatRig({ coat: 'calico' }); r.setPose('walk'); r.update(1 / 60, 0); return { obj: r.root, step: (dt, s) => r.update(dt, s), head: () => r.b.head }; } },
  pigeon: { name: 'Feral pigeon', make: () => {
    const g = new THREE.Group(), m = makePigeon(); g.add(m); let t = 0;
    return { obj: g, step: (dt, s) => { t += dt; m.userData.anim(s ? { fly: 1, flap: t * 14 } : { peck: 0, bob: 0 }); }, head: () => { const o = new THREE.Object3D(); o.position.set(0, 0.198, 0.058); g.add(o); return o; } };
  } },
  cat: { name: 'The stray (tabby)', make: () => { const r = new CatRig({ coat: 'tabby' }); r.setPose('walk'); r.update(1 / 60, 0); return { obj: r.root, step: (dt, s) => r.update(dt, s), head: () => r.b.head }; } },
  kohaku: { name: 'Koi (kohaku)', make: () => still(fishModel('kohaku')) },
  showa: { name: 'Koi (showa)', make: () => still(fishModel('showa')) },
  ogon: { name: 'Koi (ogon)', make: () => still(fishModel('ogon')) },
  goldfish: { name: 'Goldfish (ryukin)', make: () => still(fishModel('goldfish')) },
  medaka: { name: 'Medaka (himedaka)', make: () => still(fishModel('medaka')) },
  catfish: { name: 'Corydoras catfish', make: () => still(fishModel('catfish')) },
  koi_pond: { name: 'Koi pond (museum decor)', make: () => still(PROPS.koi_pond.mesh()) },
  aquarium: { name: 'Aquarium (museum decor)', make: () => still(PROPS.aquarium.mesh()) },
  crow: { name: 'Jungle crow', make: () => { const c = new Crow(); c.update(1 / 60); return { obj: c.root, step: (dt, s) => { if (s && c.cur !== c.acts.fly) c.play('fly', 0); c.update(dt); }, head: () => c.head }; } },
};

/** Skinned bounds from the posed skeleton (the viewer frames the bounds). */
function tight(o) {
  o.updateMatrixWorld(true);
  o.traverse((m) => { if (m.isSkinnedMesh) { m.skeleton.update(); m.computeBoundingBox(); } });
}

export async function viewerEntries(params) {
  await fishDecorReady;
  await loadCrow();
  const set = params.get('set') || 'turn', only = (params.get('only') || 'iggy,pochi,cat,crow').split(',');
  const out = [];
  const label = (a, extra) => `${ANIMALS[a].name}<br><span class="r">${extra}</span>`;
  for (const a of only) {
    if (set === 'turn') {
      // (the viewer's camera sits 0.5 rad round to the animal's left: yaw 0.5 faces it)
      for (const [yaw, v] of [[0.5, 'front'], [0.5 + Math.PI / 2, 'side'], [0.5 + 0.8, 'three-quarter']]) {
        const A = ANIMALS[a].make();
        A.obj.rotation.y = yaw;
        A.step(1e-3, 0);
        tight(A.obj);
        out.push({ obj: A.obj, label: label(a, `${v} · ${tris(A.obj)} tris`) });
      }
    } else if (set === 'walk') {
      const A = ANIMALS[a].make(), t = +(params.get('t') || 0.9), sp = a === 'cat' || a === 'mikan' ? 0.45 : a === 'crow' || a === 'pigeon' ? 1 : 1.0;
      for (let k = 0; k < t * 60; k++) A.step(1 / 60, sp);
      A.obj.rotation.y = +(params.get('yaw') ?? 1.0);
      tight(A.obj);
      out.push({ obj: A.obj, label: label(a, `${a === 'crow' || a === 'pigeon' ? 'flight' : 'walk'} · ${tris(A.obj)} tris`) });
    } else if (set === 'face') {
      const A = ANIMALS[a].make();
      A.obj.rotation.y = +(params.get('yaw') ?? -0.25);
      A.step(1e-3, 0);
      A.obj.updateMatrixWorld(true);
      A.obj.traverse((m) => { if (m.isSkinnedMesh) m.skeleton.update(); });
      // frame the head only: every skinned mesh's bounds become a box round the head (the viewer frames the bounds)
      const h = A.head(), c = h.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, a === 'crow' || a === 'pigeon' ? 0 : 0.01, 0));
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(A.obj.quaternion).multiplyScalar(a === 'crow' ? 0.02 : a === 'pigeon' ? 0.0 : a === 'cat' || a === 'mikan' ? 0.03 : 0.05);
      c.add(fwd);
      const s = a === 'crow' ? 0.12 : a === 'pigeon' ? 0.075 : a === 'cat' || a === 'mikan' ? 0.13 : 0.17, drop = [];
      A.obj.traverse((m) => {
        if (m.isSkinnedMesh || (a === 'pigeon' && m.isMesh)) m.boundingBox = new THREE.Box3().setFromCenterAndSize(m.worldToLocal(c.clone()), new THREE.Vector3(s, s, s));
        else if (m.isMesh && m.material && m.material.visible === false) drop.push(m);
      });
      for (const m of drop) m.removeFromParent();
      out.push({ obj: A.obj, label: label(a, 'face') });
    } else if (set === 'scale') {
      const g = new THREE.Group();
      const h = createHuman({ preset: params.get('preset') || 'salaryman', seed: 3, lazy: false });
      h.update(1 / 60);
      h.root.position.set(0, 0, 0); h.root.rotation.y = 0.3;
      g.add(h.root);
      const i = ANIMALS.iggy.make(), p = ANIMALS.pochi.make();
      i.obj.position.set(0.55, 0, 0.25); i.obj.rotation.y = -0.3;
      p.obj.position.set(-0.6, 0, 0.3); p.obj.rotation.y = 0.5;
      g.add(i.obj, p.obj);
      tight(g);
      out.push({ obj: g, label: 'Scale: Iggy, Pochi and a person' });
      break;
    }
  }
  return out;
}
