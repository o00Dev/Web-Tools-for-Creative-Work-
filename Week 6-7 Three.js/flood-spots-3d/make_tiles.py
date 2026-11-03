# Builds the building tiles for Flood Spots 3D from NYC Building Footprints (shapefile).
# pip install pyshp ; run from this folder (needs a tiles/ folder).
import shapefile, struct, math, json, os, time
from collections import defaultdict
LON0, LAT0 = -73.95, 40.70
MLAT = 111320.0; MLON = 111320.0 * math.cos(math.radians(LAT0))
TILE = 2500.0
def xm(lon): return (lon - LON0) * MLON
def zm(lat): return -(lat - LAT0) * MLAT          # north = -z
def dp(pts, eps):
    if len(pts) < 3: return pts
    (ax, ay), (bx, by) = pts[0], pts[-1]
    L = math.hypot(bx-ax, by-ay)
    dmax, idx = 0, 0
    for i in range(1, len(pts)-1):
        px, py = pts[i]
        d = abs((bx-ax)*(ay-py)-(ax-px)*(by-ay))/L if L > 1e-9 else math.hypot(px-ax, py-ay)
        if d > dmax: dmax, idx = d, i
    if dmax > eps: return dp(pts[:idx+1], eps)[:-1] + dp(pts[idx:], eps)
    return [pts[0], pts[-1]]
def ring(mp, eps):
    j = max(range(len(mp)), key=lambda i: (mp[i][0]-mp[0][0])**2 + (mp[i][1]-mp[0][1])**2)
    return dp(mp[:j+1], eps)[:-1] + dp(mp[j:] + [mp[0]], eps)[:-1]
import sys, glob
# usage: python make_tiles.py path/to/unzipped/BUILDING_shapefile_folder
r = shapefile.Reader(glob.glob(sys.argv[1] + '/*.shp')[0])
tiles = defaultdict(list); t0 = time.time(); kept = 0; nv = 0; skipped = 0
for sr in r.iterShapeRecords(fields=['feature_co', 'ground_ele', 'height_roo']):
    shp, rec = sr.shape, sr.record
    if not shp.points or rec['feature_co'] in (1003, 1005): skipped += 1; continue
    end = shp.parts[1] if len(shp.parts) > 1 else len(shp.points)
    mp = [(xm(x), zm(y)) for x, y in shp.points[:end]]
    if mp[0] == mp[-1]: mp = mp[:-1]
    if len(mp) < 3: skipped += 1; continue
    area = 0.5*abs(sum(mp[i][0]*mp[(i+1)%len(mp)][1] - mp[(i+1)%len(mp)][0]*mp[i][1] for i in range(len(mp))))
    if area < 12: skipped += 1; continue
    s = ring(mp, 0.8)
    if len(s) > 24: s = ring(mp, 2.0)
    if len(s) < 3 or len(s) > 255: skipped += 1; continue
    cx = sum(p[0] for p in s)/len(s); cz = sum(p[1] for p in s)/len(s)
    tx, tz = math.floor(cx/TILE), math.floor(cz/TILE)
    ox, oz = (tx+0.5)*TILE, (tz+0.5)*TILE
    h = rec['height_roo'] or 0; g = rec['ground_ele'] or 0
    hm = h*0.3048 if h and h > 0 else 0
    q = [(round((x-ox)*10), round((z-oz)*10)) for x, z in s]
    if any(abs(a) > 32000 or abs(b) > 32000 for a, b in q): skipped += 1; continue
    tiles[(tx, tz)].append((min(int(hm*10), 65535), max(-32000, min(32000, int(g))), q))
    kept += 1; nv += len(q)
print('kept', kept, 'skipped', skipped, 'verts', nv, 'tiles', len(tiles), round(time.time()-t0), 's')
index = []; total = 0
for (tx, tz), L in tiles.items():
    buf = bytearray(struct.pack('<I', len(L)))
    for hm10, g, q in L:
        buf += struct.pack('<BHh', len(q), hm10, g)
        for a, b in q: buf += struct.pack('<hh', a, b)
    import base64
    fn = f'tiles/t_{tx}_{tz}.txt'
    open(fn, 'w').write(base64.b64encode(bytes(buf)).decode())
    index.append([tx, tz, len(L)]); total += len(buf)
json.dump({'tile': TILE, 'lon0': LON0, 'lat0': LAT0, 'tiles': index}, open('tiles/index.json', 'w'))
print('total MB', round(total/1e6, 1), 'max tile KB', max(os.path.getsize('tiles/'+f) for f in os.listdir('tiles'))//1024)
