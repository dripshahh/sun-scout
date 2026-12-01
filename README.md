# ☀️ Sun Scout

A free sun-and-light planner for cinematographers and photographers.

- **Map:** sun path for any place and date, sunrise / sunset / golden and blue hour, live Meteosat clouds, rain radar.
- **"Right now, from space":** checks the latest satellite image for cloud over your exact spot.
- **3D and street view:** OpenStreetMap buildings, temples, trees detected from satellite photos, real sun shadows, lens choices (16–85 mm).
- **Hills:** works out when the sun actually clears or drops behind terrain.
- **Fix the map:** click any building to correct its type or height; save and share your fixes as a file.
- Works on phones and installs to the home screen.

Data: OpenStreetMap (via OpenFreeMap, Photon, Nominatim), Open-Meteo, EUMETSAT, RainViewer, Esri World Imagery, AWS Terrain Tiles, SunCalc.

## Building heights for Indian cities (Google Open Buildings)

OpenStreetMap rarely has building heights in India, so most buildings used to get a flat 6 m.
Sun Scout now fills those in from Google Research's **Open Buildings 2.5D Temporal** dataset (CC BY 4.0).
These are estimates from satellite imagery (about 4 m detail, up to 2023), so they are close, not exact.
Real heights mapped in OpenStreetMap, and anyone's own fixes, always take priority.

To add a city:
1. Open `tools/earth-engine-heights.js`, set `CITY`, paste it into https://code.earthengine.google.com, press Run, then run the export in the Tasks tab.
2. Download the CSV from Google Drive and run `python3 tools/make_height_tiles.py sunscout_heights_<city>.csv`.
3. Upload the new `heights/` folder. The app picks it up automatically; places without data work as before.
