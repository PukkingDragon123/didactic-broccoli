# Gacha Garage: project rules

First-person gacha-shop sim (Three.js + Vite). Shōwa-era Japanese back lane, voxel / low-poly 3D, pixel-art 2D.

## Look and feel (the owner's explicit rules)
- **Never use a white hover highlight / rim / outline glow** on interactables or anything else. Hover feedback is the
  crosshair hint text only.
- **Never use the gacha capsule as a generic button / menu icon** (Continue, New Game…). No itch.io "follow"
  call-to-action in the menu. **Title menu (owner, latest):** every option in ONE column; no Settings or Wardrobe
  items in it (settings live in the pause menu); clicking your character opens the dressing room.
- **All particles are 2D pixel-art sprites** (hand-pixelled frames, nearest filtering, stepped animation). No soft
  round glows, no smooth gradients, no additive blobs.
- 2D art is pixel art: no text effects (glows, gradients, bevels), no "AI-looking" slick posters, no circles-and-
  sparkles filler. **Fonts (owner, latest): NEVER low-res text anywhere** (no chunky blown-up glyphs, no blurry mush).
  Alagard = menus, HUD, dialogue, subtitles AND every big text in the world: shop signs, sign names, poster headlines,
  and big call-outs. **The game title logo and the gacha series / banner titles (incl. the 3D extruded titles) use
  Handjet** (owner, latest; OFL, Google Fonts, high-res blocky "real font" look, wght 800 / ELSH 1) in strongly
  saturated colours. PixelSans (SpicyGame Studios, CC0,
  src/assets/fonts/PixelSans.ttf; replaced Pixelify Sans, Jersey 20 and GG Display, which read as "AI slop") = small
  print only (labels, price tags, receipts, slip and notice body text, card legends), only where it lands crisp at
  native size or 2x on a texture dense enough that its pixels stay fine. DotGothic16 only for kana / kanji. All drawn
  pixel-snapped at native size or clean integer multiples; no smooth / vector / print fonts anywhere.
  No smooth / vector / print fonts anywhere.
- The pixel-art kit (public/img/pixelkit via src/ui/pixelkit.js; built by tools/pixelkit/build.py, hand-pixelled or
  pixelised Blender renders to the docs/ref/pixel refs) is the standard for coins, notes, banks, tickets, receipts,
  stamp cards and capsules in the UI and on posters / cards: use it, never redraw them.
- **UI (owner, latest; overrides older UI rules):** detailed, polished PIXEL-ART UI everywhere; never a simple modern /
  flat / non-pixel UI. All UI text in pixel fonts (Alagard first). Built on the earlier physical pixel-art UI (enamel
  signs, tin boxes, wooden drawers, dials with depth, tilt, press and swing, hard pixel shadows), but never paper panels.
  The HUD stays minimal (floating pixel text, small); every screen fits the window at any resolution and aspect
  (src/ui/scale.js); item icons are spinning 3D renders of the real model inside pixel-art frames.
  **Never the 2D gacha capsule icon anywhere in the UI.**
  **Never a "block" UI of plain boxes with text** (owner, latest): every panel, button, list, card, tooltip and HUD
  piece is a super-polished, detailed pixel-art object (enamel plate, tin, ticket, drawer, tag, dial, a 3D model or an
  object-shaped frame) with real depth, ornament and hand-pixelled detail. **Super creative, goofy and fun** (owner,
  latest): playful, surprising, physical UI with bounce, wobble, squash, springy pops and silly object ideas (fun
  comes from the objects and their motion, not from jokey text, which stays natural). **Icons are cool, detailed
  Blender 3D models** (rendered or live, spinning), not flat 2D pixel sprites. **Few text boxes** (owner, latest):
  text is floating pixel-font text with a hard ink outline over the scene wherever possible; a framed text box only
  where there is no other way.
- **Lighting (owner, latest; overrides the old "bright clean look" note):** super realistic, beautiful lighting
  everywhere, indoors and out, at every time of day: bounce light / GI, AO, soft contact shadows, real lamp and window
  sources, a sky and sun that change through the day, a real night. Interiors stay well exposed and inviting (fix with
  exposure and fill, never by turning GI off); no soft glow blobs.
