from pathlib import Path
from PIL import Image, ImageDraw
import math

ROOT = Path(__file__).resolve().parents[1]
SIZE = 2048
S = SIZE / 1024
image = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
draw = ImageDraw.Draw(image)
def xy(points): return [(round(x*S),round(y*S)) for x,y in points]
draw.rounded_rectangle((72*S,72*S,952*S,952*S),radius=198*S,fill='#202b22',outline='#52634b',width=3)
def stroke(points,color,width):
    draw.line(xy(points),fill=color,width=round(width*S),joint='curve')
    radius=width*S/2
    for x,y in [points[0],points[-1]]:
        draw.ellipse((x*S-radius,y*S-radius,x*S+radius,y*S+radius),fill=color)
def cubic(a,b,c,d):
    return [((1-t)**3*a[0]+3*(1-t)**2*t*b[0]+3*(1-t)*t*t*c[0]+t**3*d[0],
             (1-t)**3*a[1]+3*(1-t)**2*t*b[1]+3*(1-t)*t*t*c[1]+t**3*d[1]) for t in [i/100 for i in range(101)]]
stroke([(270,652),(270,449)]+cubic((270,449),(270,296),(490,296),(490,449))+[(490,652)],'#c1d9a3',43)
stroke(cubic((490,449),(490,296),(710,296),(710,449))+[(710,652),(793,569)],'#c1d9a3',43)
stroke([(275,742),(713,742)],'#718666',12)
stroke([(736,626),(792,570)],'#dfb59d',43)
iconset=ROOT/'assets/Museline.iconset';iconset.mkdir(parents=True,exist_ok=True)
for size in [16,32,128,256,512]:
    image.resize((size,size),Image.Resampling.LANCZOS).save(iconset/f'icon_{size}x{size}.png')
    image.resize((size*2,size*2),Image.Resampling.LANCZOS).save(iconset/f'icon_{size}x{size}@2x.png')
image.resize((1024,1024),Image.Resampling.LANCZOS).save(ROOT/'assets/Museline.png')
print(iconset)
