"""The station forecourt past the east underpass (src/world/Station.js), in world coordinates (the lane runs along x, the
road out of the underpass continues east at z 6.1 - 13.35). Reference: small 1960s-70s Japanese commuter stations and
their forecourts (駅前): a flat-roofed concrete station building with a canopy over the entrance and the station name on
the parapet, the platform on the embankment with its steel canopy, a 会館 (a four-storey tiled commercial block of the
70s), a kiosk, a bicycle shed, shophouses closing the far end of the road.

stn_station   the station building (x 36.95 - 53, z 19 - 26, front faces -z), its entrance canopy, the concourse inside
              (terrazzo floor, the ticket windows, the staffed booth, the opening to the stairs), the platform on the
              embankment (x 34.55 - 36.6, top at 5.3, z 14.6 - 48) with its canopy and fence
stn_wall      the embankment's concrete retaining wall facing the forecourt (x 36.6, z -2 - 5.09 and 14.11 - 30)
stn_kaikan    the GACHA KAIKAN building (x 44 - 60, z -10 - 2.4, front faces +z): tiled, four storeys, a shop front with a
              recessed glass entrance (the door at x 52), a blade-sign frame and the rooftop billboard frame
              (the game draws the signs, the papers in the windows and the lit glass)
stn_kiosk     the kiosk on the forecourt (x 45 - 47.4, z 15.2 - 16.8, front faces -z)
stn_shed      the bicycle shed (x 53.5 - 63.5, z 19.5 - 23.5, open to -z)
stn_row       the buildings closing the forecourt: a shophouse row facing -x at x 64 (z -10 - 32), the building across
              the end of the side street (z -10) and the block behind the shed (z 24)
The game keeps: every sign face (pixel-font canvases), lights, the glass glow at night, the props.
"""
from arch import Spec, ramp, photo

GLASS = '#34404a'