- **JoJo effects (owner, latest):** must look like the anime, not a filter: crisp hand-pixelled menacing kana with
  weight and motion, bold colour-shifted freeze frames with hard ink lines and speed lines; never dithered mush.
  **Keep them light** (owner, latest): short, small and occasional; a few kana, a quick accent, the scene stays
  visible. No long full-screen takeovers, no screen-filling kana swarms.
- Props have real physics: things you can pick up can be dragged and dropped (and thrown) with physics; everyday
  actions (chores, wiping, cleaning, stocking) have proper first-person animations.
- **Max detail and physics everywhere (owner, latest):** absolutely max detail across the whole map and every
  interior, and physics-based stuff all over: small props (stock, cans, bottles, boxes, litter, pots, bins, cones,
  bikes, signs on stands) are real physics bodies you can push, knock over, pick up and throw, within the perf budget.
  Mikawa-ya (the corner / convenience store) gets a big remake to that standard.
- 3D art uses the owner's lowpix technique (docs/ART.md, last Update): properly proportioned models with detailed,
  realistic hand-painted pixel-art textures, built as lowpix specs (art/lowpix/) or converted from CC0 / CC BY Poly
  Haven and Sketchfab models. **No voxel assets at all, ever** (owner, latest); any left are bugs to replace. Never chibi, never stuck-together primitives, never cartoon.
  First-person arms are blocky but connected and flexible.
