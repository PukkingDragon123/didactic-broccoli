// Crosshair raycasting, contextual hints and click / hold dispatch. Hover feedback is the crosshair and its hint text
// only: nothing in the world is ever outlined, rimmed or made to glow.
import * as THREE from 'three';

/** 'LMB' / 'Hold LMB' / 'RMB' become short key caps (no icons in the UI), or a tap hint on touch screens. */
function keyHTML(key) {
  if (!key) return '';
  const touch = document.body.classList.contains('touchmode');
  const m = /^(Hold )?(LMB|RMB)$/.exec(key);
  if (m) {
    if (touch) return `<span class="k">${m[1] ? 'Hold' : 'Tap'}${m[2] === 'RMB' ? ' 2' : ''}</span>`;
    return `<span class="k">${m[1] ? 'Hold ' : ''}${m[2] === 'LMB' ? 'Click' : 'R-Click'}</span>`;
  }
  return `<span class="k">${key}</span>`;
}

export class Interaction {
  constructor(game) {
    this.game = game;
    this.ray = new THREE.Raycaster();
    this.ray.far = 2.3;
    this.targets = []; // registered root objects
    this.hover = null; // {obj, handler, hit}
    this.holding = null; // {handler, obj}
    this.hintEl = document.getElementById('hint');
    this.crossEl = document.getElementById('crosshair');
    this.lastHint = '';
    this.enabled = true;
    this.showHints = true;
    this._center = new THREE.Vector2(0, 0);
    this.blockers = []; // meshes that block the ray (walls etc.)
    this.hintUses = {};
  }

  /** handler: { hint(held, hit) -> {key,text,sub}|null, use(held, hit), hold?:{start, update(dt), end}, alt?(hit), reach? } */
  add(obj, handler) {
    obj.userData.handler = handler;
    this.targets.push(obj);
    return obj;
  }

  remove(obj) {
    const i = this.targets.indexOf(obj);
    if (i >= 0) this.targets.splice(i, 1);
    if (this.hover && this.hover.obj === obj) this.setHover(null);
  }

  findHandlerObj(o) {
    while (o) { if (o.userData.handler) return o; o = o.parent; }
    return null;
  }

  setHover(h) { this.hover = h; }

  setHint(hint) {
    const show = hint && this.showHints;
    const html = show ? `${keyHTML(hint.key)}<span class="t">${hint.text}</span>${hint.sub ? `<span class="sub">${hint.sub}</span>` : ''}` : '';
    if (html !== this.lastHint) {
      this.lastHint = html;
      if (html) this.hintEl.innerHTML = html;
      this.hintEl.classList.toggle('show', !!html);
    }
  }

  update(dt) {
    const g = this.game;
    const inp = g.input;
    if (!this.enabled || !inp.locked || g.pc?.active || g.uiOpen || g.held.reading) {
      this.pending = null;
      if (this.holding?.handler === g.drag?.holdHandler) { g.drag.end(true); this.holding = null; }
      this.setHover(null);
      this.setHint(null);
      this.crossEl.classList.remove('active');
      return;
    }
    // a carried tool doesn't count as "busy hands" for ordinary objects while a slot is free (they then use g.held.holding())
    const sel = g.held.item;
    const held = sel?.kind === 'tool' && g.held.canTake() ? null : sel;
    // continue an active hold even if the crosshair drifts slightly
    if (this.holding) {
      const h = this.holding;
      if (!inp.button(0) || h.handler.hold.done?.()) {
        h.handler.hold.end?.();
        this.holding = null;
      } else {
        h.handler.hold.update?.(dt);
        this.crossEl.classList.add('busy');
        const hint = h.handler.hint?.(held, h.hit);
        this.setHint(hint);
        return;
      }
    }
    this.crossEl.classList.remove('busy');
    // a press on something you can both use and grab (a loose capsule, a toy, the piggy bank): a click uses it,
    // holding on grabs it with the physics spring (src/game/Drag.js)
    if (this.pending) {
      const P = this.pending;
      P.t += dt;
      if (!inp.button(0)) { this.pending = null; this.fire(P.found, held); }
      else if (P.t > 0.2) {
        this.pending = null;
        const body = P.grab();
        if (body && g.drag?.start(body, P.found.hit.point, null)) this.holding = { handler: g.drag.holdHandler, obj: P.found.obj, hit: P.found.hit };
        else this.fire(P.found, held);
      } else { this.setHint(P.found.hint); return; }
    }

    this.ray.setFromCamera(this._center, g.camera);
    const hits = this.ray.intersectObjects(this.targets, true);
    let found = null;
    const blockDist = this.blockDistance();
    for (const hit of hits) {
      if (hit.distance > blockDist) break;
      const obj = this.findHandlerObj(hit.object);
      if (!obj || obj.userData.disabled) continue;
      const handler = obj.userData.handler;
      if (handler.reach && hit.distance > handler.reach) continue;
      const hint = handler.hint ? handler.hint(held, hit) : null;
      if (hint === null) continue;
      found = { obj, handler, hit, hint };
      break;
    }
    // fall back to the held item's own action (open capsule, place furniture, read the notebook...)
    if (!found && sel) {
      const hh = g.held.hint();
      this.setHover(null);
      this.setHint(hh);
      this.crossEl.classList.toggle('active', !!hh && hh.key !== 'R');
      if (inp.buttonDown(0)) g.held.primary();
      return;
    }
    // an empty hand and nothing to use: a slap (FPBody; never at the cat)
    if (!sel && inp.buttonDown(0) && (!found || !found.hint?.key) && !found?.obj?.userData?.catRig) g.fp?.slap?.();
    this.setHover(found);
    this.setHint(found?.hint || null);
    this.crossEl.classList.toggle('active', !!found);
    if (found && !held && inp.buttonDown(2) && found.handler.alt) found.handler.alt(found.hit);
    if (found && inp.buttonDown(0)) {
      const grab = !held && !found.handler.hold && g.drag && found.obj.userData.grabBody;
      if (grab && grab()) this.pending = { found, grab, t: 0 };
      else this.fire(found, held);
    }
  }

  /** Use the target (a click), starting its hold if it has one. */
  fire(found, held) {
    const res = found.handler.use?.(held, found.hit);
    if (found.handler.hold && res !== false && found.handler.hold.canStart?.() !== false) {
      found.handler.hold.start?.();
      this.holding = { handler: found.handler, obj: found.obj, hit: found.hit };
    }
  }

  blockDistance() {
    if (!this.blockers.length) return Infinity;
    const hits = this.ray.intersectObjects(this.blockers, false);
    return hits.length ? hits[0].distance + 0.01 : Infinity;
  }

  /** Cast from the crosshair against arbitrary objects (used by placement). */
  castAgainst(objects, far = 4) {
    this.ray.setFromCamera(this._center, this.game.camera);
    const prev = this.ray.far;
    this.ray.far = far;
    const hits = this.ray.intersectObjects(objects, true);
    this.ray.far = prev;
    return hits;
  }
}