def _ramps(S):
    S.ramps(
        mortar=ramp('#d2c8b2', 8, hue=8, sat=0.02, spread=0.75),
        conc=ramp('#9c978d', 8, hue=8, sat=0.02, spread=0.75),
        tile=ramp('#b89c7c', 8, hue=10, sat=0.03, spread=0.75),
        tile2=ramp('#d8ccb4', 7, hue=8, sat=0.02, spread=0.7),
        brick=ramp('#8a5a44', 7, hue=12, sat=0.04, spread=0.75),
        glass=ramp(GLASS, 5, hue=12, sat=0.03, spread=0.6),
        alu=ramp('#a6abae', 7, hue=10, sat=0.02, spread=0.7),
        steel=ramp('#5d7a6a', 7, hue=12, sat=0.03, spread=0.7),
        iron=ramp('#3a3c40', 6, hue=10, sat=0.02, spread=0.7),
        roof=ramp('#55595e', 7, hue=10, sat=0.02, spread=0.7),
        cream=ramp('#e2d8c0', 7, hue=8, sat=0.02, spread=0.6),
        wood=ramp('#6a4a32', 7, hue=12, sat=0.04, spread=0.8),
        terrazzo=ramp('#b4ada0', 7, hue=8, sat=0.02, spread=0.6),
        red=ramp('#a8402e', 6, hue=14, sat=0.04, spread=0.7),
        green=ramp('#3a6a4e', 6, hue=12, sat=0.04, spread=0.7),
        blue=ramp('#3e5a86', 6, hue=12, sat=0.04, spread=0.7),
        shutter=ramp('#b0aa9c', 7, hue=10, sat=0.02, spread=0.7),
        rust=ramp('#6a3a26', 6, hue=14, sat=0.02, spread=0.75),
        moss=ramp('#5d6a3e', 6, hue=12, sat=0.03, spread=0.7),
        dark=ramp('#2a2a2c', 5, hue=8, sat=0.02, spread=0.5),
        yellow=ramp('#d8b040', 6, hue=14, sat=0.04, spread=0.7),
    )
    S.d['brush'] = {'length': 0.22, 'width': 0.05, 'rough': 0.4, 'flow': 'vertical',
                    'textures': {'mortar': 'stone', 'conc': 'stone', 'tile': 'stone', 'tile2': 'stone', 'alu': 'metal',
                                 'steel': 'metal', 'iron': 'metal', 'roof': 'stone', 'wood': 'wood', 'shutter': 'metal'}}
    rim = {'light_shift': 0.9, 'dark_shift': -0.9}
    S.style('mortar', ramp='mortar', tone=4.0, rim=rim, layers=[
        photo('painted_plaster_wall', scale=1.6, amount=0.5),
        {'id': 'patch', 'op': 'patches', 'scale': 0.8, 'threshold': 0.62, 'shift': -0.5},
        {'id': 'cracks', 'op': 'cracks', 'scale': 0.9, 'width': 1, 'threshold': 0.82, 'shift': -1.3},
        {'id': 'splash', 'op': 'band', 'axis': 'y', 'from': -1, 'to': -0.86, 'shift': -0.8, 'wobble': 0.04},
        {'id': 'streak', 'op': 'spots', 'count': 18, 'radius': [0.02, 0.05], 'stretch': [0.5, 0.5, 6], 'shift': -0.6},
        {'id': 'dirt', 'op': 'gradient', 'axis': 'y', 'amount': 0.45}])
    S.style('conc', ramp='conc', tone=4.0, rim=rim, layers=[
        photo('concrete_wall_003', scale=1.4, amount=0.6),
        {'id': 'patch', 'op': 'patches', 'scale': 0.7, 'threshold': 0.6, 'shift': -0.5},
        {'id': 'cracks', 'op': 'cracks', 'scale': 0.8, 'width': 1, 'threshold': 0.8, 'shift': -1.4},
        {'id': 'dirt', 'op': 'gradient', 'axis': 'y', 'amount': 0.5}])
    S.style('tile', ramp='tile', tone=3.8, rim=rim, brush={'off': True}, layers=[
        {'id': 'rows', 'op': 'stripes', 'axis': 'y', 'period': 0.1, 'width': 0.12, 'shift': -0.9, 'space': 'world'},
        {'id': 'cols', 'op': 'stripes', 'axis': 'x', 'period': 0.2, 'width': 0.06, 'shift': -0.6, 'space': 'world', 'faces': ['front', 'back']},
        {'id': 'colsz', 'op': 'stripes', 'axis': 'z', 'period': 0.2, 'width': 0.06, 'shift': -0.6, 'space': 'world', 'faces': ['left', 'right']},
        {'id': 'mottle', 'op': 'noise', 'scale': 0.25, 'amount': 0.5},
        {'id': 'streak', 'op': 'spots', 'count': 24, 'radius': [0.02, 0.06], 'stretch': [0.5, 0.5, 8], 'shift': -0.7},
        {'id': 'dirt', 'op': 'gradient', 'axis': 'y', 'amount': 0.45}])
    S.style('tile2', ramp='tile2', tone=4.0, rim=rim, brush={'off': True}, layers=[
        {'id': 'rows', 'op': 'stripes', 'axis': 'y', 'period': 0.1, 'width': 0.1, 'shift': -0.7, 'space': 'world'},
        {'id': 'mottle', 'op': 'noise', 'scale': 0.3, 'amount': 0.4},
        {'id': 'dirt', 'op': 'gradient', 'axis': 'y', 'amount': 0.4}])
    S.style('glass', ramp='glass', tone=2.4, rim={'light_shift': 0.5, 'dark_shift': -0.3}, brush={'off': True}, layers=[
        {'id': 'sheen', 'op': 'stripes', 'axis': [1.0, 0.6, 0.0], 'period': 0.9, 'width': 0.12, 'shift': 0.6},
        {'id': 'dust', 'op': 'gradient', 'axis': 'y', 'amount': -0.3}])
    S.style('alu', ramp='alu', tone=4.0, rim={'light_shift': 1.2, 'dark_shift': -1.0}, brush={'flow': 'long'},
            layers=[{'id': 'mottle', 'op': 'noise', 'scale': 0.15, 'amount': 0.3}, {'id': 'grime', 'op': 'gradient', 'axis': 'y', 'amount': 0.4}])
    S.style('steel', ramp='steel', tone=3.6, rim=rim, brush={'flow': 'long'}, layers=[
        {'id': 'mottle', 'op': 'noise', 'scale': 0.2, 'amount': 0.35},
        {'id': 'rust', 'op': 'patches', 'scale': 0.15, 'threshold': 0.7, 'ramp': 'rust', 'tone': 2.6},
        {'id': 'chips', 'op': 'wear', 'width': 2, 'density': 0.3, 'ramp': 'iron', 'tone': 2.4}])
    S.style('iron', ramp='iron', tone=3.0, rim=rim, layers=[{'id': 'rust', 'op': 'patches', 'scale': 0.15, 'threshold': 0.66, 'ramp': 'rust', 'tone': 2.6}])
    S.style('roof', ramp='roof', tone=3.4, rim=rim, layers=[
        {'id': 'tar', 'op': 'patches', 'scale': 0.8, 'threshold': 0.55, 'shift': -0.6},
        {'id': 'moss', 'op': 'patches', 'scale': 0.4, 'threshold': 0.72, 'ramp': 'moss', 'tone': 2.6}])
    S.style('corr', ramp='roof', tone=3.6, rim=rim, brush={'flow': 'long'}, layers=[
        {'id': 'ribs', 'op': 'stripes', 'axis': 'x', 'period': 0.076, 'width': 0.45, 'shift': -0.8, 'space': 'world'},
        {'id': 'rust', 'op': 'patches', 'scale': 0.3, 'threshold': 0.64, 'ramp': 'rust', 'tone': 2.8},
        {'id': 'grime', 'op': 'gradient', 'axis': 'y', 'amount': 0.4}])
    S.style('shutter', ramp='shutter', tone=3.8, rim=rim, brush={'flow': 'horizontal'}, layers=[
        {'id': 'slats', 'op': 'stripes', 'axis': 'y', 'period': 0.075, 'width': 0.3, 'shift': -0.9, 'space': 'world'},
        {'id': 'rust', 'op': 'patches', 'scale': 0.25, 'threshold': 0.68, 'ramp': 'rust', 'tone': 2.8},
        {'id': 'grime', 'op': 'gradient', 'axis': 'y', 'amount': -0.5}])
    S.style('wood', ramp='wood', tone=3.4, rim=rim, brush={'flow': 'horizontal'}, layers=[
        photo('weathered_planks', scale=1.0, amount=0.5),
        {'id': 'boards', 'op': 'stripes', 'axis': 'y', 'period': 0.15, 'width': 0.1, 'shift': -1.0}])
    S.style('terrazzo', ramp='terrazzo', tone=3.8, rim=rim, brush={'off': True}, layers=[
        {'id': 'chips', 'op': 'spots', 'count': 400, 'radius': [0.005, 0.015], 'shift': -1.2},
        {'id': 'chips2', 'op': 'spots', 'count': 300, 'radius': [0.004, 0.012], 'shift': 1.0},
        {'id': 'grid', 'op': 'stripes', 'axis': 'x', 'period': 1.0, 'width': 0.02, 'shift': -1.0, 'space': 'world'},
        {'id': 'gridz', 'op': 'stripes', 'axis': 'z', 'period': 1.0, 'width': 0.02, 'shift': -1.0, 'space': 'world'},
        {'id': 'wear', 'op': 'patches', 'scale': 1.0, 'threshold': 0.55, 'shift': -0.6}])
    S.ramps(mosaic=ramp('#7e9a8c', 7, hue=10, sat=0.03, spread=0.75))
    S.style('mosaic', ramp='mosaic', tone=3.8, rim=rim, brush={'off': True}, layers=[
        {'id': 'rows', 'op': 'stripes', 'axis': 'y', 'period': 0.1, 'width': 0.1, 'shift': -1.0, 'space': 'world'},
        {'id': 'cols', 'op': 'stripes', 'axis': 'x', 'period': 0.1, 'width': 0.1, 'shift': -1.0, 'space': 'world', 'faces': ['front', 'back']},
        {'id': 'colsz', 'op': 'stripes', 'axis': 'z', 'period': 0.1, 'width': 0.1, 'shift': -1.0, 'space': 'world', 'faces': ['left', 'right']},
        {'id': 'mottle', 'op': 'noise', 'scale': 0.25, 'amount': 0.6},
        {'id': 'splash', 'op': 'band', 'axis': 'y', 'from': -1, 'to': -0.75, 'shift': -0.7, 'wobble': 0.05},
        {'id': 'dirt', 'op': 'gradient', 'axis': 'y', 'amount': 0.4}])
    S.style('dark', ramp='dark', tone=1.6, brush={'off': True})
    S.style('cream', ramp='cream', tone=3.8, rim=rim, layers=[{'id': 'dirt', 'op': 'gradient', 'axis': 'y', 'amount': 0.4},
                                                               {'id': 'patch', 'op': 'patches', 'scale': 0.6, 'threshold': 0.62, 'shift': -0.4}])
    for c in ('red', 'green', 'blue'):  # sun-faded canvas awnings, enamel trim
        S.style(c, ramp=c, tone=3.4, rim=rim, brush={'flow': 'horizontal'}, layers=[
            {'id': 'fade', 'op': 'gradient', 'axis': 'y', 'amount': -0.35},
            {'id': 'stain', 'op': 'patches', 'scale': 0.5, 'threshold': 0.64, 'shift': -0.6}])
    return rim