- **Toy look = faceted low-poly, hand-painted** (owner-approved): flat-shaded chunky planes, still clearly low poly:
  simple figures ~1000–1200 tris, detailed figures (fingers, beaks, props, mechanisms) ~1500–1700, secrets ≤1900
  (the owner's higher-resolution pass; never decimate away a detail that reads at shelf distance), one 2048 px brush-stroke atlas (no normal map), facet-edge rims, painted wear, brushwork faces. Built with the
  lib facet mode (art/blender/toys/FACET.md); every series uses it.
- **Toys are modelled in Blender** (`tools/blender.sh script.py`, headless bpy): real subdivision / poly modelling
  with edge loops and creases, a detailed high-poly sculpt baked (normal, AO, colour) onto a clean low-poly game
  mesh, rigged clips for gimmicks, exported as glb. Never toys built from code primitives (balls, tubes, boxes).
  Each series has a strong original idea with a twist (transformations, costumes, playsets, dark-cute, mythic) and
  real gimmicks (press to animate, transform, keychain version, playset parts), like the owner's gashapon boards.
- **Props, world, cosmetics: mostly imported, detailed** (owner, latest: "more poly-heavy detailed assets, mostly find from
  Sketchfab and free websites, some by yourself"): hand-made CC0 / CC BY models from Sketchfab, Poly Haven and other
  free sites (ai-check, never AI, never scans, credited), restyled to fit (texel density, palette, wear); the rest we
  model ourselves per docs/LOWPOLY.md. No lazy blocky / primitive-built props anywhere. Toys stay modelled by us.
- **Detailed, clean geometry**: real proportions, clean silhouettes, no noisy scan meshes; detail where it reads.
  Budgets (use LODs): toy ≤2k tris, small prop ≤6k, furniture ≤12k, animal ≤8k, person ≤10k, machine / vehicle ≤20k.
- Story / UI (owner, latest): no Grandpa mail or paper notes stuck everywhere; no customer guest book. The PC starts
  with only 2 apps (more unlock later), uses real-photo wallpapers; message-app faces are renders of the real 3D
  models. Dialogue and the objective are floating text that looks great, with 3D transitions; scene transitions are
  cool and varied. The tutorial is forced, with Grandpa scolding.
- **World animals = blocky low poly, like the people** (owner, latest; in-game dogs, cats, crows, pigeons, fish and
  every other animal in the world, NOT the gacha toys): angular faceted planes in the spirit of the blocky "B" humans
  (never round, never voxel cubes, never chibi), real anatomy and proportions read through the facets, detailed
  hand-painted pixel-art textures (fur, feather, scale) at the game's texel density; faces calm and well placed.
  Eyes (owner, latest): detailed and realistic, not a flat dark dot: species iris colour, the right pupil (round for
  dogs and birds, vertical slit for cats), dark rim, lids, one small hard highlight; never uncanny. Fish get painted
  scales. Tanks and the koi pond are heavily decorated (no lazy assets); their plants and grass mix 2D cards with 3D
  like the park foliage.
- **Toy faces are hand-drawn, with some detail** (gacha toys only). Base: the owner's sketch docs/ref/faces_owner.png (uneven ink eyes, one brush-stroke
  mouth, wobbly marker line weight). Newer direction: "better eyes and face, more detail, but hand-drawn": solid-ink
  eye shapes (bean, oval, half-moon, sleepy lid) with NO catchlight or white inside the eye, a lid stroke on bigger
  eyes, many cool face types with attitude, a unique species-specific face per animal, tapered brush brows, hatch or dabbed blush, inner-mouth colour, tongue and teeth detail, animal noses. Always
  ink and brush, slightly uneven between the two eyes; never glossy rendered "AI" eyes, irises with gradients,
  modelled eyeballs or vector-perfect shapes. Painted onto the texture with lib/face.py.
- **Toy animals are realistic: the whole model and the face, not just the texture** (owner, latest: "more realistic
  animals, like the turtles"): each animal is sculpted from its real anatomy (proper skull shape and jaw, neck, jointed
  limbs with claws, correct proportions, clean edge flow and silhouette; a turtle's carapace modelled scute by scute
  with its plastron and bridges, real beaks and feathers, fur in clumps, crab / beetle segments), and its face redone
  species-correct (where the eyes really sit, the species' iris, lids, nostrils, the mouth's real line), still
  hand-inked per the face rules. The painting follows the model: natural brush presets (lib/paint.py NATURAL: fur,
  feather, scale, skin, shell, chitin, frog) over a photo-bash of real CC0 / CC BY animal photos
  (art/blender/toys/lib/photos, credited); no flat-colour areas, no noise. Still gashapon mascots in budget; the World
  Tour Turtles (tabigame/_kame.py Turtle) are the benchmark.
- **Toy style = real Japanese capsule-toy (gashapon) mascot figures** (owner's reference boards): original pun and
  fusion concepts (animal × food or object, little creatures with a job or a pose, transforming toys), chunky
  readable silhouettes, clean factory PVC paint with soft airbrushed blush and simple painted faces (bead eyes), about
  4–6 cm, series of 5–8 with one secret, each series on a bold gashapon display card. This cute mascot style is
  wanted for the toys (the world stays realistic). Original designs only: never copy a real product, character or
  brand. Still modelled by us in lowpix, low poly, per docs/LOWPOLY.md.
- Gacha toys are one consistent product line: every figure has the same finish (hand-painted pixel-art PVC, same
  lighting, ramps, texel density, quiet series bases), with no flat or untextured models and no noisy textures. **No
  reskins**: every catalogue entry is its own unique sculpt; a recolour exists only as a finish (gold, clear, glow…)
  of the same figure, never as a new entry. Figures may have 2–3 variants of the same entry (alternate colourway,
  accessory, face expression), pulled at random. Check with art/lowpix/figures/audit.py. Most toys stand on their own
  (feet, bowl, plate, own base); a stand or diorama only where the toy really needs one.
- **Never use AI-generated models** (Meshy, Tripo, Rodin/Hyper3D, Luma, CSM, "made with AI", photo-to-3D services,
  AI mass uploaders): only models hand-made by real artists. **Never use scans** (photogrammetry, LiDAR, Object
  Capture, Polycam, Scaniverse… anything scanned). Check every
  Sketchfab source with `python3 tools/ai-check.py` (zero REJECT; look at every REVIEW yourself).
- **High-res pixel art textures only** (owner, latest): fine pixels at a high texel density (standard in docs/ART.md),
  never chunky or blurry low-res surfaces, above all floors and walls up close. Interiors are lit to look beautiful
  and realistic (indirect light, AO, soft shadows, plausible materials and reflections), scaled by quality preset.
- Nothing visible may be untextured, a flat single colour, voxel-era vertex colours, speckle noise, a blown-up blurry
  painting or an obvious tiling repeat; texel density stays consistent across the game. Check with
  `tools/slot.sh node tools/look-audit.mjs [filter]` (shots/audit/AUDIT.txt).
- Speech, subtitles and chat choices are plain floating text (hard ink outline, no paper box).
- **All printed 2D art uses real images**: posters, flyers, packaging, product and drink labels, boxes, menus,
  magazines, signs with pictures, website product shots and gacha display cards are built from real photographs
  (toy cards: a render of the actual in-game toy on a real photo backdrop). Never drawn, procedural or AI-generated
  imagery. **Gacha cards and toy posters (owner, latest): built ONLY from real-photo cut-outs of themed things (ocean water,
  waves, splashes, bubbles, fruit, leaves, stationery…; never photos of Japan scenes), real-photo backgrounds, our toy
  renders and pixel-font text. ZERO 2D art drawn by us (no drawn props, patterns, wavy lines, stripes, screen tone,
  drawn water), no generic "AI" backgrounds, no hanging confetti / bunting / pennants.**
  **Posters and cards copy the owner's gashapon boards (scratchpad/ref_gacha) closely, ALL TEXT IN ENGLISH, ALL
  TEXT IN PIXEL-ART FONTS** (Alagard, Pixelify Sans, high-res OFL pixel fonts), crisp at the pixel grid; only hard pixel
  outlines and hard offset shadows, no glow, gradient, bevel or slick AI-style effects; every poster a unique layout.
  **Titles are 3D, hand-painted and interactive (owner, latest; overrides "flat" for titles only):** series names and
  big call-outs are chunky extruded blocks built from the glyphs of Handjet (owner, latest; was Alagard, before that our GG Display face
  (tools/fonts/gg_display.py: bitmap source, 16 px caps, specimen shots/cards/font_specimen.png; served flat as the
  pixprint face 'ggd')), modelled and rendered in Blender (tools/logo3d.py + art/blender/logo3d/scene.py), painted like
  the toys (brush-stroke colour per letter, facet-edge rim, painted side colour, chipped wear) under the toy key light;
  letters tilt, bounce, stack, overlap and lean, and the series' own toys sit on, peek behind, hold or push them in the
  same scene (real contact shadows); every layout different; pixel-snapped at card scale with an ink die-cut keyline.
  **Every series title has its own themed colours and hand-painted themed texture, never a default yellow / cream**
  (tools/logo3d_themes.py: crab shell with a cream underside, turtle scutes, sushi toppings on rice, bath tiles, oiled
  wagasa paper with ribs, beetle carapace bands...), with small sculpted themed bits growing off the letters (claws,
  legs, flippers, drips, steam puffs, umbrella ribs, a skewer...); painted brushwork only, no CG gradients, chrome or
  glow. Kickers are flat Alagard; small text (legend, warnings, barcode) is flat PixelSans. Still no glow, gradient, chrome, Word-Art
  bevel or "AI" 3D text presets. Real public-domain / CC0 vintage posters are welcome (brands retouched out); the rest is designed to a
  graphic-designer standard with pixel fonts only (see the font rule), on real scanned paper
  (folds, fade, tape, wear). Typography stays flat (no glows, gradients, bevels). All names and brands are original
  (real ones are genre reference only). Paper UI uses real paper scans too.
- **Posters (owner, latest; overrides the poster rules above, gacha display cards keep the 3D-title card pipeline):**
  redesigned from Canva templates (human-designed layouts; never Canva's AI image generation), filled with renders of
  our real in-game models, real photos and English text, exported and baked as in-game textures. In-world sign text
  is crisp, well-set and polished, in pixel fonts set like real signs (good layout and spacing, pixel-snapped, no blur).
- Dialogue and all game text sound human: natural, specific, in-character; no "AI" jokes, quips, puns-for-puns'-sake
  or filler. Features, apps, machines and areas unlock one by one through play.
- No overlapping / interpenetrating parts (fingertips through palms, props through shelves, z-fighting); no models
  made of stacked blocks or primitives; nothing untextured. Hunt them down, every pass.
- Real photos come from Google Open Images (CC BY), Wikimedia Commons (PD / CC0 / CC BY) or other CC0 sources, never
  AI images, each credited in CREDITS.md and public/CREDITS.txt.
- **People (owner, latest):** low poly but good-looking and fairly realistic, in our own unique art style in the
  spirit of the blocky "B" humans (commit 4be61c9c): angular, faceted heads and faces (never round heads or round
  faces), faces that are NOT uncanny (calm proportions, well-placed features, hand-painted), many face types,
  detailed clothes and textures, the anime characters most of all. Never change the rig (skeleton, bone names, bind
  pose, clips, attach points).
- **Wardrobe = a real Japanese salon in the game world (owner, latest; replaces every earlier salon):** a real
  place on the map you walk into: a Shōwa-era Japanese beauty salon / barbershop (biyōin / tokoya), realistic, with
  NO pink anywhere (wood, tile, chrome, mirrors, enamel, kanji signage, Shōwa fittings), its building, interior and
  props modelled in Blender (tools/blender.sh) per the lowpix rules. You sit on a dentist-style operating chair and
  the stylist's Stand (an original homage to JoJo's Cinderella) dresses and restyles you live, with pixel-sprite
  puffs. **The old panel UI is deleted** (side panel, tab rows, card grid, detail box, and every reskin of it, incl.
  the purple / gilt, lacquer, tile and walnut mockups): the new UI is a different, hand-crafted, beautiful pixel-art
  design built around big spinning 3D renders of the real items and the character; never pink or purple.
  The salon stays on the map as a shop (owner, latest: kept, "but better textured and detailed"): sitting in its chair
  opens the customize screen below. No customizing happens inside it any more.
- **Customize screen (owner, latest; overrides every earlier salon / carousel UI rule and the panel, tab and card-grid
  bans for this one screen):** the very first closet version (commit 06b6dbed) brought back: one simple textured panel
  on the right, icon tabs down its left edge, item cards three to a row with name and price, "N / M collected", a hint
  strip, Face / Full / Feet, Back and your money. Same layout and simplicity, in WOODEN pixel art (owner, latest:
  "wooden, cool colours and effects"; plank panel, painted boards, a colour per category; Alagard; no pink or purple).
  Items are 3D renders of the real models with a **black outline**; clothes show **just the garment, never the player**. Hover tries it on, click wears or buys it, free items in every category.
  **You stand out on the real street in a T-pose the whole time** (arms straight out); the street looks and runs as
  normal, but people walk by, see you, scream and hurry off. No floating carousel, no stylist or Stand in this screen.
- People talk in 8-bit voices (src/people/voice.js).
- **Fishing (owner, latest):** Pepsi (a homage to Pesci from JoJo Part 5, pineapple-like head, a fishing-rod Stand in
  the spirit of Beach Boy; people style, rig unchanged) teaches you to fish at the river by the shrine and sells the
  basics (rod, bait, bread crumbs, bucket). Fish care is minimal: catch, bring home to the tank or pond, feed bread
  crumbs or the fish dies. Nothing else.

## Code
- New features go in their own modules; drop-in features are `src/plugins/*.js` exporting `install(game)`
  (loaded automatically, run once the whole game exists). Per-frame work: `Game.updaters.push((game, dt) => ...)`.
- Feature save data: `ensureState(game, key, defaults)` from src/game/stateExt.js (one top-level key per system;
  old saves must load).
- Cross-system talk through `game.events` (emit / on).
- Test headless: `node tools/run.mjs "index.html?autotest&q=low" steps.json`, `tools/shoot.mjs`, `window.dbg`
  (src/debug.js). Chromium is preinstalled; never run `playwright install`. On a shared machine wrap heavy runs in
  `tools/slot.sh <command>` so only a few headless browsers run at once.
- `npx vite build` must pass and the game must boot without console errors before committing.
