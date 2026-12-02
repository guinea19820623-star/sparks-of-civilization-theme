# python -I buildplaces.py <ne_10m_populated_places.zip> <scratch dir with dbfread.py> <out places.js>
# Natural Earth's populated places (public domain) with 10,000 people or more, plus a few of Taiwan's towns,
# mountains, lakes and islands, as one string: Chinese name, English name, latitude and longitude in hundredths
# of a degree, a weight (ten times the log of the population), the country (ISO 3166 code, else its name), the
# time zone (a number into ZONES), the population in thousands, 'c' for a country's capital, and a line about it
# (Taiwan's own places). (0.6 wrote the first five alone: buildplaces-0.6.py.)
import sys, math, json
sys.path.insert(0, sys.argv[2])
from dbfread import read
from zhtfix import fix
f, rows = read(sys.argv[1])
TW_EXTRA = [
  ('玉山', 'Yushan (Jade Mountain)', 23.470, 120.957, 53), ('雪山', 'Xueshan (Snow Mountain)', 24.383, 121.232, 52),
  ('合歡山', 'Hehuanshan', 24.142, 121.275, 51), ('日月潭', 'Sun Moon Lake', 23.857, 120.915, 52),
  ('阿里山', 'Alishan', 23.510, 120.805, 52), ('太魯閣', 'Taroko Gorge', 24.158, 121.622, 52),
  ('墾丁', 'Kenting', 21.946, 120.797, 51), ('綠島', 'Green Island', 22.660, 121.490, 50),
  ('蘭嶼', 'Orchid Island', 22.045, 121.548, 50), ('金門', 'Kinmen', 24.436, 118.318, 51),
  ('馬祖', 'Matsu', 26.159, 119.951, 50), ('埔里', 'Puli', 23.966, 120.968, 49), ('羅東', 'Luodong', 24.677, 121.767, 49),
  ('淡水', 'Tamsui', 25.169, 121.441, 50), ('九份', 'Jiufen', 25.109, 121.844, 48), ('恆春', 'Hengchun', 22.003, 120.744, 48),
  ('鳳山', 'Fengshan', 22.627, 120.357, 53), ('岡山', 'Gangshan', 22.797, 120.296, 50), ('新營', 'Xinying', 23.310, 120.317, 49),
  ('員林', 'Yuanlin', 23.959, 120.574, 50), ('豐原', 'Fengyuan', 24.252, 120.722, 52), ('頭份', 'Toufen', 24.688, 120.909, 50),
  ('竹東', 'Zhudong', 24.737, 121.091, 49), ('三峽', 'Sanxia', 24.934, 121.369, 50), ('鹿港', 'Lukang', 24.057, 120.434, 49),
  ('北港', 'Beigang', 23.575, 120.304, 48), ('虎尾', 'Huwei', 23.708, 120.432, 48), ('池上', 'Chishang', 23.125, 121.219, 46),
  ('玉里', 'Yuli', 23.336, 121.312, 46), ('蘇澳', "Su'ao", 24.595, 121.851, 47),
  ('中央山脈', 'Central Mountain Range', 23.80, 121.15, 49), ('海岸山脈', 'Coastal Mountain Range', 23.35, 121.40, 47),
  ('台灣海峽', 'Taiwan Strait', 24.2, 119.6, 48), ('巴士海峽', 'Bashi Channel', 21.3, 121.0, 48),
]
# A line about some of Taiwan's own places.
NOTES = {
  '玉山': '海拔 3,952 公尺，台灣與東北亞最高峰', '雪山': '海拔 3,886 公尺，台灣第二高峰',
  '合歡山': '主峰 3,417 公尺；武嶺 3,275 公尺是台灣公路的最高點', '日月潭': '台灣最大的淡水湖',
  '阿里山': '森林鐵路、日出與雲海', '太魯閣': '立霧溪切開的大理石峽谷', '墾丁': '台灣第一座國家公園（1984）',
  '綠島': '舊名火燒島，有少見的海底溫泉', '蘭嶼': '達悟族的島，春夏是飛魚季', '九份': '山城與礦業老街',
  '淡水': '淡水河口，看夕陽的地方', '鹿港': '「一府二鹿三艋舺」的鹿', '恆春': '還留著清代城門的古城',
  '中央山脈': '台灣的脊樑，南北約 340 公里', '海岸山脈': '呂宋火山島弧撞上台灣而隆起',
  '台灣海峽': '最窄處約 130 公里', '巴士海峽': '台灣與菲律賓之間',
}
zones = []
def zone(tz):
    if not tz:
        return ''
    if tz not in zones:
        zones.append(tz)
    return str(zones.index(tz))
out = []
seen = set()
for r in rows:
    pop = float(r['POP_MAX'] or 0)
    if pop < 10000:
        continue
    en = (r['NAME_EN'] or r['NAME']).replace('\t', ' ').replace('\n', ' ')
    zh = fix(r['NAME_ZHT'] or '').replace('\t', ' ').replace('\n', ' ')
    lat = round(float(r['LATITUDE']) * 100)
    lon = round(float(r['LONGITUDE']) * 100)
    key = (en, lat, lon)
    if key in seen:
        continue
    seen.add(key)
    iso = (r['ISO_A2'] or '').strip()
    land = iso if len(iso) == 2 and iso.isalpha() else (r['ADM0NAME'] or '').replace('\t', ' ')
    cap = 'c' if (r['FEATURECLA'] or '').startswith('Admin-0 capital') else ''
    out.append((zh, en, lat, lon, round(10 * math.log10(pop)), land, zone((r['TIMEZONE'] or '').strip()), round(pop / 1000), cap, ''))
# A place without a time zone takes the nearest one's in the same country.
for i, row in enumerate(out):
    if row[6] != '':
        continue
    best = None
    for other in out:
        if other[6] != '' and other[5] == row[5]:
            d = (other[2] - row[2]) ** 2 + ((other[3] - row[3]) * math.cos(math.radians(row[2] / 100))) ** 2
            if best is None or d < best[0]:
                best = (d, other[6])
    if best is not None:
        out[i] = row[:6] + (best[1],) + row[7:]
for zh, en, la, lo, wgt in TW_EXTRA:
    out.append((zh, en, round(la * 100), round(lo * 100), wgt, 'TW', zone('Asia/Taipei'), '', '', NOTES.get(zh, '')))
text = '\n'.join('\t'.join(str(v) for v in row) for row in out)
head = ("// The places a click can name: Natural Earth's populated places (public domain, naturalearthdata.com), those of\n"
        "// 10,000 people or more, and a few of Taiwan's towns, mountains, lakes and islands. One line each: the Chinese\n"
        "// name, the English name, latitude and longitude in hundredths of a degree, ten times the log of the population,\n"
        "// the country (ISO 3166 code, else its name), the time zone (a number into ZONES), the population in thousands,\n"
        "// 'c' for a country's capital, and a line about it (Taiwan's own places).\n"
        "// Made by tools/buildplaces.py. Do not edit by hand.\n")
open(sys.argv[3], 'w', encoding='utf8').write(head + 'export const PLACES = ' + json.dumps(text, ensure_ascii=False) + '\n'
                                              + 'export const ZONES = ' + json.dumps('\n'.join(zones)) + '\n')
print(len(out), 'places', len(text), 'chars', len(zones), 'zones')