def window(S, x0, x1, y0, y1, z, face=-1, mull=None, sill=True, style='alu'):
    """A window on a wall face at z (face -1: the wall faces -z, +1: +z): the glass just proud of the wall, a frame
    round it, mullions every `mull` metres, a concrete sill."""
    t = 0.05
    zg = z + face * 0.015
    S.box('glass', x1 - x0, y1 - y0, 0.02, (x0 + x1) / 2, y0, zg, style='glass', hide=['back' if face < 0 else 'front'])
    zf = z + face * 0.035
    for x in (x0 - t / 2, x1 + t / 2):
        S.box('wframe', t, y1 - y0 + 2 * t, 0.05, x, y0 - t, zf, style=style)
    for y in (y0 - t, y1):
        S.box('wframe', x1 - x0 + 2 * t, t, 0.05, (x0 + x1) / 2, y, zf, style=style)
    if mull:
        n = max(1, round((x1 - x0) / mull))
        for k in range(1, n):
            S.box('mull', 0.04, y1 - y0, 0.04, x0 + (x1 - x0) * k / n, y0, zf, style=style)
    if sill:
        S.box('sill', x1 - x0 + 0.2, 0.06, 0.14, (x0 + x1) / 2, y0 - t - 0.06, z + face * 0.07, style='conc')


def xwindow(S, z0, z1, y0, y1, x, face=-1, mull=None, style='alu'):
    """The same on a wall facing -x (face -1) or +x (+1)."""
    t = 0.05
    S.box('glass', 0.02, y1 - y0, z1 - z0, x + face * 0.015, y0, (z0 + z1) / 2, style='glass', hide=['right' if face < 0 else 'left'])
    xf = x + face * 0.035
    for zz in (z0 - t / 2, z1 + t / 2):
        S.box('wframe', 0.05, y1 - y0 + 2 * t, t, xf, y0 - t, zz, style=style)
    for y in (y0 - t, y1):
        S.box('wframe', 0.05, t, z1 - z0 + 2 * t, xf, y, (z0 + z1) / 2, style=style)
    if mull:
        n = max(1, round((z1 - z0) / mull))
        for k in range(1, n):
            S.box('mull', 0.04, y1 - y0, 0.04, xf, y0, z0 + (z1 - z0) * k / n, style=style)
    S.box('sill', 0.14, 0.06, z1 - z0 + 0.2, x + face * 0.07, y0 - t - 0.06, (z0 + z1) / 2, style='conc')


