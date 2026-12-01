// The UI scales with the viewport's height, against a 1080p reference: --ui-s = clamp(height / 1080, 0.8, 2.0) on <html>.
// Every size in the UI's CSS (src/ui/modern.css, src/menu/menu.css...) is calc(Npx * var(--ui-s)), so it keeps the same
// proportion at 720p, 1080p and 1440p, and an ultrawide (same height) gets the same UI as its 16:9 sibling.
// Text is the one exception: the game's pixel fonts are only crisp on their grid (Alagard: whole multiples of 16 px), so
// each text size snaps to the nearest step of that grid for the current scale:
//   --t0  16 px always (key numbers in slot corners)     --t1  body text   (16 at 1080p, 32 from about 1300 px tall)
//   --t2  titles, menu lines (32 at 1080p)               --t3  big titles (48 at 1080p)        --t4  64 at 1080p
//   installUIScale()   once, at boot; follows resizes
let done = false;
export function installUIScale() {
  if (done) return;
  done = true;
  const root = document.documentElement.style;
  const apply = () => {
    const s = Math.max(0.8, Math.min(2, innerHeight / 1080));
    const snap = (base, k = 1) => `${16 * Math.max(1, Math.round((base / 16) * s * k))}px`;
    root.setProperty('--ui-s', s.toFixed(4));
    root.setProperty('--t0', '16px');
    root.setProperty('--t1', snap(16, 1.15)); // (body text leans a little bigger, so 1440p reads comfortably)
    root.setProperty('--t2', snap(32));
    root.setProperty('--t3', snap(48));
    root.setProperty('--t4', snap(64));
  };
  apply();
  addEventListener('resize', apply);
}
