// The Glass Slipper's floor plan, shared by the set (src/dressing/salon.js), its rooms (src/dressing/rooms.js) and the
// stage (src/dressing/stage.js): one long hall of five bays side by side along x, each as wide as the old salon, the
// back wall (z0) behind them, partition walls between bays from the back wall out to zP, and an open aisle in front of
// them (zP to the windows at z1) where the camera travels from bay to bay and where you walk.
// x across (the hall runs along +x), z from the back wall to the windows, y up.
export const ROOM = { x0: -2.7, x1: 2.7, z0: -2.4, z1: 3.0, h: 2.65, dado: 0.9 };
export const BAY_W = ROOM.x1 - ROOM.x0;
export const BAYS = ['hair', 'chair', 'hats', 'clothes', 'build'];
export const BAY_X = Object.fromEntries(BAYS.map((id, i) => [id, (i - 1) * BAY_W]));
export const HALL = { x0: BAY_X.hair - BAY_W / 2, x1: BAY_X.build + BAY_W / 2, zP: 0.15, part: 0.14, lane: 0.85 };
/** Which bay a point along the hall is in. */
export const bayAt = (x) => BAYS[Math.max(0, Math.min(BAYS.length - 1, Math.round((x - BAY_X.hair) / BAY_W)))];