# ------------------------------------------------------------------------------------------------ the station
def station():
    S = Spec('stn_station', ppm=72, tris=20000, desc='Morio Station: building, concourse, platform and canopy')
    rim = _ramps(S)
    # calm surfaces (round 3 review: no dashed streaks, blotches or brush smear): painted render and concrete from their
    # photos, a little grime low down, nothing else (the game lays HD surfaces over the close faces, Station.js frontSkin)
    S.style('mortar', ramp='mortar', tone=3.6, rim=rim, brush={'off': True}, layers=[
        photo('painted_plaster_wall', scale=1.6, amount=0.3),
        {'id': 'dirt', 'op': 'gradient', 'axis': 'y', 'amount': 0.22}])
    S.style('conc', ramp='conc', tone=3.6, rim=rim, brush={'off': True}, layers=[
        photo('concrete_wall_003', scale=1.4, amount=0.35),
        {'id': 'dirt', 'op': 'gradient', 'axis': 'y', 'amount': 0.25}])
    S.style('cream', ramp='cream', tone=3.6, rim=rim, brush={'off': True}, layers=[{'id': 'dirt', 'op': 'gradient', 'axis': 'y', 'amount': 0.2}])
    X0, X1, Z0, Z1, H = 36.95, 53.0, 19.0, 26.0, 4.0
    E0, E1, EH = 38.0, 41.6, 2.75  # the entrance opening
    T = 0.3
    # front wall (faces -z) round the entrance; side and back walls
    S.box('front', E0 - X0, H, T, (X0 + E0) / 2, 0, Z0 + T / 2, style='mortar', hide=['bottom'])
    S.box('lintel', E1 - E0, H - EH, T, (E0 + E1) / 2, EH, Z0 + T / 2, style='mortar', hide=['bottom'])
    S.box('front', X1 - E1, H, T, (E1 + X1) / 2, 0, Z0 + T / 2, style='mortar', hide=['bottom'])
    for a, b in ((E1, X1), (X0, E0)):  # the tiled base (腰壁), a concrete kerb under it, a steel edge on top
        S.box('wainscot', b - a, 1.05, 0.04, (a + b) / 2, 0.12, Z0 - 0.02, style='mosaic', hide=['bottom', 'back'])
        S.box('plinth', b - a, 0.12, 0.06, (a + b) / 2, 0, Z0 - 0.03, style='conc', hide=['bottom', 'back'])
        S.box('wain_cap', b - a, 0.03, 0.06, (a + b) / 2, 1.17, Z0 - 0.03, style='alu')
    S.box('side', T, H, Z1 - Z0 - T, X1 - T / 2, 0, (Z0 + T + Z1) / 2, style='mortar', hide=['bottom'])
    S.box('side', T, H, Z1 - Z0 - T, X0 + T / 2, 0, (Z0 + T + Z1) / 2, style='mortar', hide=['bottom', 'left'])
    SX0, SX1, SH = 38.3, 41.5, 2.6  # the opening up to the platform stairs (the game builds the stairs behind it)
    S.box('back', SX0 - X0, H, T, (X0 + SX0) / 2, 0, Z1 - T / 2, style='mortar', hide=['bottom'])
    S.box('back', X1 - SX1, H, T, (SX1 + X1) / 2, 0, Z1 - T / 2, style='mortar', hide=['bottom'])
    S.box('back_head', SX1 - SX0, H - SH, T, (SX0 + SX1) / 2, SH, Z1 - T / 2, style='mortar', hide=['bottom'])
    # roof slab and the parapet (the name board hangs on the front band)
    S.box('roof', X1 - X0 + 0.2, 0.22, Z1 - Z0 + 0.2, (X0 + X1) / 2, H, (Z0 + Z1) / 2, style='roof', hide=['bottom'])
    S.box('parapet', X1 - X0 + 0.24, 0.75, 0.24, (X0 + X1) / 2, H, Z0 - 0.02, style='mortar', paint={'layers': [
        {'id': 'coping', 'op': 'band', 'axis': 'y', 'from': 0.84, 'to': 1.0, 'shift': 0.7}]})
    for sx in (X0, X1):
        S.box('parapet_s', 0.2, 0.45, Z1 - Z0, sx, H + 0.2, (Z0 + Z1) / 2, style='mortar')
    S.box('parapet_b', X1 - X0, 0.45, 0.2, (X0 + X1) / 2, H + 0.2, Z1, style='mortar')
    S.box('cornice', X1 - X0 + 0.3, 0.08, 0.34, (X0 + X1) / 2, H - 0.08, Z0 - 0.02, style='conc')
    # the entrance canopy (庇) on two round columns, its fascia
    CX0, CX1, CZ = 37.2, 52.95, 16.9
    S.box('canopy', CX1 - CX0, 0.2, Z0 - CZ, (CX0 + CX1) / 2, 2.95, (CZ + Z0) / 2, style='conc', hide=['back'])
    S.box('fascia', CX1 - CX0 + 0.04, 0.32, 0.08, (CX0 + CX1) / 2, 2.88, CZ - 0.02, style='cream', paint={'layers': [
        {'id': 'stripe', 'op': 'band', 'axis': 'y', 'from': -0.7, 'to': -0.35, 'ramp': 'green', 'tone': 3.0}]})
    for cx in (38.3, 46.3, 52.35):
        S.prism('column', 0.24, 0.24, 2.95, [cx, 1.475, CZ + 0.35], sides=12, rot=[-90, 0, 0], style='cream')
        S.box('col_foot', 0.34, 0.12, 0.34, cx, 0, CZ + 0.35, style='conc')
    # the facade: the line map board's frame (the game draws the map), the waiting-room windows, the ticket window,
    # the office door, a drainpipe
    S.box('board_frame', 1.9, 1.2, 0.05, 42.8, 1.62, Z0 - 0.025, style='steel', hide=['back'])
    window(S, 44.2, 47.6, 0.95, 2.45, Z0, mull=0.85)
    window(S, 48.4, 50.0, 1.05, 2.25, Z0, mull=0.8)
    S.box('counter', 1.7, 0.05, 0.3, 49.2, 0.98, Z0 - 0.15, style='conc')
    S.box('door', 0.9, 2.1, 0.04, 51.4, 0, Z0 - 0.02, style='steel', paint={'layers': [
        {'id': 'panel', 'op': 'panel', 'faces': ['back'], 'inset': 3, 'shift': -0.7}]})
    S.box('door_frame', 1.04, 0.07, 0.07, 51.4, 2.1, Z0 - 0.03, style='steel')
    S.rod('drain', [52.75, 0.05, Z0 - 0.08], [52.75, H + 0.3, Z0 - 0.08], 0.04, sides=6, style='iron')
    # inside: terrazzo floor, ceiling, the ticket office partition with its windows, the staffed booth and rails,
    # the opening at the back to the stairs (src/world/stationFront.js builds the stairs, the HD skins and the gates)
    IX1 = 47.0
    S.box('floor', IX1 - X0 - T, 0.03, Z1 - Z0 - 2 * T, (X0 + T + IX1) / 2, 0, (Z0 + Z1) / 2, style='terrazzo', hide=['bottom'])
    S.box('step', E1 - E0, 0.03, 0.6, (E0 + E1) / 2, 0, Z0 - 0.3, style='terrazzo', hide=['bottom'])
    S.box('ceiling', IX1 - X0 - T, 0.08, Z1 - Z0 - 2 * T, (X0 + T + IX1) / 2, 3.1, (Z0 + Z1) / 2, style='cream', hide=['top'])
    S.box('partition', 0.2, 3.1, Z1 - Z0 - 2 * T, IX1, 0, (Z0 + Z1) / 2, style='mortar', hide=['bottom', 'right'])
    for z0 in (20.0, 21.4):
        xwindow(S, z0, z0 + 0.9, 1.0, 1.75, IX1 - 0.1, face=-1)
        S.box('tcounter', 0.32, 0.05, 1.0, IX1 - 0.25, 0.95, z0 + 0.45, style='wood')
    # the staffed booth (精算所) beside the automatic gates (the game places the gates, stn_gates, and glazes the booth):
    # a cream steel base with a counter on the lane side, slim aluminium posts, a flat roof with a lit sign band
    BX0, BX1, BZ0, BZ1 = 37.3, 38.8, 22.05, 23.35
    S.box('booth_base', BX1 - BX0, 1.0, BZ1 - BZ0, (BX0 + BX1) / 2, 0, (BZ0 + BZ1) / 2, style='cream', chamfer=0.01, paint={'layers': [
        {'id': 'panel', 'op': 'panel', 'inset': 4, 'shift': -0.5}, {'id': 'kick', 'op': 'band', 'axis': 'y', 'from': -1, 'to': -0.8, 'ramp': 'iron', 'tone': 2.6}]})
    S.box('booth_ledge', 0.22, 0.04, BZ1 - BZ0 - 0.2, BX1 + 0.08, 1.0, (BZ0 + BZ1) / 2, style='alu')
    S.box('booth_sill', BX1 - BX0 + 0.04, 0.04, BZ1 - BZ0 + 0.04, (BX0 + BX1) / 2, 1.0, (BZ0 + BZ1) / 2, style='alu')
    for x in (BX0 + 0.025, BX1 - 0.025):
        for z in (BZ0 + 0.025, BZ1 - 0.025):
            S.box('booth_post', 0.05, 1.12, 0.05, x, 1.04, z, style='alu')
    for z in (BZ0 + 0.025, BZ1 - 0.025):
        S.box('booth_rail', BX1 - BX0, 0.04, 0.05, (BX0 + BX1) / 2, 1.6, z, style='alu')
    S.box('booth_rail', 0.05, 0.04, BZ1 - BZ0, BX1 - 0.025, 1.6, (BZ0 + BZ1) / 2, style='alu')
    S.box('booth_roof', BX1 - BX0 + 0.1, 0.12, BZ1 - BZ0 + 0.1, (BX0 + BX1) / 2, 2.16, (BZ0 + BZ1) / 2, style='cream')
    S.box('booth_band', BX1 - BX0 + 0.12, 0.2, BZ1 - BZ0 + 0.12, (BX0 + BX1) / 2, 2.28, (BZ0 + BZ1) / 2, style='green')
    S.box('booth_desk', 0.5, 0.04, BZ1 - BZ0 - 0.1, BX1 - 0.3, 0.78, (BZ0 + BZ1) / 2, style='wood')
    # a rail closing the hall from the gates to the ticket office partition
    for x0, x1 in ((43.75, 46.8),):
        S.rod('rail', [x0, 0.95, 22.7], [x1, 0.95, 22.7], 0.025, sides=6, style='alu')
        S.rod('rail', [x0, 0.5, 22.7], [x1, 0.5, 22.7], 0.02, sides=6, style='alu')
        for x in (x0, (x0 + x1) / 2, x1):
            S.rod('rail_post', [x, 0.0, 22.7], [x, 0.95, 22.7], 0.025, sides=6, style='alu')
    # the platform on the embankment: the deck, the coping with its white line, the canopy on its posts, the fence
    PX0, PX1, PZ0, PZ1, PY = 34.55, 36.6, 14.6, 48.0, 5.3
    S.box('platform', PX1 - PX0, PY - 4.25, PZ1 - PZ0, (PX0 + PX1) / 2, 4.25, (PZ0 + PZ1) / 2, style='conc', hide=['bottom', 'top'])  # (deck unseen from below)
    S.box('coping', 0.3, 0.03, PZ1 - PZ0, PX0 + 0.15, PY, (PZ0 + PZ1) / 2, style='cream', hide=['bottom'])
    S.box('line', 0.06, 0.005, PZ1 - PZ0, PX0 + 0.55, PY, (PZ0 + PZ1) / 2, style='cream', hide=['bottom'])
    for z in range(16, 46, 5):
        S.box('post', 0.14, 2.7, 0.14, 35.9, PY, z, style='steel')
        S.slab('brace', [35.9, PY + 2.3, z], [35.2, PY + 2.66, z], 0.08, 0.08, style='steel')
    S.box('canopy_p', 2.1, 0.1, 33.0, 35.6, PY + 2.7, 29.0, style='corr', rot=[0, 0, -4], hide=['top'])  # (its top is never seen from the ground)
    S.box('canopy_f', 0.06, 0.28, 33.0, 34.55, PY + 2.58, 29.0, style='cream')
    for z in range(15, 48, 2):
        S.box('fence_post', 0.05, 1.1, 0.05, 36.52, PY, z + 0.0, style='steel')
    for y in (0.55, 1.05):
        S.box('fence_rail', 0.04, 0.04, PZ1 - PZ0, 36.52, PY + y, (PZ0 + PZ1) / 2, style='steel')
    S.box('fence_mesh', 0.01, 0.9, PZ1 - PZ0, 36.53, PY + 0.12, (PZ0 + PZ1) / 2, style='steel', hide=['front', 'back', 'top', 'bottom'], paint={'layers': [
        {'id': 'mesh', 'op': 'stripes', 'axis': 'z', 'period': 0.08, 'width': 0.7, 'shift': -1.4, 'space': 'world'}]})
    return S


