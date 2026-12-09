"""The coffee gum's wrapper (coffee_gum.py): an original brand, KISSA (a kissaten's coffee, in a stick of gum). Front: a
real photo of roasted coffee beans ("Coffee Beans" by Pen Waggener, CC BY 2.0, already shipped as
img/photos/products/beans.jpg) beside the name in Alagard with a hard offset shadow and COFFEE GUM in Jersey 10; back:
what it is and a JAN barcode; the long sides carry the name again; the ends the red tear strip. All pixel type, flat
colour, no effects. One 256 x 128 atlas at 2400 px/m (the pack's own size).
Run: python3 art/lowpix/world/made/coffee_gum_label.py"""
import os, sys
H = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(H, '..', '..', '..', '..', 'tools'))
from pixprint import Sheet
ROAST, DARK, CREAM, TAN, RED = 0x4a2a18, 0x1c1008, 0xf2e6c8, 0xe0a050, 0xc8282a
S = Sheet(256, 128, ROAST)
# front (the face that lies up): beans, the name
S.photo('local:products/beans.jpg', 1, 1, 48, 48, f=(0.5, 0.5, 1.15))
S.frame(0, 0, 50, 50, DARK)
S.rect(50, 0, 3, 50, CREAM)
S.rect(53, 3, 125, 1, TAN); S.rect(53, 46, 125, 1, TAN)
S.text('KISSA', 116, 7, 'ala', 2, CREAM, anchor='mt', shadow=(1, 1, DARK))
S.text('COFFEE GUM', 116, 33, 'jersey10', 1, TAN, anchor='mt')
# back
S.rect(0, 52, 178, 50, CREAM)
S.text('COFFEE CHEWING GUM', 89, 56, 'jersey10', 1, ROAST, anchor='mt')
S.text('5 STICKS', 5, 76, 'jersey10', 1, RED)
S.text('SUGAR', 5, 88, 'jersey10', 1, ROAST)
S.barcode(78, 71, '490216420631', h=22, ink=DARK, bg=CREAM, digits=False)
# long sides
S.rect(0, 104, 178, 24, ROAST)
S.rect(0, 105, 178, 1, TAN); S.rect(0, 126, 178, 1, TAN)
S.text('KISSA COFFEE GUM', 89, 116, 'jersey10', 1, CREAM, anchor='mm')
# ends: the tear strip
S.rect(180, 0, 50, 24, ROAST)
S.rect(180, 9, 50, 5, RED); S.rect(180, 9, 50, 1, 0xe85a4a)
S.image().save(os.path.join(H, 'coffee_gum_tex', 'gum_label.png')) if os.path.isdir(os.path.join(H, 'coffee_gum_tex')) else (os.makedirs(os.path.join(H, 'coffee_gum_tex')), S.image().save(os.path.join(H, 'coffee_gum_tex', 'gum_label.png')))
print('ok')
