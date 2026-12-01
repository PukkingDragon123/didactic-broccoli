// No paper UI (owner: "never ever have a paper UI"). Many panels around the game still name the old paper kit's CSS
// properties (--pp-grain-*, --pp-edge-*, tape, hanko, pencil lines...). They are defined here once as plain, modern
// values instead of painted paper: a flat card surface, no torn or zig-zag edges, no tape, pins, stamps or coffee rings,
// a thin accent rule for the old pencil underline, and small vector marks for the box / tick / cross. So every one of
// those panels turns into a clean card without each system having to change. (Paper that really is a thing in the 3D
// world is painted into its own textures elsewhere.)
//   installPaper()   once, at boot (src/plugins/paper.js)

const svg = (body, w = 12, h = 12) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body}</svg>`)}")`;
const flat = (c) => `linear-gradient(${c}, ${c})`;

let done = false;
export function installPaper() {
  if (done) return;
  done = true;
  const r = document.documentElement.style;
  const set = (k, v) => r.setProperty(k, v);
  // ink
  set('--pp-ink', '#1d181b'); set('--pp-ink2', '#6b6166'); set('--pp-red', '#c9573a'); set('--pp-blue', '#3d6a9e');
  set('--pp-shadow', 'drop-shadow(0 10px 18px rgba(0, 0, 0, .32))');
  // surfaces: one quiet card colour (a cooler one for the old receipt stock)
  const card = flat('#eeeae4'), cool = flat('#f2f1ee');
  for (const k of ['cream', 'note', 'kraft', 'pink', 'manila', 'graph', 'bag']) set(`--pp-grain-${k}`, card);
  set('--pp-grain-receipt', cool);
  // no edges: torn, zig-zag, dog-eared, spiral and airmail rims all go
  for (const k of ['cream', 'note', 'receipt', 'kraft', 'pink', 'manila', 'bag']) set(`--pp-edge-${k}`, 'none');
  for (const k of ['receipt', 'pink']) set(`--pp-zig-${k}`, 'none');
  for (const k of ['cream', 'receipt', 'note']) set(`--pp-dog-${k}`, 'none');
  for (const k of ['--pp-edge-spiral', '--pp-edge-spiral-note', '--pp-airmail', '--pp-ring']) set(k, 'none');
  // no stationery: tape, clips, staples, pins, stamps, coffee rings
  for (const k of ['tape', 'clip', 'staple', 'pin', 'pin-blue', 'pin-yellow', 'coffee', 'hanko', 'hanko-sumi', 'hanko-mi', 'hanko-en', 'hanko-in']) set(`--pp-${k}`, 'none');
  // the pencil underline becomes a thin accent rule at the bottom of its 6 px band; the scribble a plain strike
  set('--pp-pencil', 'linear-gradient(to bottom, transparent 4px, #c9573a 4px)');
  set('--pp-pencil-red', 'linear-gradient(to bottom, transparent 4px, #c9573a 4px)');
  set('--pp-pencil-blue', 'linear-gradient(to bottom, transparent 4px, #3d6a9e 4px)');
  set('--pp-scribble', 'linear-gradient(to bottom, transparent 3px, #1d181b 3px 5px, transparent 5px)');
  // marks: a rounded box, a tick, a cross (thin vector strokes)
  set('--pp-box', svg("<rect x='1.5' y='1.5' width='9' height='9' rx='2' fill='none' stroke='%231d181b' stroke-opacity='.55'/>".replace('%23', '#')));
  set('--pp-tick', svg("<rect x='1.5' y='1.5' width='9' height='9' rx='2' fill='#f2b45c'/><path d='M3.6 6.2l1.6 1.6 3.4-3.6' fill='none' stroke='#1d181b' stroke-width='1.3' stroke-linecap='round' stroke-linejoin='round'/>"));
  set('--pp-x', svg("<path d='M3 3l6 6M9 3l-6 6' stroke='#1d181b' stroke-opacity='.7' stroke-width='1.3' stroke-linecap='round'/>"));
}