def wall():
    S = Spec('stn_wall', ppm=64, tris=2000, desc='Embankment retaining wall on the forecourt side')
    _ramps(S)
    for z0, z1 in ((-2.0, 5.09), (14.11, 30.0)):
        S.box('wall', 0.35, 4.25, z1 - z0, 36.775, 0, (z0 + z1) / 2, style='conc', hide=['bottom', 'left'], paint={'layers': [
            {'id': 'joints', 'op': 'stripes', 'axis': 'z', 'period': 3.0, 'width': 0.012, 'shift': -1.4, 'space': 'world'},
            {'id': 'lifts', 'op': 'stripes', 'axis': 'y', 'period': 1.5, 'width': 0.01, 'shift': -0.8, 'space': 'world'},
            {'id': 'weep', 'op': 'spots', 'count': int((z1 - z0) / 2), 'radius': [0.03, 0.04], 'tone': 1.2, 'ramp': 'dark'},
            {'id': 'stain', 'op': 'spots', 'count': int((z1 - z0) * 2), 'radius': [0.03, 0.08], 'stretch': [0.4, 0.4, 9], 'shift': -0.9},
            {'id': 'moss', 'op': 'band', 'axis': 'y', 'from': -1, 'to': -0.9, 'ramp': 'moss', 'tone': 2.6, 'wobble': 0.05}]})
        S.box('cap', 0.45, 0.12, z1 - z0, 36.8, 4.25, (z0 + z1) / 2, style='conc', hide=['bottom'])
    return S


