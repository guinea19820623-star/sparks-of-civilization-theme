# python -I d1crop.py <D1 jpg> <out raw> lon0 lon1 lat0 lat1 : crop NASA Black Marble tile D1 (90-180E, 0-90N, 21600 px square)
import sys
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
src, out, lon0, lon1, lat0, lat1 = sys.argv[1], sys.argv[2], *map(float, sys.argv[3:7])
im = Image.open(src)
print(im.size, im.mode)
k = 21600 / 90
box = (round((lon0 - 90) * k), round((90 - lat1) * k), round((lon1 - 90) * k), round((90 - lat0) * k))
c = im.crop(box).convert('L')
print('crop', box, c.size)
open(out, 'wb').write(c.tobytes())
