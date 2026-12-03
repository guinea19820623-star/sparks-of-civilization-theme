# tools

做地圖、地名與預覽圖的程式。外掛本身不需要它們，只有想重做地圖或預覽時才用得到。These scripts make the map, the places and the previews; the plugin does not need them.

需要 Needs: Node.js, Python 3 (with Pillow for `d1crop.py`), ffmpeg, and for the previews `playwright-core` with Microsoft Edge or Chrome.

## 資料 Data (public domain)

| 檔案 File | 來源 Source |
| --- | --- |
| `BlackMarble_2016_3km_gray.jpg`, `BlackMarble_2016_D1_gray.jpg` | NASA Earth Observatory, Black Marble 2016: assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144897/ |
| `world.topo.bathy.200412.3x5400x2700.jpg` | NASA Earth Observatory, Blue Marble Next Generation, December: assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/december/ |
| `ne_110m_land.geojson` | Natural Earth 1:110m Land (github.com/nvkelso/natural-earth-vector) |
| `ne_10m_populated_places.zip` | Natural Earth 1:10m Populated Places (naturalearthdata.com) |

## 夜間地圖 The night map (`hooks/night.js`)

```
ffmpeg -i BlackMarble_2016_3km_gray.jpg -f rawvideo -pix_fmt gray bm3k.raw
python -I d1crop.py BlackMarble_2016_D1_gray.jpg d1tw.raw 112 130 15 35
ffmpeg -i world.topo.bathy.200412.3x5400x2700.jpg -f rawvideo -pix_fmt rgb24 day5400.rgb
WB=15 TH=45 GB=2 TB=4 SIMP=8 node build6.mjs bm3k.raw d1tw.raw day5400.rgb ne_110m_land.geojson ../hooks/night.js
```

一張 3600×1400 的 SVG：左邊 2700 是世界（北緯 80° 到南緯 60°），右邊是更細的台灣（東經 119.3–122.3°、北緯 21.8–25.5°）。紅色是燈火強度、藍色分陸海、綠色是地面的明暗。App 對每張背景 SVG 有 131,072 字元的上限，所以燈火、陸地都畫成路徑。One SVG, 3600×1400: the world on the left 2700 (80° N to 60° S), Taiwan finer on the right (119.3–122.3° E, 21.8–25.5° N). Red is the lights' strength, blue tells land from sea, green is the ground's brightness. The app takes at most 131,072 characters for a backdrop SVG, so the lights and the land are paths.

## 地名 The places (`hooks/places.js`)

```
python -I buildplaces.py ne_10m_populated_places.zip . ../hooks/places.js
```

一萬人以上的地方，加上台灣的鄉鎮、山、湖、島、山脈與海峽。有些「繁中」名稱其實是簡體，`zhtfix.py` 從資料本身學簡繁對照再修正。Places of 10,000 people or more, plus Taiwan's own; `zhtfix.py` puts names that were given in simplified characters into traditional ones, from pairs learned from the data itself.

## 預覽與檢查 Previews and checks

`shim.mjs` 把 `'claude-code/shader'` 換成 CPU 版，所以可以在 Node 裡逐格算出畫面。`shim.mjs` stands in for `'claude-code/shader'` on the CPU, so frames can be computed in Node.

```
node -e "import('../hooks/night.js').then(m => require('fs').writeFileSync('night.svg', m.NIGHT))"
node issframes3.mjs ../hooks/iss.ts night.svg out 2026-12-03T14:00:00Z 150,170,190 640 360
```

- `issframes3.mjs`：在指定的時刻與秒數算出畫面（PPM），第 170 秒前後正好飛過台灣。環境變數 `PRESS`（按下與拖曳）、`RATE`（速度）、`CLOUD`、`YAW`、`PITCH`（視角）。Frames at the given seconds (PPM); the station is over Taiwan near second 170. `PRESS`, `RATE`, `CLOUD`, `YAW` and `PITCH` set the presses, speed, clouds and view.
- `rigtrace.mjs`：只跑著色器的記憶列，每 0.1 秒印出視角，用來檢查搖桿墊放開後的交接。Steps only the shader's memory row and prints the view every tenth of a second, to check the ✥ pad's handover.
- `notchmap.mjs`：把福建到台灣那一帶照著色器的取樣方式攤平，檢查世界地圖與台灣細圖的接縫。The strip from Fujian to Taiwan, flat, sampled as the shader does, to check the seam between the world map and Taiwan's.
- `dress.mjs`：地圖的裝飾（台灣的金框與題字），只畫在著色器不讀的邊距與角落，讓 app 單獨顯示這張 SVG 時像一張完成的圖；`build6.mjs` 用同一份，也可以 `node dress.mjs ../hooks/night.js` 單獨換裝飾。The map's dressing (Taiwan's gold frame and the title), drawn only in margins and a corner the shader never reads, so the SVG looks finished when the app shows it alone; `build6.mjs` uses the same, and `node dress.mjs ../hooks/night.js` swaps it on its own.
- `stormview.mjs`：只畫一個颱風、從正上方看（`node stormview.mjs ../hooks/iss.ts out.ppm 0.9 1.15 19.6`），調形狀用。One storm from straight above, for shaping it. `stormcheck.mjs`：著色器的 `storm()` 和外掛的 `storms()` 對每個種子、每個時刻算出的位置要相同，強度與大小只在海岸附近差一點（`node stormcheck.mjs ../hooks/iss.ts [map.rgb 寬 高]`，給地圖時讀 app 畫出的夜圖）。Checks that the shader and the plugin place the storms alike for every seed and time, and that their strength differs only a little near coasts. `landmask.mjs`：從 3600×1400 的夜圖算出外掛用的半度格陸地 `hooks/land.js`（`node landmask.mjs map.rgb ../hooks/land.js`）。The half-degree land grid the plugin reads to know when a storm is ashore. `issframes3.mjs` 的 `SEED`（0–255）選颱風那一次的種子，`ONCE=1` 讓開場算一次的緩衝照樣只算一次。`SEED` (0–255) picks the storms' seed, and `ONCE=1` keeps the once-only buffers once-only.
- `shot.cjs`：用瀏覽器把 SVG 畫成 PNG（上面兩支會呼叫它）。Draws an SVG to a PNG in a browser (the two above call it).
- `astro.mjs`：太陽、月亮與第一圈經過台灣的軌道時間，與外掛相同。The sun, the moon and the timing of the first pass over Taiwan, as the plugin reckons them.