# ------------------------------------------------------------------------------------------------ the kaikan
def kaikan():
    S = Spec('stn_kaikan', ppm=56, tris=20000, desc='The GACHA KAIKAN building by the station')
    _ramps(S)
    X0, X1, Z0, Z1 = 44.0, 60.0, -10.0, 2.4
    GF, FL, NF = 4.2, 3.4, 3
    TOP = GF + FL * NF
    T = 0.3
    # the body above the ground floor (front, sides, back), the ground floor's side and back walls
    S.box('upper_f', X1 - X0, TOP - GF, T, (X0 + X1) / 2, GF, Z1 - T / 2, style='tile', hide=['bottom'])
    S.box('side_w', T, TOP, Z1 - Z0 - T, X0 + T / 2, 0, (Z0 + Z1 - T) / 2, style='tile', hide=['bottom'])
    S.box('side_e', T, TOP, Z1 - Z0 - T, X1 - T / 2, 0, (Z0 + Z1 - T) / 2, style='tile', hide=['bottom'])
    S.box('back', X1 - X0, TOP, T, (X0 + X1) / 2, 0, Z0 + T / 2, style='tile', hide=['bottom'])
    S.box('roof', X1 - X0, 0.2, Z1 - Z0, (X0 + X1) / 2, TOP, (Z0 + Z1) / 2, style='roof', hide=['bottom'])
    S.box('parapet', X1 - X0 + 0.1, 0.7, 0.2, (X0 + X1) / 2, TOP, Z1 - 0.05, style='tile2')
    for sx in (X0 + 0.05, X1 - 0.05):
        S.box('parapet_s', 0.2, 0.7, Z1 - Z0, sx, TOP, (Z0 + Z1) / 2, style='tile2')
    S.box('parapet_b', X1 - X0, 0.7, 0.2, (X0 + X1) / 2, TOP, Z0 + 0.05, style='tile2')
    # floor bands across the front, the window bands with their mullions, spandrels
    for f in range(NF):
        y = GF + f * FL
        S.box('band', X1 - X0 + 0.08, 0.22, 0.1, (X0 + X1) / 2, y - 0.02, Z1 + 0.05, style='tile2')
        window(S, X0 + 0.6, X1 - 0.6, y + 0.95, y + 2.65, Z1, face=1, mull=1.6, sill=False)
        for zz in (Z0 + 2.0, Z0 + 6.2):  # side windows, one pair a floor each side
            xwindow(S, zz, zz + 2.4, y + 1.0, y + 2.5, X0, face=-1, mull=1.2)
            xwindow(S, zz + 2.0, zz + 4.0, y + 1.0, y + 2.5, X1, face=1, mull=1.0)
    # the ground floor shop front: piers, kick plates, display windows, the recessed entrance, the fascia
    for a, b in ((X0, X0 + 0.6), (50.2, 50.6), (53.4, 53.8), (X1 - 0.6, X1)):
        S.box('pier', b - a, GF, 0.4, (a + b) / 2, 0, Z1 - 0.1, style='tile', hide=['bottom'])
    for a, b in ((X0 + 0.6, 50.2), (53.8, X1 - 0.6)):
        S.box('kick', b - a, 0.5, 0.25, (a + b) / 2, 0, Z1 - 0.125, style='tile2', hide=['bottom'])
        S.box('dfloor', b - a, 0.03, 1.5, (a + b) / 2, 0.5, Z1 - 0.9, style='terrazzo')
        S.box('dceil', b - a, 0.05, 1.5, (a + b) / 2, 2.95, Z1 - 0.9, style='cream')
        for x in (a, b):
            S.box('dside', 0.06, 2.5, 1.5, x + (0.03 if x == a else -0.03), 0.5, Z1 - 0.9, style='cream', hide=['bottom'])
        S.box('dsill', b - a, 0.05, 0.3, (a + b) / 2, 0.5, Z1 - 0.12, style='alu')
        S.box('dhead', b - a, 0.06, 0.12, (a + b) / 2, 3.0, Z1 - 0.15, style='alu')
        n = round((b - a) / 1.9)
        for k in range(1, n):
            S.box('dmull', 0.05, 2.5, 0.08, a + (b - a) * k / n, 0.5, Z1 - 0.15, style='alu')
        S.box('dback', b - a, 3.0, 0.1, (a + b) / 2, 0, Z1 - 1.65, style='cream', hide=['bottom', 'back'])
    # the entrance: a lobby recessed 0.6 m, glass doors and side lights (the game's door sits on them), the transom
    EZ = Z1 - 0.6
    S.box('lobby', 2.8, 0.03, 0.62, 52.0, 0, Z1 - 0.3, style='terrazzo', hide=['bottom'])
    S.box('lobby_ceil', 2.8, 0.05, 0.62, 52.0, 3.0, Z1 - 0.3, style='cream')
    for x in (50.6, 53.4):
        S.box('lobby_side', 0.05, 3.0, 0.6, x + (0.025 if x < 52 else -0.025), 0, Z1 - 0.3, style='tile2', hide=['bottom'])
    S.box('egl', 2.8, 3.0, 0.02, 52.0, 0, EZ, style='glass', hide=['back'])
    for x in (50.65, 51.1, 52.0, 52.9, 53.35):
        S.box('estile', 0.06, 2.4, 0.06, x, 0, EZ + 0.02, style='alu')
    S.box('erail', 2.8, 0.06, 0.06, 52.0, 2.4, EZ + 0.02, style='alu')
    S.box('erail_b', 1.8, 0.12, 0.05, 52.0, 0.02, EZ + 0.02, style='alu')
    S.box('fascia', X1 - X0 + 0.1, 1.2, 0.3, (X0 + X1) / 2, 3.0, Z1 + 0.05, style='cream', paint={'layers': [
        {'id': 'trim', 'op': 'band', 'axis': 'y', 'from': -1, 'to': -0.85, 'ramp': 'red', 'tone': 3.0},
        {'id': 'trim2', 'op': 'band', 'axis': 'y', 'from': 0.85, 'to': 1, 'ramp': 'red', 'tone': 3.0}]})
    S.box('marquee', X1 - X0 + 0.3, 0.14, 0.9, (X0 + X1) / 2, GF - 0.04, Z1 + 0.45, style='conc')
    # the blade sign's frame (the game hangs the two sign faces in it), the rooftop billboard frame, the water tank
    S.box('blade', 0.16, 8.6, 0.06, 45.2, 4.9, Z1 + 1.12, style='iron')
    S.box('blade', 0.16, 8.6, 0.06, 45.2, 4.9, Z1 + 0.08, style='iron')
    for y in (4.9, 13.44):
        S.box('blade_x', 0.16, 0.06, 1.1, 45.2, y, Z1 + 0.6, style='iron')
        S.box('blade_arm', 0.06, 0.06, 0.4, 45.2, y + 0.4, Z1 + 0.2, style='iron')
    BY = TOP + 0.7
    for x in (47.0, 52.0, 57.0):
        S.box('bb_leg', 0.18, 3.6, 0.18, x, TOP + 0.2, Z1 - 1.2, style='iron')
        S.slab('bb_brace', [x, TOP + 0.2, Z1 - 3.0], [x, BY + 1.6, Z1 - 1.25], 0.1, 0.1, style='iron')
    S.box('bb_back', 11.0, 3.0, 0.08, 52.0, BY, Z1 - 1.3, style='iron', paint={'layers': [
        {'id': 'rust', 'op': 'patches', 'scale': 0.4, 'threshold': 0.55, 'ramp': 'rust', 'tone': 2.6}]})
    S.box('tank_stand', 2.2, 1.2, 2.2, 56.5, TOP + 0.2, Z0 + 3.0, style='iron')
    S.box('tank', 2.0, 1.8, 2.0, 56.5, TOP + 1.4, Z0 + 3.0, style='cream', chamfer=0.05)
    S.box('lift_house', 3.0, 2.6, 3.0, 47.6, TOP + 0.2, Z0 + 2.5, style='tile2')
    for x in (X0 + 0.25, X1 - 0.25):
        S.rod('drain', [x, 0.05, Z1 + 0.08], [x, TOP + 0.5, Z1 + 0.08], 0.05, sides=6, style='iron')
    return S


