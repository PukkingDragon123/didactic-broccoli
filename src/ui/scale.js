// The UI scales with the viewport's height, against a 1080p reference: --ui-s = clamp(height / 1080, 0.8, 2.0) on <html>.
// Every layout size in the UI's CSS (src/ui/pixui.css, src/menu/menu.css...) is calc(Npx * var(--ui-s)), so it keeps the
// same proportion at 720p, 1080p and 1440p, and an ultrawide (same height) gets the same UI as its 16:9 sibling.
// Two things snap instead of scaling smoothly, because pixel art is only crisp on its grid:
//   --px  the size of one art texel (frames, plates, dials, switches): a whole number of px, 2 up to ~1200 px tall,
//         3 at 1440p, 4-5 at 4K. Every pixel-art piece is sized in calc(N * var(--px)).
//   text  the game's pixel fonts are crisp only at whole multiples of their grid (Alagard: 16 px), so each text size
//         snaps to the nearest step for the current scale:
//   --t0  16 px always (key numbers in slot corners)     --t1  body text   (16 at 1080p, 32 from about 1410 px tall)
//   --t2  titles, menu lines (32 at 1080p)               --t3  big titles (48 at 1080p)        --t4  64 at 1080p
//   --k1 / --k2 / --k3   one font pixel of t1 / t2 / t3 text (its hard ink outline is that thick)
//   installUIScale()   once, at boot; follows resizes
let done = false;
export function installUIScale() {
  if (done) return;
  done = true;
  const root = document.documentElement.style;
  const apply = () => {
    const H = innerHeight;
    const s = Math.max(0.8, Math.min(2, H / 1080));
    const step = (base, k = 1) => 16 * Math.max(1, Math.round((base / 16) * s * k));
    const t1 = step(16, 1.15), t2 = step(32), t3 = step(48), t4 = step(64); // (body text leans a little bigger, so 1440p reads comfortably)
    root.setProperty('--ui-s', s.toFixed(4));
    root.setProperty('--px', `${Math.max(2, Math.round(H / 480))}px`);
    root.setProperty('--t0', '16px');
    root.setProperty('--t1', `${t1}px`);
    root.setProperty('--t2', `${t2}px`);
    root.setProperty('--t3', `${t3}px`);
    root.setProperty('--t4', `${t4}px`);
    root.setProperty('--k1', `${t1 / 16}px`);
    root.setProperty('--k2', `${Math.max(1, Math.round(t2 / 16))}px`);
    root.setProperty('--k3', `${Math.max(2, Math.round(t3 / 16))}px`);
  };
  apply();
  addEventListener('resize', apply);
}