# ------------------------------------------------------------------------------------------------ small buildings
def kiosk():
    S = Spec('stn_kiosk', ppm=110, tris=3000, desc='The station kiosk')
    _ramps(S)
    X0, X1, Z0, Z1 = 45.0, 47.4, 15.2, 16.8
    CX = (X0 + X1) / 2
    S.box('body_b', X1 - X0, 2.3, 0.08, CX, 0, Z1 - 0.04, style='cream', hide=['bottom'])
    for sx in (X0 + 0.04, X1 - 0.04):
        S.box('body_s', 0.08, 2.3, Z1 - Z0, sx, 0, (Z0 + Z1) / 2, style='cream', hide=['bottom'], paint={'layers': [
            {'id': 'rack', 'op': 'grille', 'faces': ['left', 'right'], 'rect': [0.12, 0.2, 0.88, 0.75], 'period': 4, 'lip': 0.8}]})
    S.box('counter_f', X1 - X0, 0.95, 0.08, CX, 0, Z0 + 0.04, style='cream', hide=['bottom'], paint={'layers': [
        {'id': 'band', 'op': 'band', 'axis': 'y', 'from': 0.5, 'to': 0.8, 'ramp': 'green', 'tone': 3.0}]})
    S.box('counter', X1 - X0 + 0.1, 0.05, 0.42, CX, 0.95, Z0 + 0.1, style='alu')
    S.box('floor', X1 - X0 - 0.16, 0.04, Z1 - Z0 - 0.16, CX, 0.0, (Z0 + Z1) / 2, style='wood')
    S.box('shelf', X1 - X0 - 0.2, 0.03, 0.3, CX, 1.35, Z1 - 0.25, style='wood')
    S.box('shelf', X1 - X0 - 0.2, 0.03, 0.3, CX, 1.75, Z1 - 0.25, style='wood')
    S.box('inner', X1 - X0 - 0.16, 1.3, 0.02, CX, 0.95, Z1 - 0.09, style='dark')
    S.box('shutter_box', X1 - X0 + 0.04, 0.22, 0.24, CX, 2.0, Z0 + 0.06, style='shutter')
    S.box('sign_band', X1 - X0 + 0.04, 0.36, 0.08, CX, 2.2, Z0 - 0.02, style='cream')
    S.box('roof', X1 - X0 + 0.6, 0.1, Z1 - Z0 + 0.6, CX, 2.56, (Z0 + Z1) / 2, style='roof', chamfer=0.01)
    S.box('roof_edge', X1 - X0 + 0.62, 0.14, 0.04, CX, 2.5, Z0 - 0.3, style='green')
    S.box('top', X1 - X0, 0.26, Z1 - Z0, CX, 2.3, (Z0 + Z1) / 2, style='cream')
    for sx in (X0 + 0.25, X1 - 0.25):
        S.box('foot', 0.2, 0.06, 0.2, sx, 0, Z1 - 0.2, style='conc')
    # the newspaper rack stepped down the front of the counter (the game lays the papers on it)
    for k in range(3):
        S.box('nrack', X1 - X0 - 0.3, 0.025, 0.15, CX, 0.3 + k * 0.22, Z0 - 0.38 + k * 0.12, style='steel')
        S.box('nrack_lip', X1 - X0 - 0.3, 0.05, 0.015, CX, 0.3 + k * 0.22, Z0 - 0.45 + k * 0.12, style='steel')
    for sx in (X0 + 0.18, X1 - 0.18):
        S.slab('nrack_side', [sx, 0.02, Z0 - 0.45], [sx, 0.78, Z0 - 0.07], 0.03, 0.03, up=[1, 0, 0], style='steel')
        S.box('nrack_foot', 0.04, 0.3, 0.04, sx, 0, Z0 - 0.42, style='steel')
    # wire magazine racks on both flanks (the game clips the covers on): three rows of rails each side
    for sx, f in ((X0 - 0.03, -1), (X1 + 0.03, 1)):
        for y in (0.62, 1.02, 1.42):
            S.box('mrail', 0.02, 0.02, Z1 - Z0 - 0.3, sx, y, (Z0 + Z1) / 2, style='alu')
        for zz in (Z0 + 0.15, Z1 - 0.15):
            S.box('mpost', 0.025, 1.6, 0.025, sx, 0.1, zz, style='alu')
    # the till and the drinks cooler inside, a cardboard box of stock
    S.box('till', 0.32, 0.2, 0.26, X1 - 0.45, 1.0, Z0 + 0.3, style='cream', chamfer=0.01)
    S.box('cooler', 0.6, 0.85, 0.5, X0 + 0.45, 0.04, Z1 - 0.38, style='cream', chamfer=0.01, paint={'layers': [
        {'id': 'door', 'op': 'panel', 'faces': ['front'], 'inset': 4, 'shift': -1.2}]})
    return S


def phonebox():
    """A green-roofed public phone box on the forecourt (公衆電話): aluminium posts, a cream roof box with its lit band, the
    shelf for the phone and directory; the game glazes it and puts the phone in."""
    S = Spec('stn_phonebox', ppm=160, tris=2000, desc='Public phone box on the station forecourt')
    _ramps(S)
    X, Z, W, D, H = 56.4, 18.95, 0.9, 0.9, 2.05
    S.box('base', W + 0.06, 0.08, D + 0.06, X, 0, Z, style='conc', hide=['bottom'])
    for dx in (-W / 2, W / 2):
        for dz in (-D / 2, D / 2):
            S.box('post', 0.05, H - 0.08, 0.05, X + dx, 0.08, Z + dz, style='alu')
    for y in (0.08, 0.95):
        for dz in (-D / 2, D / 2):
            S.box('rail', W, 0.04, 0.04, X, y, Z + dz, style='alu')
        S.box('rail', 0.04, 0.04, D, X - W / 2, y, Z, style='alu')
        S.box('rail', 0.04, 0.04, D, X + W / 2, y, Z, style='alu')
    S.box('back', W, 0.85, 0.03, X, 0.1, Z + D / 2 - 0.02, style='green')
    S.box('roofbox', W + 0.1, 0.3, D + 0.1, X, H, Z, style='cream', chamfer=0.01)
    S.box('roof', W + 0.18, 0.06, D + 0.18, X, H + 0.3, Z, style='green', chamfer=0.01)
    S.box('shelf', W - 0.1, 0.03, 0.3, X, 0.98, Z + D / 2 - 0.18, style='alu')
    S.box('shelf_lip', W - 0.1, 0.05, 0.02, X, 0.96, Z + D / 2 - 0.33, style='alu')
    S.box('dir_shelf', W - 0.2, 0.02, 0.25, X, 0.62, Z + D / 2 - 0.15, style='alu')
    return S


def shed():
    S = Spec('stn_shed', ppm=80, tris=3000, desc='The bicycle shed')
    _ramps(S)
    X0, X1, Z0, Z1 = 53.5, 63.5, 19.5, 23.5
    S.box('floor', X1 - X0, 0.08, Z1 - Z0, (X0 + X1) / 2, 0, (Z0 + Z1) / 2, style='conc', hide=['bottom'])
    S.box('back', X1 - X0, 2.1, 0.04, (X0 + X1) / 2, 0.08, Z1 - 0.05, style='corr', hide=['bottom'])
    for sx in (X0, X1):
        S.box('side', 0.04, 2.1, 1.6, sx, 0.08, Z1 - 0.85, style='corr')
    for k in range(5):
        x = X0 + 0.1 + k * (X1 - X0 - 0.2) / 4
        S.box('post_f', 0.1, 2.5, 0.1, x, 0.08, Z0 + 0.1, style='steel')
        S.box('post_b', 0.1, 2.2, 0.1, x, 0.08, Z1 - 0.15, style='steel')
        S.slab('beam', [x, 2.58, Z0 + 0.05], [x, 2.28, Z1 - 0.1], 0.1, 0.12, style='steel')
    S.slope('roof', X0 - 0.2, X1 + 0.2, Z0 - 0.3, 2.62, Z1 + 0.1, 2.36, 0.03, style='corr')
    S.box('gutter', X1 - X0 + 0.4, 0.08, 0.1, (X0 + X1) / 2, 2.55, Z0 - 0.33, style='steel')
    for k in range(9):  # the wheel racks
        x = X0 + 0.7 + k * 1.05
        S.box('rack', 0.05, 0.32, 0.6, x, 0.08, Z0 + 1.3, style='steel')
    return S


def row():
    S = Spec('stn_row', ppm=56, tris=20000, desc='Shophouses closing the station forecourt')
    _ramps(S)
    FX = 64.0  # the row's front (faces -x)
    # (z0, z1, height, wall style, shop front kind)
    units = [(-10.0, 2.0, 9.6, 'mortar', 'shutter'), (2.0, 14.0, 7.2, 'tile2', 'kissa'), (14.0, 23.0, 10.0, 'tile', 'shop'),
             (23.0, 32.0, 7.0, 'mortar', 'shutter')]
    for z0, z1, h, st, kind in units:
        zc = (z0 + z1) / 2
        S.box('body', 8.0, h, z1 - z0, FX + 4.0, 0, zc, style=st, hide=['bottom', 'right'])
        S.box('parapet', 0.2, 0.5, z1 - z0, FX + 0.1, h, zc, style='conc')
        S.box('roof', 8.0, 0.12, z1 - z0, FX + 4.0, h, zc, style='roof', hide=['bottom'])
        S.box('gap', 0.12, h + 0.4, 0.12, FX - 0.02, 0, z0 + 0.06, style='conc')
        # upper floor windows
        for f in range(1, int(h // 3.1) + 1):
            y = f * 3.1 + 0.9
            if y + 1.4 > h - 0.2:
                break
            for k in range(int((z1 - z0) // 3.2)):
                za = z0 + 0.8 + k * 3.2
                xwindow(S, za, za + 2.0, y, y + 1.4, FX, face=-1, mull=1.0)
        # the ground floor front
        if kind == 'shutter':
            S.box('shutter', 0.06, 2.6, z1 - z0 - 1.2, FX - 0.03, 0, zc, style='shutter', hide=['bottom'])
            S.box('shutter_box', 0.3, 0.35, z1 - z0 - 1.0, FX - 0.15, 2.6, zc, style='shutter')
        elif kind == 'kissa':
            xwindow(S, z0 + 0.8, zc - 0.8, 0.8, 2.4, FX, face=-1, mull=0.9)
            xwindow(S, zc + 0.8, z1 - 0.8, 0.8, 2.4, FX, face=-1, mull=0.9)
            S.box('door', 0.05, 2.2, 1.0, FX - 0.025, 0, zc, style='wood', paint={'layers': [
                {'id': 'panel', 'op': 'panel', 'inset': 3, 'shift': -0.7}]})
            S.box('awning', 1.1, 0.06, z1 - z0 - 1.0, FX - 0.55, 2.55, zc, style='red', rot=[0, 0, -16])
        else:
            xwindow(S, z0 + 0.6, z1 - 2.2, 0.6, 2.5, FX, face=-1, mull=1.2)
            S.box('door', 0.05, 2.3, 1.2, FX - 0.025, 0, z1 - 1.3, style='alu')
            S.box('awning', 1.0, 0.06, z1 - z0 - 0.6, FX - 0.5, 2.7, zc, style='blue', rot=[0, 0, -14])
        S.box('fascia', 0.12, 0.7, z1 - z0 - 0.3, FX - 0.06, 2.8 if kind != 'shop' else 2.95, zc, style='cream')
        # a balcony on the first floor (its slab, a steel railing, the sliding door behind), drainpipes at the ends
        if h > 6.5:
            S.box('balc', 0.9, 0.12, z1 - z0 - 2.0, FX - 0.45, 3.75, zc, style='conc')
            S.box('balc_rail', 0.04, 0.95, z1 - z0 - 2.0, FX - 0.88, 3.87, zc, style='alu', paint={'layers': [
                {'id': 'bars', 'op': 'stripes', 'axis': 'z', 'period': 0.11, 'width': 0.4, 'shift': -1.1, 'space': 'world'}]})
            for zz in (z0 + 1.0, z1 - 1.0):
                S.box('balc_end', 0.9, 0.95, 0.04, FX - 0.45, 3.87, zz, style='alu')
        for zz in (z0 + 0.25, z1 - 0.25):
            S.rod('drain', [FX - 0.08, 0.05, zz], [FX - 0.08, h + 0.3, zz], 0.04, sides=6, style='iron')
    # the building across the end of the side street (faces +z at z -10) and the block behind the shed (faces -z)
    S.box('end_body', 12.0, 9.0, 6.0, 62.0, 0, -13.0, style='mortar', hide=['bottom', 'back'])
    S.box('end_roof', 12.0, 0.12, 6.0, 62.0, 9.0, -13.0, style='roof')
    for f in range(3):
        y = 0.9 + f * 3.0
        window(S, 57.0, 59.4, y, y + 1.4, -10.0, face=1, mull=1.2)
        window(S, 60.8, 63.2, y, y + 1.4, -10.0, face=1, mull=1.2)
    S.box('end_shutter', 3.0, 2.6, 0.06, 66.0, 0, -9.97, style='shutter')
    S.box('back_body', 11.0, 7.5, 8.0, 58.5, 0, 28.0, style='tile2', hide=['bottom', 'front'])
    S.box('back_roof', 11.0, 0.12, 8.0, 58.5, 7.5, 28.0, style='roof')
    for f in range(2):
        y = 3.4 + f * 2.2
        for xa in (54.0, 57.4, 60.8):
            window(S, xa, xa + 2.2, y, y + 1.2, 24.0, face=-1, mull=1.1)
        S.box('balcony', 10.6, 0.1, 0.8, 58.5, y - 0.5, 23.6, style='conc')
        S.box('balc_rail', 10.6, 0.9, 0.04, 58.5, y - 0.4, 23.22, style='alu', paint={'layers': [
            {'id': 'bars', 'op': 'stripes', 'axis': 'x', 'period': 0.12, 'width': 0.4, 'shift': -1.0, 'space': 'world'}]})
    return S


def specs():
    return {'stn_station': station(), 'stn_wall': wall(), 'stn_kaikan': kaikan(), 'stn_kiosk': kiosk(), 'stn_shed': shed(), 'stn_row': row(),
            'stn_phonebox': phonebox()}
